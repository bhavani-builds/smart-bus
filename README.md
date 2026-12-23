# Smart Student Bus Tracking and Management System

A web app that lets students follow their college bus on a live map and get breakdown alerts.
College project, QIS College of Engineering and Technology, Ongole.

## Features

| Role | What they can do |
|---|---|
| Student | Register, search and select a bus, see live location, estimated arrival and nearby stops, get alerts, report issues |
| Driver | Start and end trips, share live or simulated GPS, update status, report breakdowns, delays and alternative buses |
| Admin | Manage students, drivers, buses, routes, stops and departure times, watch all buses, send notifications |

## Tech stack

- **Frontend:** React, Vite, Tailwind CSS, Leaflet with OpenStreetMap
- **Backend:** Node.js, Express, Socket.IO
- **Database:** MongoDB with Mongoose
- **Security:** bcrypt password hashing, JWT login, role-based access

## How it works

```mermaid
flowchart LR
  D[Driver] -->|GPS and status| S[Node server]
  S -->|live updates and alerts| P[Student]
  A[Admin] <--> S
  S <--> DB[(MongoDB)]
```

## Getting started

**You need:** Node.js (LTS), MongoDB Community Server and an internet connection.

**Windows:** double-click `start.bat`. It installs everything, loads demo data and opens the app.

**Manual setup:**

```bash
cd server
npm install
cp .env.example .env   # Windows: copy .env.example .env
# edit .env: set JWT_SECRET and SEED_PASSWORD
npm run seed           # warning: erases existing data
npm run dev

# in a second terminal
cd client
npm install
npm run dev
```

Open http://localhost:5173

## Demo accounts (local use only)

`admin`, `driver1`, `driver2`, `student1`

With `start.bat` the password is `Student@123`. With manual setup it is your `SEED_PASSWORD`.
Use a different password for any online deployment.

## Try the demo

1. Log in as `student1` in one window and `driver1` in another.
2. As the driver, click **Start trip**, then **Run simulated GPS**.
3. Watch the bus move on the student's map.
4. Set the status to **breakdown** with a reason. The student sees a warning.

## Project structure

```
client/src/    React pages, map and admin screens
server/src/    API, Socket.IO, database models and seed data
REPORT.md      Project report outline and diagrams
start.bat      One-click start for Windows
```

## Limitations

- Arrival times are estimates and ignore traffic.
- The driver's page must stay open to share location.
- Live GPS on phones needs HTTPS.
- Forgotten passwords are reset by the admin.
- Sample stops are approximate and should be replaced with real routes.
