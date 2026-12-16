# MentorConnect Production Deployment Guide

This guide covers deploying **MentorConnect** cleanly across:
- **Frontend SPA**: Vercel (React 19 + Vite + TypeScript)
- **Backend API & Realtime Server**: Railway or Render (Express + Socket.IO + Yjs + WebRTC signaling)
- **Database, Auth & Storage**: Supabase (PostgreSQL with RLS, Auth JWT, Storage `avatars` bucket)
- **Media Relay**: External STUN/TURN infrastructure (`coturn`, Twilio Network Traversal, Metered, or Cloudflare TURN)
- **Optional Sandbox**: External isolated code execution service (Piston-compatible HTTP runner)

> **Important**: The Supabase schema migration (`backend/supabase/migrations/20261215_mentorconnect_complete.sql`) is assumed to be already applied in your Supabase project. Do **not** recreate tables or rerun destructive migrations against live data.

---

## 1. Repository Deployment Files Already Prepared

- `vercel.json` — Vite build configuration, SPA fallback rewrite (`/(.*) -> /index.html`) so deep links (`/mentor`, `/student`, `/mentors`, `/sessions/:id`, `/workspace/:id`, `/reset-password`, `/settings`) work on refresh, immutable `/assets/*` caching, and security headers (`X-Content-Type-Options`, `Referrer-Policy`).
- `railway.json` — Standalone backend deployment config (`npm ci`, `npm run start:backend`, `/api/health` readiness check, restart policy).
- `render.yaml` — Render Web Service blueprint (`npm ci`, `npm run start:backend`, `/api/health` health check, server-only environment variable placeholders).
- `backend/src/server.ts` — Production Express + Socket.IO server binding `0.0.0.0:$PORT`, strict CORS allowlisting, structured JSON HTTP request/error logging, rate limiting, `/api/health` + `/healthz`, and graceful `SIGTERM`/`SIGINT` shutdown.
- `server.ts` — Combined full-stack entrypoint (`npm run start`) if you ever choose to host frontend + backend from one Node.js container.

---

## 2. Environment Variables Reference

### Frontend Variables (`VITE_*` — Safe Public Values Only)

Set these in **Vercel -> Project Settings -> Environment Variables**:

| Variable | Required | Description | Example |
| --- | --- | --- | --- |
| `VITE_SUPABASE_URL` | Yes | Public Supabase project URL | `https://xxxx.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Yes | Public Supabase anon/publishable key | `eyJ...` / `sb_publishable_...` |
| `VITE_API_URL` | Yes (split deploy) | HTTPS URL of your Railway/Render backend | `https://api.mentorconnect.app` |
| `VITE_SOCKET_URL` | Recommended | HTTPS URL of your Socket.IO backend (falls back to `VITE_API_URL`) | `https://api.mentorconnect.app` |
| `VITE_APP_URL` | Optional | Canonical public frontend URL used for Auth redirect URLs (falls back to `window.location.origin`) | `https://mentorconnect.app` |

### Backend Variables (Server-Only — **NEVER** Prefix with `VITE_`)

Set these in **Railway -> Variables** or **Render -> Environment**:

