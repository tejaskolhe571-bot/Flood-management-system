const express=require('express'),session=require('express-session'),mysql=require('mysql2/promise'),bcrypt=require('bcryptjs'),multer=require('multer'),path=require('path');
const app=express(),E=process.env;
const db=mysql.createPool({host:E.DB_HOST||'localhost',user:E.DB_USER||'root',password:E.DB_PASS||'',database:E.DB_NAME||'aquaguard',dateStrings:true});
app.use(express.json());
app.use(session({secret:E.SESSION_SECRET||'dev-secret-change-me',resave:false,saveUninitialized:false,cookie:{httpOnly:true,sameSite:'lax',maxAge:864e5}}));
const up=multer({dest:path.join(__dirname,'uploads'),limits:{fileSize:2e6},fileFilter:(q,f,cb)=>cb(null,/^image\/(jpeg|png)$/.test(f.mimetype))});
const h=f=>(q,s)=>f(q,s).catch(e=>{console.error(e);s.status(500).json({error:'Server error. Please try again.'})});
const auth=(q,s,n)=>q.session.user?n():s.status(401).json({error:'Please log in.'});
const admin=(q,s,n)=>q.session.user?.role==='admin'?n():s.status(403).json({error:'Administrator access required.'});
const log=(u,a,r)=>db.query('INSERT INTO activity_logs(user_id,action,record) VALUES(?,?,?)',[u,a,r]);
const bad=(s,m)=>s.status(400).json({error:m});
const LV=['Information','Watch','Warning','Emergency'],CAT=['Waterlogging','Rising Water Level','Road Blockage','Flooded Houses','Infrastructure Damage','Emergency Assistance Required','Other'],SEV=['Low','Moderate','High','Critical'],ST=['Pending Review','Under Verification','Verified','Needs Information','Duplicate','Rejected','Resolved'];

app.post('/api/register',h(async(q,s)=>{const{name,email,password}=q.body;
 if(!name||name.length<2)return bad(s,'Enter your name.');if(!/^\S+@\S+\.\S+$/.test(email||''))return bad(s,'Enter a valid email.');
 if(!password||password.length<8)return bad(s,'Password must be at least 8 characters.');
 const[x]=await db.query('SELECT id FROM users WHERE email=?',[email]);if(x.length)return bad(s,'Email already registered.');
 const[r]=await db.query('INSERT INTO users(name,email,password_hash) VALUES(?,?,?)',[name,email,await bcrypt.hash(password,10)]);
 await log(r.insertId,'Registered account','user '+r.insertId);s.json({ok:true})}));
app.post('/api/login',h(async(q,s)=>{const[[u]]=await db.query('SELECT * FROM users WHERE email=?',[q.body.email||'']);
 if(!u||!await bcrypt.compare(q.body.password||'',u.password_hash))return s.status(401).json({error:'Incorrect email or password.'});
 q.session.user={id:u.id,name:u.name,email:u.email,role:u.role};s.json(q.session.user)}));
app.post('/api/logout',(q,s)=>q.session.destroy(()=>s.json({ok:true})));
app.get('/api/me',auth,(q,s)=>s.json(q.session.user));
app.post('/api/forgot',(q,s)=>s.json({ok:true,message:'If the email exists, reset instructions would be sent. (Email sending is an optional extension and is not configured.)'}));
app.get('/api/zones',h(async(q,s)=>s.json((await db.query('SELECT * FROM zones'))[0])));
app.get('/api/public/alerts',h(async(q,s)=>s.json((await db.query(ALERTSQL+" WHERE a.status='active' AND (a.valid_until IS NULL OR a.valid_until>NOW()) ORDER BY a.created_at DESC LIMIT 6"))[0])));

