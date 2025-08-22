# SolMate (Solana Onchain Omegle) — Planner Scratchpad

## Background and Motivation
SolMate is a fast, raw, addictive random video chat (Omegle-style) built on Solana. The MVP focuses on a frictionless “Enter Name → Start Chat” flow with P2P video via WebRTC and Livepeer for relay, a tiny signaling server for pairing, and onchain hooks for session lifecycle and tipping with a 10% treasury cut. Retention hooks include skip, daily streaks, and surprise NFT drops after 5 chats.

## Product Goals (MVP)
- Ultra-fast random match and connect (<3s perceived)
- Simple entry: name-only (wallet login later)
- Live video + audio with skip to next
- Onchain: startSession, endSession, tipUser (10% fee to treasury)
- Minimal session metadata stored onchain
- Instrument basic analytics/events for retention

## Non-Goals (MVP)
- Complex profiles, filters, moderation tooling (beyond basic report placeholder)
- Full wallet auth; we’ll prompt wallet only when tipping (later upgrade)
- Robust NAT traversal edge cases (rely on STUN/TURN/Livepeer defaults)

## Key Challenges and Analysis
- Matchmaking latency: keep pairing loop tight (queue + immediate spin effect)
- WebRTC reliability: STUN first, fallback to TURN (Livepeer) if needed
- Solana txn UX: defer wallet connect until first tip; program supports sessions regardless of tip
- Treasury logic: fee vault, ensure precise 10% cut; protect against rounding errors
- Abuse: add simple "report/next" and session cool-down if needed (not MVP-critical)
- Dev ergonomics: avoid duplicate dev instances (port conflicts), make media permissions explicit with a preflight step

## Bug Backlog / Current Issues
- EADDRINUSE port 4000: multiple signaling instances started (watch + manual). Symptom: "listen EADDRINUSE: address already in use :::4000".
  - Mitigation: single dev process, add PORT env override, add friendly error handling and exit on EADDRINUSE; optionally auto-pick next free port in dev.
- No camera/mic prompt: we only call getUserMedia after a match. With 1 tab, no match occurs → no prompt.
  - Mitigation: add media preflight UI on /chat (Enable camera/mic button). Only join the queue after stream is granted; show clear guidance on permission denial.

## Architecture Overview
- Frontend: Next.js 14 App Router + Tailwind. Pages: Home (enter name), Chat (video), lightweight state.
- Signaling Server: Node.js + Socket.IO for queue/pairing and SDP/ICE relay (reconnect, heartbeats, rooms).
- Video: WebRTC P2P; Livepeer for TURN/egress relay if required.
- Solana Program: Anchor-based program exposing startSession, endSession, tipUser.
- Storage: Minimal onchain session metadata; optional localStorage for streaks.

## High-level Task Breakdown (TDD-oriented)
1) Repo bootstraps
   - Next.js + Tailwind scaffold
   - Node signaling server scaffold (Socket.IO)
   - Monorepo or single repo with `apps/web`, `apps/signaling`, `programs/solmate`
   - Success: dev servers run, page renders, ws connects locally

2) Matchmaking + Signaling
   - Define queue protocol: join, leave, match, sdp, ice, skip
   - Implement random matchmaker (pair two waiting users)
   - Add per-IP rate limits and heartbeats
   - Success: two local tabs match and exchange SDP/ICE

2.5) Media Preflight UX (New)
   - /chat shows an "Enable camera & mic" CTA that calls getUserMedia upfront
   - Only joins matchmaking after stream OK; show denial instructions with retry
   - Success: User sees browser prompt immediately on /chat; clear state if denied

3) WebRTC + Livepeer integration
   - Create RTCPeerConnection, capture media, render streams
   - Integrate Livepeer TURN config
   - Success: video/audio flows between two tabs

4) Chat UI/UX
   - Home: Enter Name → Start
   - Chat: local/remote video, Skip, Mute, End
   - Spin-to-match animation/feedback
   - Success: smooth transitions, skip instantly rematches

5) Solana Program (MVP)
   - Define accounts: Session PDA `["session", userA, userB, timestamp]`, Treasury (PDA or system account)
   - Instructions: startSession, endSession, tipUser (10% to treasury)
   - Unit tests: start/end session, tip split (90/10), duplicate/reentrancy guards
   - Success: localnet tests passing; IDL generated

6) Onchain Client Hooks
   - JS client to call program: start on connect, end on hangup, tip button
   - Env: `NEXT_PUBLIC_TREASURY`, `PROGRAM_TREASURY`
   - Success: devnet transactions confirmed; 10% diverted to treasury

7) Retention Mechanics
   - Daily streak: localStorage + simple check-in
   - Surprise NFT drop after 5 chats (stub: mint devnet collectible)
   - Success: streak increments; after 5 completed sessions, mint txn sent