| Variable | Required | Description |
| --- | --- | --- |
| `NODE_ENV` | Yes | Set to `production`. Enables strict CORS allowlisting and production logging. |
| `PORT` | Managed | Listening port (`3000` default; Railway/Render inject `PORT` automatically). |
| `CLIENT_ORIGIN` | Yes | Exact HTTPS frontend origin(s), comma-separated (e.g. `https://mentorconnect.vercel.app,https://mentorconnect.app`). **Do not use `*` in production.** |
| `CORS_ALLOWED_ORIGINS` | Optional | Additional comma-separated allowed HTTPS origins merged with `CLIENT_ORIGIN`. |
| `SUPABASE_URL` | Yes | Supabase project URL. |
| `SUPABASE_ANON_KEY` | Yes | Supabase anon key (used for user-scoped JWT validation and RLS-enforced requests). |
| `SUPABASE_SERVICE_ROLE_KEY` | Strongly Recommended | Server-only privileged key for verified profile/session helpers when needed. **Never expose to frontend.** |
| `WEBRTC_STUN_URLS` | Yes | Comma-separated STUN URLs (default `stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302`). |
| `WEBRTC_TURN_URLS` | Recommended (Prod) | Comma-separated TURN/TURNS URLs (`turn:...`, `turns:...:5349?transport=tcp`). |
| `WEBRTC_TURN_USERNAME` | With TURN | TURN authentication username (server-only). |
| `WEBRTC_TURN_CREDENTIAL` | With TURN | TURN authentication password/secret (server-only). |
| `CODE_EXECUTION_API_URL` | Optional | External isolated Piston-compatible `POST` HTTP endpoint (e.g. `https://sandbox.example.com/api/v2/execute`). Leave unset to keep execution safely disabled. |
| `CODE_EXECUTION_API_KEY` | Optional | Optional Bearer token sent server-to-server to `CODE_EXECUTION_API_URL`. |

**Secret Hygiene Checklist**:
- `SUPABASE_SERVICE_ROLE_KEY`, `WEBRTC_TURN_USERNAME`, `WEBRTC_TURN_CREDENTIAL`, and `CODE_EXECUTION_API_KEY` must **only** exist in Railway/Render environment variables.
- Never copy them into `.env`, git commits, or Vercel `VITE_*` variables.

---

## 3. Step-by-Step Deployment

### Step A — Deploy Backend (Railway or Render)

Socket.IO + Yjs collaborative rooms require a persistent Node.js server with WebSocket support (not serverless functions).

#### Option 1: Railway
1. Connect your repository in Railway (`railway.json` is detected automatically).
2. Confirm Start Command is `npm run start:backend` and Healthcheck Path is `/api/health`.
3. Add all **Backend Variables** listed in Section 2 (temporarily set `CLIENT_ORIGIN` to `http://localhost:3000`, then update it to your Vercel HTTPS URL once Vercel finishes deploying).
4. Note your generated Railway domain (e.g. `https://mentorconnect-api.up.railway.app`).
5. **Scaling note**: Keep the Socket.IO service at **1 instance** (single replica) unless you add a Socket.IO Redis adapter (`@socket.io/redis-adapter`), because Yjs room state and WebRTC call signaling rooms live in process memory.

#### Option 2: Render
1. Create a **New Blueprint** or **New Web Service** using `render.yaml` (`npm ci` build, `npm run start:backend` start, `/api/health` health check).
2. Fill in all `sync: false` secrets in the Render Environment tab.
3. Keep instance count at `1` so WebSocket and Yjs state remain consistent per session room.

Verify the deployed backend health endpoint:
```bash
curl https://<your-backend-domain>/api/health
```
Confirm:
- `"status": "ready"`
- `"supabaseAuthConfigured": true`
- `"realtimeEnabled": true`
- `"corsOriginsConfigured": true`
- `"webrtcStunConfigured": true` and `"webrtcTurnConfigured": true` (once TURN is configured)

---

### Step B — Deploy Frontend (Vercel)

1. Import the repository into **Vercel**.
2. Vercel automatically reads `vercel.json`:
   - Framework: `Vite`
   - Build Command: `npm run build`
   - Output Directory: `dist`
   - SPA Rewrite: all routes serve `/index.html` cleanly without 404s.