app.get('/api/stats',auth,h(async(q,s)=>{const c=async x=>(await db.query(x))[0][0].n;
 s.json({alerts:await c("SELECT COUNT(*) n FROM alerts WHERE status='active' AND (valid_until IS NULL OR valid_until>NOW())"),incidents:await c('SELECT COUNT(*) n FROM incidents'),verified:await c("SELECT COUNT(*) n FROM incidents WHERE status='Verified'"),pending:await c("SELECT COUNT(*) n FROM incidents WHERE status='Pending Review'"),shelters:await c('SELECT COUNT(*) n FROM shelters WHERE closed=0 AND occupied<capacity'),totalShelters:await c('SELECT COUNT(*) n FROM shelters'),users:await c('SELECT COUNT(*) n FROM users')})}));

const ALERTSQL='SELECT a.*,z.name zone FROM alerts a LEFT JOIN zones z ON z.id=a.zone_id';
app.get('/api/alerts',auth,h(async(q,s)=>{let w=[],p=[];
 if(!(q.query.all&&q.session.user.role==='admin'))w.push("a.status='active' AND (a.valid_until IS NULL OR a.valid_until>NOW())");
 if(LV.includes(q.query.level)){w.push('a.level=?');p.push(q.query.level)}
 if(q.query.q){w.push('(z.name LIKE ? OR a.title LIKE ?)');p.push('%'+q.query.q+'%','%'+q.query.q+'%')}
 s.json((await db.query(ALERTSQL+(w.length?' WHERE '+w.join(' AND '):'')+' ORDER BY a.created_at DESC',p))[0])}));
async function notifyAlert(a,verb){const[u]=await db.query('SELECT user_id FROM subscriptions WHERE zone_id=?',[a.zone_id||0]);
 const ids=a.zone_id?u.map(x=>x.user_id):(await db.query('SELECT id FROM users'))[0].map(x=>x.id);
 for(const id of ids)await db.query('INSERT INTO notifications(user_id,title,message) VALUES(?,?,?)',[id,`${verb}: ${a.title}`,`${a.level} alert. ${a.action||''}`.slice(0,300)])}
const alertBody=b=>LV.includes(b.level)&&b.title?[b.title,b.level,b.zone_id||null,b.description||'',b.source||'Administrator',b.action||'',b.valid_until||null]:null;
app.post('/api/alerts',auth,admin,h(async(q,s)=>{const v=alertBody(q.body);if(!v)return bad(s,'Title and a valid level are required.');
 const[r]=await db.query('INSERT INTO alerts(title,level,zone_id,description,source,action,valid_until,created_by) VALUES(?,?,?,?,?,?,?,?)',[...v,q.session.user.id]);
 await log(q.session.user.id,'Published alert','alert '+r.insertId);await notifyAlert({...q.body,zone_id:q.body.zone_id||null},'New alert');s.json({id:r.insertId})}));
app.put('/api/alerts/:id',auth,admin,h(async(q,s)=>{const v=alertBody(q.body);if(!v)return bad(s,'Title and a valid level are required.');
 await db.query('UPDATE alerts SET title=?,level=?,zone_id=?,description=?,source=?,action=?,valid_until=? WHERE id=?',[...v,q.params.id]);
 await log(q.session.user.id,'Updated alert','alert '+q.params.id);await notifyAlert({...q.body,zone_id:q.body.zone_id||null},'Alert updated');s.json({ok:true})}));
app.post('/api/alerts/:id/withdraw',auth,admin,h(async(q,s)=>{await db.query("UPDATE alerts SET status='withdrawn' WHERE id=?",[q.params.id]);await log(q.session.user.id,'Withdrew alert','alert '+q.params.id);s.json({ok:true})}));
app.get('/api/subscriptions',auth,h(async(q,s)=>s.json((await db.query('SELECT zone_id FROM subscriptions WHERE user_id=?',[q.session.user.id]))[0].map(x=>x.zone_id))));
app.post('/api/subscriptions/:zone',auth,h(async(q,s)=>{const u=q.session.user.id,z=q.params.zone;
 const[r]=await db.query('DELETE FROM subscriptions WHERE user_id=? AND zone_id=?',[u,z]);if(!r.affectedRows)await db.query('INSERT INTO subscriptions VALUES(?,?)',[u,z]);s.json({subscribed:!r.affectedRows})}));

