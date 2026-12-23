# Smart Student Bus Tracking and Management System

## Run
Needs Node.js 20.9+ and MongoDB (local, or a MongoDB Atlas connection string).

    cd server && npm install && cp .env.example .env   # edit .env
    npm run seed                                       # erases and reloads demo data
    npm run dev
    # second terminal
    cd client && npm install && npm run dev

Open http://localhost:5173

## Demo accounts
admin, driver1, driver2, student1. Password: your SEED_PASSWORD.

## Test
1. Log in as student1 in one tab and driver1 in another.
2. Driver: Start trip, then Run simulated GPS. The student map moves.
3. Driver: set breakdown with a reason. The student sees a warning.

## API
POST /api/register, /api/login, /api/notices; GET /api/buses, /api/notices; PUT /api/my-bus; PATCH /api/bus
Socket events: location (driver to server), bus:update and alert (server to client)

## Upload to GitHub
Create an empty repository on GitHub, then:

    git init && git add . && git commit -m "Smart bus tracking: core"
    git branch -M main
    git remote add origin https://github.com/YOUR_USERNAME/smart-bus.git
    git push -u origin main
