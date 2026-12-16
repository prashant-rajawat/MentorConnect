# MentorConnect Deployment & Security Guide

## 1. Architecture Overview
- **Frontend**: React 19 + Vite + TypeScript SPA (deployable to Vercel or Netlify).
- **Backend API & Realtime Server**: Node.js + Express + Socket.IO (`backend/src/server.ts`) hosting REST endpoints, Yjs collaboration rooms, real-time session chat, WebRTC signaling, notifications, and the optional external code-execution sandbox proxy (deployable to Railway, Render, or Fly.io with sticky WebSocket support).
- **Database, Auth & Storage**: Supabase PostgreSQL (RLS enabled), Supabase Auth (JWT), and Supabase Storage (`avatars` bucket).
- **Media Transport**: WebRTC peer-to-peer media using STUN and production TURN relays (`WEBRTC_TURN_*`) over HTTPS/WSS.

---

## 2. Database Migration
Run the idempotent SQL migration in the **Supabase SQL Editor** before enabling Mentor Discovery, Mentorship Requests, Session Feedback, Notifications, or Avatar Uploads:

- `backend/supabase/migrations/20261215_mentorconnect_complete.sql`

This migration preserves all five existing tables (`profiles`, `mentorship_sessions`, `session_participants`, `session_messages`, `session_code`) and adds:
- Extended mentor directory columns on `profiles` (`headline`, `expertise`, `years_experience`, `availability_notes`, `is_discoverable`)
- Completion columns on `mentorship_sessions` (`completed_at`, `ended_by`)
- `mentorship_requests`, `session_feedback`, and `notifications` tables with Row Level Security policies
- `public.emit_mentorship_notification(...)` RPC (`SECURITY DEFINER`) validating participant relationships
- `avatars` public Storage bucket with user-scoped upload/update/delete policies

---

## 3. Environment Variables

### Frontend (`VITE_*` — safe public keys only)
- `VITE_SUPABASE_URL` — Supabase project URL
- `VITE_SUPABASE_ANON_KEY` — Supabase publishable anon key
- `VITE_API_URL` — Backend API base URL (optional when same-origin; e.g. `https://api.mentorconnect.example.com`)
- `VITE_SOCKET_URL` — Socket.IO server URL (optional when same-origin)

### Backend (server-only — NEVER prefix with `VITE_`)
- `PORT` — Listening port (`3000` default)
- `NODE_ENV` — `production` in deployed environments
- `SUPABASE_URL` — Supabase project URL
- `SUPABASE_ANON_KEY` — Supabase anon key
- `SUPABASE_SERVICE_ROLE_KEY` — Optional; never exposed to browser
- `CORS_ALLOWED_ORIGINS` — Comma-separated HTTPS frontend origins (e.g. `https://app.mentorconnect.example.com`)
- `WEBRTC_STUN_URLS` — Comma-separated STUN URLs (e.g. `stun:stun.l.google.com:19302`)
- `WEBRTC_TURN_URLS` — Comma-separated TURN/TURNS URLs (`turn:...` / `turns:...`)
- `WEBRTC_TURN_USERNAME` — TURN credential username
- `WEBRTC_TURN_CREDENTIAL` — TURN credential secret
- `CODE_EXECUTION_API_URL` — Optional isolated external sandbox HTTP endpoint (e.g. Piston API); leave unset to keep code execution safely disabled
- `CODE_EXECUTION_API_KEY` — Optional bearer token for the external sandbox API

---

## 4. Build & Production Commands
```bash
npm ci
npx tsc --noEmit
npm run build
npm run start
```