app.get('/api/incidents',auth,h(async(q,s)=>{const a=q.session.user.role==='admin';
 s.json((await db.query('SELECT * FROM incidents '+(a?'':"WHERE user_id=? OR status='Verified' ")+'ORDER BY created_at DESC',a?[]:[q.session.user.id]))[0])}));
app.post('/api/incidents',auth,up.single('image'),h(async(q,s)=>{const b=q.body,lat=+b.lat,lng=+b.lng;
 if(!CAT.includes(b.category)||!b.title||!b.description)return bad(s,'Category, title and description are required.');
 if(!isFinite(lat)||!isFinite(lng)||!b.lat||Math.abs(lat)>90||Math.abs(lng)>180)return bad(s,'Choose a valid location on the map or use GPS.');
 const sev=SEV.includes(b.severity)?b.severity:'Moderate';
 const[d]=await db.query("SELECT ref FROM incidents WHERE category=? AND ABS(lat-?)<0.005 AND ABS(lng-?)<0.005 AND created_at>NOW()-INTERVAL 6 HOUR AND status NOT IN('Rejected','Duplicate') LIMIT 1",[b.category,lat,lng]);
 const ref='AG-'+Date.now().toString(36).toUpperCase();
 const[r]=await db.query('INSERT INTO incidents(ref,user_id,category,title,description,location,lat,lng,severity,image,incident_time,possible_duplicate) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',[ref,q.session.user.id,b.category,b.title,b.description,b.location||'',lat,lng,sev,q.file?q.file.filename:null,b.incident_time||new Date(),d[0]?.ref||null]);
 await log(q.session.user.id,'Submitted incident',ref);s.json({ref,possibleDuplicate:d[0]?.ref||null})}));
app.put('/api/incidents/:id',auth,admin,h(async(q,s)=>{const{status,note,reason}=q.body;if(!ST.includes(status))return bad(s,'Invalid status.');
 if(status==='Rejected'&&!reason)return bad(s,'A reason is required to reject a report.');
 const[[i]]=await db.query('SELECT * FROM incidents WHERE id=?',[q.params.id]);if(!i)return s.status(404).json({error:'Not found.'});
 await db.query('UPDATE incidents SET status=?,admin_note=?,reject_reason=? WHERE id=?',[status,note||i.admin_note,reason||null,i.id]);
 await log(q.session.user.id,'Set status '+status,i.ref);
 if(i.user_id)await db.query('INSERT INTO notifications(user_id,title,message) VALUES(?,?,?)',[i.user_id,status==='Verified'?'Report verified':'Report status changed',`Your report ${i.ref} is now: ${status}.`]);s.json({ok:true})}));

app.get('/api/shelters',auth,h(async(q,s)=>s.json((await db.query('SELECT * FROM shelters ORDER BY name'))[0])));
const shBody=b=>b.name?[b.name,b.address||'',b.phone||'',b.lat||null,b.lng||null,+b.capacity||0,Math.min(+b.occupied||0,+b.capacity||0),b.accessibility||'',b.closed?1:0]:null;
app.post('/api/shelters',auth,admin,h(async(q,s)=>{const v=shBody(q.body);if(!v)return bad(s,'Shelter name is required.');
 const[r]=await db.query('INSERT INTO shelters(name,address,phone,lat,lng,capacity,occupied,accessibility,closed) VALUES(?,?,?,?,?,?,?,?,?)',v);await log(q.session.user.id,'Added shelter','shelter '+r.insertId);s.json({id:r.insertId})}));
app.put('/api/shelters/:id',auth,admin,h(async(q,s)=>{const v=shBody(q.body);if(!v)return bad(s,'Shelter name is required.');
 await db.query('UPDATE shelters SET name=?,address=?,phone=?,lat=?,lng=?,capacity=?,occupied=?,accessibility=?,closed=? WHERE id=?',[...v,q.params.id]);await log(q.session.user.id,'Updated shelter','shelter '+q.params.id);s.json({ok:true})}));