3. Add the **Frontend Variables** (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_URL`, `VITE_SOCKET_URL`, and optional `VITE_APP_URL`).
4. Deploy and copy your production HTTPS frontend URL (e.g. `https://mentorconnect.vercel.app`).
5. Return to **Railway / Render** and update `CLIENT_ORIGIN` to match your exact Vercel HTTPS URL (and custom domain, comma-separated, without trailing slashes), then redeploy/restart the backend.

---

### Step C — Configure Supabase Authentication Redirect URLs

In your **Supabase Dashboard -> Authentication -> URL Configuration**:
1. **Site URL**: Set to your primary Vercel production URL (e.g. `https://mentorconnect.vercel.app`).
2. **Redirect URLs**: Add all allowed origins and callback paths:
   - `https://mentorconnect.vercel.app/login`
   - `https://mentorconnect.vercel.app/reset-password`
   - `https://mentorconnect.vercel.app/**`
   - `http://localhost:3000/**` (for local development)
   - Any custom domain equivalents (`https://your-custom-domain.com/**`)

Without these redirect URLs allowlisted in Supabase Auth, email verification links (`/login`) and password reset emails (`/reset-password`) will fall back to the default Site URL or reject the redirect.

---

### Step D — Configure Production WebRTC TURN Relays

STUN alone (`stun.l.google.com`) cannot traverse symmetric corporate or mobile NATs. For reliable production 1-to-1 video/audio calls:
1. Provision a TURN provider (e.g., Twilio Network Traversal, Metered TURN, Cloudflare Calls TURN, or self-hosted `coturn` with TLS on port `443`/`5349`).
2. Set in Railway/Render:
   - `WEBRTC_STUN_URLS`
   - `WEBRTC_TURN_URLS`
   - `WEBRTC_TURN_USERNAME`
   - `WEBRTC_TURN_CREDENTIAL`
3. Verify `/api/health` returns `"webrtcTurnConfigured": true`.
4. Note: `GET /api/sessions/:id/rtc-config` delivers TURN ICE servers strictly to authenticated participants of that session (`mentor_id` or `student_id`), never to unauthenticated visitors or static bundles.

---

### Step E — Optional External Code Execution Sandbox

MentorConnect intentionally avoids executing untrusted JavaScript or Python inside the main API server process.
- By default (`CODE_EXECUTION_API_URL` unset), `GET /api/code-execution/status` returns `{ configured: false, mode: "disabled" }` and the workspace Run Code button shows a clear disabled notice.
- To enable isolated sandbox runs:
  1. Host or connect a Piston-compatible HTTP sandbox service (`POST` accepting `{ language, version, files: [{ name, content }], run_timeout }`).
  2. Set `CODE_EXECUTION_API_URL` and optional `CODE_EXECUTION_API_KEY` in Railway/Render.
  3. Confirm `/api/health` reports `"codeExecutionConfigured": true`.

---

## 4. Production Logging & Health Monitoring

- **Health Endpoints**:
  - `GET /api/health` (full non-secret readiness JSON including `uptimeSeconds`, `supabaseAuthConfigured`, `supabaseAdminConfigured`, `webrtcStunConfigured`, `webrtcTurnConfigured`, `codeExecutionConfigured`)
  - `GET /healthz` (alias for container/load-balancer probes)
- **Structured Logs**:
  - Production requests log JSON lines (`level`, `event`, `method`, `path`, `statusCode`, `durationMs`, `timestamp`).
  - Authorization headers, JWTs, request bodies, and TURN/Supabase secrets are never logged.
  - Successful `/api/health` and `/healthz` probes are suppressed from routine request logs to avoid log noise while still logging errors (`statusCode >= 400`).

---

## 5. Pre-Launch Verification Commands

Run locally before pushing to production:

```bash
npm ci
npx tsc --noEmit
npm run build
```

Verify post-deploy end-to-end:
1. Open `/`, `/login`, `/register`, `/mentors`, `/reset-password`, and refresh the browser on nested routes (confirms `vercel.json` SPA rewrites work).
2. Confirm `/api/health` returns `200 OK` with expected boolean flags.
3. Confirm browser console has zero CORS errors on REST `/api/*` requests and WebSocket `/socket.io/` handshakes.
4. Register / sign in as a Mentor and Student, join a scheduled session workspace, and verify real-time Monaco Yjs sync, chat messages, and WebRTC audio/video + screen share.
