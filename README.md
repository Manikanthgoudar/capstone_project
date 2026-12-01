# Context-Aware Adaptive Message Delivery Framework

A full-stack system that senses a mobile user's live context (network quality, battery,
location, activity, time of day) and adaptively decides **how**, **when**, and **in
what form** to deliver messages — then tracks every step of that delivery.

---

## Prerequisites

- [Node.js](https://nodejs.org/) ≥ 20
- [Docker & Docker Compose](https://docs.docker.com/get-docker/)
- [npm](https://www.npmjs.com/) ≥ 9

---

## Quick Start

### 1. Clone and configure

```bash
# Copy environment template
cp .env.example .env
# Edit .env — set JWT_SECRET at minimum; fill in SMTP/VAPID/Twilio to enable those channels
```

### 2. Start infrastructure (Postgres + Redis)

```bash
docker compose up -d
```

Wait for both containers to be healthy:
```bash
docker compose ps
```

### 3. Install dependencies and migrate the database

```bash
# Server
cd server
npm install
npx prisma migrate deploy
npx prisma generate

# Client
cd ../client
npm install
```

### 4. Run in development

Open **two terminals**:

```bash
# Terminal 1 — backend (from /server)
npm run dev

# Terminal 2 — frontend (from /client)
npm run dev
```

The app will be at **http://localhost:5173**.

---

## Generating VAPID Keys (Web Push)

```bash
cd server
npx web-push generate-vapid-keys
```

Copy the two keys into `.env`:

```
VAPID_PUBLIC_KEY=<your public key>
VAPID_PRIVATE_KEY=<your private key>
```

Restart the server. The Settings page will then offer push subscriptions.

---

## Running Tests (Decision Engine)

```bash
cd server
npm test
```

---

## Testing Adaptive Behaviour

1. **Weak network → deferral**
   - Open Chrome DevTools → Network → throttle to "Slow 3G"
   - Open the Live Context page — watch `networkState` flip to `WEAK`
   - Send a **Normal** or **Low** priority message to yourself
   - The decision will read "Deferred: network weak, priority ≤ normal"
   - Throttle will lift after a few seconds in real mode; or restore Full in DevTools
   - The queue worker will retry and deliver it automatically

2. **Urgent bypass**
   - Under the same throttled network, send an **Urgent** message
   - The decision will show "Sent immediately (urgent override)" via the best available channel

3. **Battery critical**
   - If on a real mobile with battery < 5%, format will downgrade to `SUMMARY`

4. **Quiet hours**
   - Set quiet hours in Settings (e.g. 23:00–07:00)
   - Send a Normal message during those hours → it will defer until the window ends

---

## Production Checklist

- Set `NODE_ENV=production`
- Use a strong random `JWT_SECRET`
- Configure all channel credentials in `.env`
- Run `npx prisma migrate deploy` before each deployment
- Use a reverse proxy (Nginx/Caddy) with HTTPS — required for Web Push and Geolocation
- Set `CLIENT_ORIGIN` to your production domain

---

## Architecture Overview

```
Browser / Mobile
  ├─ Context Collector (Network, Battery, Geo, Visibility APIs)
  ├─ Socket.IO client  ──► WS connection
  └─ Service Worker    ──► Web Push events

Server (Express + Socket.IO)
  ├─ Auth (JWT)
  ├─ Context Receiver  ──► DeviceContext table
  ├─ Decision Engine   ──► reads latest context + policy rules
  │    └─ channel / timing / format + reason
  ├─ Delivery Service  ──► Socket.IO | web-push | Nodemailer | Twilio
  └─ BullMQ Queue      ──► retries deferred messages on context recovery

PostgreSQL   ── messages, context snapshots, decisions, delivery log
Redis        ── BullMQ job queue
```
