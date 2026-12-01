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


---

## CAMD Context Trust Gate

A context-validation module that verifies the quality and reliability of recipient
context **before** the adaptive delivery policies use it.

- **Sidebar module:** *Context Trust Gate*
- **Trust Score** = `0.4 × Freshness + 0.3 × Reliability + 0.3 × Consistency` (all normalised 0–1)
  - Freshness decays exponentially with the age of each parameter (per-parameter half-lives).
  - Reliability comes from per-parameter source reliability configuration (editable in the UI).
  - Consistency cross-checks related indicators (e.g. "4G Excellent" vs. 820 ms RTT).
- **Decision rules:** ≥ 0.80 use context · 0.50–0.79 revalidate / conservative delivery ·
  < 0.50 ignore context. Each delivery action has its own confidence threshold, and
  critical (URGENT) messages are never deferred solely because of uncertain context.
- **Conflict scenarios A–D** (network contradiction, stale battery, location vs. device
  context, missing data) are demonstrated with clearly-marked simulated data.
- **Compare Decisions** shows the decision made with raw vs. validated context, the
  incorrect decision identified, and the safer alternative selected.
- Validation outcomes are persisted in the `ContextTrustValidation` table; the send
  pipeline (`POST /api/messages`) runs the gate before invoking the decision engine.

## CAMD Message Assurance

Extends delivery tracking with explicit **recipient acknowledgement** tracking.

- **Compose:** optional *Require acknowledgement* setting with the required response
  (Received / Understood / Will do / Need clarification) and a configurable deadline.
- **Recipient inbox** (Message Assurance → Recipient inbox): acknowledgement buttons and
  an optional note. An acknowledgement is the recipient's explicit response — it is
  distinct from system-generated delivery/read receipts and does not prove the promised
  action was performed.
- **Sender dashboard:** awaiting / acknowledged / action accepted / clarification
  requested states, overdue detection, and a manual **Send reminder** action with a
  30-minute cooldown (recipients are never spammed automatically).
- **Assurance timeline** records every delivery and acknowledgement event, marking each
  entry as a *system receipt* or an *explicit event*.
- **Demonstration mode** seeds a Demo Sender and Demo Recipient account plus sample
  acknowledgement-required messages in both directions.
