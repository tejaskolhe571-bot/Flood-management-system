CREATE DATABASE IF NOT EXISTS aquaguard; USE aquaguard;
CREATE TABLE users(id INT AUTO_INCREMENT PRIMARY KEY,name VARCHAR(80) NOT NULL,email VARCHAR(120) UNIQUE NOT NULL,password_hash VARCHAR(100) NOT NULL,role ENUM('citizen','admin') DEFAULT 'citizen',created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE zones(id INT AUTO_INCREMENT PRIMARY KEY,name VARCHAR(80) NOT NULL,lat DOUBLE,lng DOUBLE);
CREATE TABLE alerts(id INT AUTO_INCREMENT PRIMARY KEY,title VARCHAR(150) NOT NULL,level ENUM('Information','Watch','Warning','Emergency') NOT NULL,zone_id INT,description TEXT,source VARCHAR(120),action VARCHAR(255),valid_until DATETIME,status ENUM('active','withdrawn') DEFAULT 'active',created_by INT,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,FOREIGN KEY(zone_id) REFERENCES zones(id));
CREATE TABLE incidents(id INT AUTO_INCREMENT PRIMARY KEY,ref VARCHAR(20) UNIQUE,user_id INT NULL,category VARCHAR(40) NOT NULL,title VARCHAR(150) NOT NULL,description TEXT,location VARCHAR(200),lat DOUBLE NOT NULL,lng DOUBLE NOT NULL,severity ENUM('Low','Moderate','High','Critical') DEFAULT 'Moderate',status ENUM('Pending Review','Under Verification','Verified','Needs Information','Duplicate','Rejected','Resolved') DEFAULT 'Pending Review',image VARCHAR(120),incident_time DATETIME,admin_note TEXT,reject_reason VARCHAR(255),possible_duplicate VARCHAR(20),source VARCHAR(60) DEFAULT 'Community report',created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP);
CREATE TABLE shelters(id INT AUTO_INCREMENT PRIMARY KEY,name VARCHAR(120) NOT NULL,address VARCHAR(200),phone VARCHAR(30),lat DOUBLE,lng DOUBLE,capacity INT DEFAULT 0,occupied INT DEFAULT 0,accessibility VARCHAR(200),closed TINYINT DEFAULT 0,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP);
CREATE TABLE notifications(id INT AUTO_INCREMENT PRIMARY KEY,user_id INT NOT NULL,title VARCHAR(150),message VARCHAR(300),is_read TINYINT DEFAULT 0,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE subscriptions(user_id INT,zone_id INT,PRIMARY KEY(user_id,zone_id));
CREATE TABLE activity_logs(id INT AUTO_INCREMENT PRIMARY KEY,user_id INT,action VARCHAR(120),record VARCHAR(120),created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
-- DEMONSTRATION DATA (clearly labelled; not live data)
INSERT INTO zones(name,lat,lng) VALUES('Kothrud',18.5074,73.8077),('Hadapsar',18.5089,73.9260),('Sangvi',18.5810,73.8140),('Baner',18.5590,73.7868),('Shivajinagar',18.5308,73.8475);
INSERT INTO alerts(title,level,zone_id,description,source,action,valid_until) VALUES
('Heavy rainfall expected','Watch',1,'Demonstration alert: heavy rain forecast for the next 24 hours.','Demonstration data','Keep emergency kit ready and monitor official updates.',DATE_ADD(NOW(),INTERVAL 2 DAY)),
('River level rising near Sangvi','Warning',3,'Demonstration alert: water level rising along the riverbank.','Demonstration data','Avoid riverside roads. Move valuables to higher floors.',DATE_ADD(NOW(),INTERVAL 1 DAY)),
('Monsoon preparedness notice','Information',NULL,'Demonstration alert: review your preparedness checklist.','Demonstration data','Complete the checklist in your profile.',DATE_ADD(NOW(),INTERVAL 7 DAY));
INSERT INTO incidents(ref,category,title,description,location,lat,lng,severity,status,incident_time,source) VALUES
('AG-DEMO1','Waterlogging','Waterlogging on main road','Demonstration record.','Kothrud',18.5080,73.8070,'Moderate','Verified',NOW(),'Demonstration data'),
('AG-DEMO2','Road Blockage','Underpass closed','Demonstration record.','Hadapsar',18.5100,73.9250,'High','Verified',NOW(),'Demonstration data'),
('AG-DEMO3','Rising Water Level','Water entering lane','Demonstration record.','Sangvi',18.5800,73.8150,'High','Pending Review',NOW(),'Demonstration data');
INSERT INTO shelters(name,address,phone,lat,lng,capacity,occupied,accessibility) VALUES
('Municipal School Hall','Kothrud, Pune','020-0000001',18.5060,73.8100,200,60,'Wheelchair ramp, drinking water'),
('Community Centre','Hadapsar, Pune','020-0000002',18.5120,73.9200,150,140,'Ground floor, medical corner'),
('Sports Complex','Baner, Pune','020-0000003',18.5600,73.7900,300,0,'Ramp, restrooms');