app.get('/api/notifications',auth,h(async(q,s)=>s.json((await db.query('SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 50',[q.session.user.id]))[0])));
app.post('/api/notifications/read',auth,h(async(q,s)=>{await db.query('UPDATE notifications SET is_read=1 WHERE user_id=?',[q.session.user.id]);s.json({ok:true})}));

const rng=q=>[q.from||'1970-01-01',(q.to||'2999-12-31')+' 23:59:59'];
app.get('/api/analytics',auth,admin,h(async(q,s)=>{const r=rng(q.query),g=async(x)=>(await db.query(x,r))[0],W='WHERE created_at BETWEEN ? AND ?';
 s.json({category:await g(`SELECT category k,COUNT(*) n FROM incidents ${W} GROUP BY category`),month:await g(`SELECT DATE_FORMAT(created_at,'%Y-%m') k,COUNT(*) n FROM incidents ${W} GROUP BY k ORDER BY k`),status:await g(`SELECT status k,COUNT(*) n FROM incidents ${W} GROUP BY status`),location:await g(`SELECT IF(location='','Unspecified',location) k,COUNT(*) n FROM incidents ${W} GROUP BY k ORDER BY n DESC LIMIT 8`),alerts:await g(`SELECT level k,COUNT(*) n FROM alerts ${W} GROUP BY level`)})}));
app.get('/api/export/incidents.csv',auth,admin,h(async(q,s)=>{const[rows]=await db.query('SELECT ref,category,title,location,lat,lng,severity,status,source,created_at FROM incidents WHERE created_at BETWEEN ? AND ?',rng(q.query));
 const c=v=>'"'+String(v??'').replace(/"/g,'""')+'"',k=['ref','category','title','location','lat','lng','severity','status','source','created_at'];
 s.type('text/csv').attachment('incidents.csv').send([k.join(','),...rows.map(r=>k.map(x=>c(r[x])).join(','))].join('\n'))}));
app.get('/api/users',auth,admin,h(async(q,s)=>s.json((await db.query('SELECT id,name,email,role,created_at FROM users ORDER BY id'))[0])));
app.put('/api/users/:id/role',auth,admin,h(async(q,s)=>{if(!['citizen','admin'].includes(q.body.role)||+q.params.id===q.session.user.id)return bad(s,'Invalid change.');
 await db.query('UPDATE users SET role=? WHERE id=?',[q.body.role,q.params.id]);await log(q.session.user.id,'Set role '+q.body.role,'user '+q.params.id);s.json({ok:true})}));
app.get('/api/logs',auth,admin,h(async(q,s)=>s.json((await db.query('SELECT l.*,u.name user FROM activity_logs l LEFT JOIN users u ON u.id=l.user_id ORDER BY l.id DESC LIMIT 100'))[0])));

app.get('/app.html',(q,s,n)=>q.session.user?n():s.redirect('/login.html'));
app.use('/uploads',express.static(path.join(__dirname,'uploads')));
app.use(express.static(path.join(__dirname,'public')));
app.use((e,q,s,n)=>s.status(400).json({error:e.message||'Bad request'}));
(async()=>{const[[a]]=await db.query("SELECT id FROM users WHERE role='admin' LIMIT 1").catch(e=>{console.error('Database not ready. Import db/schema.sql first.',e.message);process.exit(1)});
 if(!a){await db.query("INSERT INTO users(name,email,password_hash,role) VALUES('Administrator','admin@aquaguard.local',?,'admin')",[await bcrypt.hash('Admin@123',10)]);console.log('Created admin: admin@aquaguard.local / Admin@123 (change it!)')}
 app.listen(E.PORT||3000,()=>console.log('Flood management system on http://localhost:'+(E.PORT||3000)))})();
