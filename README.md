# AquaGuard – Smart Flood Monitoring & Response System
Stack: Node.js + Express, MySQL, vanilla JS frontend, Leaflet/OpenStreetMap, Chart.js.

## Setup
1. Install Node.js 18+ and MySQL 8.
2. `mysql -u root -p < db/schema.sql`  (creates DB, tables, demonstration data)
3. `npm install`
4. Set env vars from `.env.example` (DB_USER, DB_PASS, SESSION_SECRET) then `npm start`
5. Open http://localhost:3000

Default admin (created on first start): `admin@aquaguard.local` / `Admin@123` – change it.
Register new accounts at /login.html (they are Citizens; promote in Admin > Users).

## Notes
- All seeded alerts, incidents and shelters are labelled **Demonstration data**. No external APIs/SMS are connected; the app works fully offline from them.
- Passwords hashed with bcrypt; sessions are server-side; admin routes enforced in the API.
- Duplicate detection: same category within ~500 m and 6 hours is flagged for human review.
- Forgot-password is an interface only (email sending is an optional extension).