8) Analytics + basic safety
   - Event logging (console + stub endpoint)
   - Report button placeholder
   - Rate limits on signaling (per IP/wallet)
   - Success: events visible; report noop endpoint OK

## Immediate Next Steps (Planner → Executor)
- Add media preflight component on `/chat`:
  - Button to request getUserMedia; store stream; then emit `join_queue`
  - Error states: blocked/denied → show how to enable permissions; retry
- Port management for dev:
  - Ensure only one signaling dev process; add guard/log on EADDRINUSE and exit
  - Allow `SIGNALING_PORT` override; document in README
- Dev test checklist:
  - Open two tabs on `/chat`; verify prompt appears and match occurs in <3s
  - Skip rematches instantly

## Success Criteria (MVP Definition of Done)
- Two anonymous users in two tabs can match in <3s and video chat
- Skip rematches instantly; repeated spins feel continuous
- startSession/endSession transactions succeed on devnet; tipUser splits 90/10
- Basic UI with Tailwind and playful feel; no critical errors

## Risks & Mitigations
- NAT/relay: ship with TURN via Livepeer; fallback to TURN-only if needed
- Wallet friction: only prompt on tip; name-only flow otherwise
- Program complexity: start minimal; store only needed metadata
- Signaling abuse: rate limit per IP/wallet and heartbeat disconnects

## Project Status Board
- [x] Planner: draft MVP plan
- [x] Executor: scaffold repo structure
- [ ] Signaling: queue + pairing (Socket.IO, rate limit)
- [ ] WebRTC: P2P video working
- [ ] UI: Name entry and chat screen
- [ ] Solana Program (Anchor): instructions + tests
- [ ] Client hooks: integrate program + env treasury
- [ ] Retention: streaks + NFT drop stub
- [ ] Analytics/safety: events + report + rate limit

## Current Status / Progress Tracking
- Planning draft created. Pending user review. (done)
- Monorepo initialized; Next.js app and Socket.IO signaling server scaffolded and running locally.
- Web connects to signaling; added `/` and `/favicon.ico` routes to avoid 404 noise; `/healthz` returns 200.
- Next.js template image warnings silenced (auto width/height styles).
- Home page updated to Enter Name → Start Chat; Chat screen skeleton added.

## Executor's Feedback or Assistance Requests
- Anchor chosen for speed and tooling (IDL, tests, PDAs).
- Socket.IO chosen for signaling (reconnect/heartbeats/rooms).
- Treasury: create devnet keypair, set envs, use direct account for MVP; later PDA/multisig.
- Provide the devnet treasury public key when ready.

## UI/UX Polish TODO (to revisit)
- Improve ChatPage contrast and visual hierarchy (controls, badges, layout).
- Add playful animations (spin-to-match), nicer buttons, and consistent spacing.
- Ensure accessibility: focus rings, readable contrasts, keyboard actions.
- Media preflight overlay with explicit CTA and denial guidance (new).

## Devnet Treasury Setup (Reference)
Commands:
```
```

## Mobile getUserMedia Error (Planner)
- Symptom: On phone, enabling camera/mic throws "cannot read properties of undefined (reading 'getUserMedia')".
- Likely causes:
  - Insecure context: iOS Safari requires HTTPS (or localhost) for camera/mic. Testing over `http://192.168.x.x` will disable `navigator.mediaDevices`.
  - Legacy API differences on some browsers (webkit-prefixed getUserMedia) when `mediaDevices` is absent.
  - If inside cross-origin context or blocked permissions.
- Proposed fixes (order):
  1) Serve over HTTPS during dev:
     - Expose web via `ngrok http 3000` → `WEB_HTTPS`.
     - Expose signaling via `ngrok http 4000` → `SIG_HTTPS`.
     - Set `NEXT_PUBLIC_SIGNALING_URL=SIG_HTTPS` and run signaling with `ALLOWED_ORIGIN=WEB_HTTPS`.
     - Test on phone using `WEB_HTTPS/chat`.
  2) Add runtime guard + guidance in UI:
     - If `!navigator.mediaDevices?.getUserMedia`, show a banner: "Enable HTTPS to use camera/mic on mobile (iOS requires HTTPS)."
     - Provide retry button and link to instructions.
  3) Optional legacy shim:
     - Fallback to `navigator.webkitGetUserMedia` if present, wrapping in a Promise; only used as last resort.
  4) TURN config soon:
     - Integrate Livepeer TURN to improve mobile connectivity after signaling works over HTTPS.
- Decision needed:
  - Use ngrok (recommended) vs set up local HTTPS cert.
- Success criteria:
  - On phone over HTTPS, preflight button triggers permission prompt and joins queue; P2P connects between phone and desktop.