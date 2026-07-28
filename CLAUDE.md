# CLAUDE.md — CipherChat Project Instructions

This file is read automatically at the start of every Claude Code session. Treat it as ground truth for how to work in this repo.

## 0. Session Startup Routine (do this before anything else, every session)

1. Read `docs/memory.md` in full — it has the current project state, decisions made, and what's next. If it doesn't exist yet, create it using the template at the bottom of this file.
2. Read `docs/Phases.md` and identify which phase is currently active (check `docs/memory.md`'s "Current State" section for this — don't re-derive it from scratch).
3. Skim `docs/rules.md` if you haven't already this session — it's non-negotiable, not a suggestion.
4. Only then start or continue work.

**Never skip a phase.** `docs/Phases.md` exists specifically so work happens in dependency order (e.g. crypto core before UI, networking MVP before 1:1 messaging). If something tempts you to jump ahead (e.g. building UI before the crypto module has passing tests), stop and flag it instead of doing it.

## 1. What This Project Is

CipherChat: a decentralized, E2E-encrypted messaging app. No phone numbers, no email, no centralized account database. Full context lives in:
- `docs/PRD.md` — product scope, features, what "done" means for each version
- `docs/TRD.md` — technical requirements, algorithms, why React Native (not pure-JS libp2p/Waku — see TRD §2)
- `docs/Architecture.md` — component breakdown, diagrams, folder structure
- `docs/Phases.md` — build order with exit criteria per phase
- `docs/rules.md` — coding, crypto, git, and AI-assisted-development conventions

Don't restate these docs' content back as if summarizing them is the task — use them as the spec and build against them.

## 2. Non-Negotiables (from docs/rules.md — repeated here because these are the ones most likely to get shortcut under pressure)

- **No custom cryptographic primitives, ever.** Only libsodium (or another audited library) for primitives. Only the *composition* (Double Ratchet, session management, envelope format) is custom, and it must be validated against published test vectors before it's considered done.
- **No plaintext logging.** Never log key material or message content, including in debug builds.
- **Private keys never leave the device.** No code path — including crash reporting or backup — may transmit a raw private key.
- Anything touching keys, ratchet state, or raw ciphertext must live behind the native crypto module's narrow API. Don't reach around it "just this once."
- If you find yourself about to hand-roll something rules.md says shouldn't be hand-rolled, stop and say so instead of proceeding.

## 3. Tech Stack Quick Reference

React Native (TypeScript strict) · libsodium via native binding · native P2P module (go-waku/nwaku bridge, with a documented WebSocket-relay fallback for MVP) · SQLite w/ encryption at rest · react-native-keychain · react-native-webrtc · viem/ethers.js for the identity/username registry contract. Full rationale in `TRD.md §1-2`.

## 4. Working Style

- Work in the smallest reasonable increments that map to a `docs/Phases.md` deliverable, not the whole phase at once.
- Write tests alongside code, not after — especially anything in `packages/crypto-core` or `packages/protocol` (see `rules.md §7`).
- When a decision has real trade-offs (e.g. Sender Keys vs. per-pair fan-out for groups), write a short ADR in `docs/adr/` per `rules.md §8` rather than just picking silently.
- Follow the branch/commit conventions in `rules.md §6`.

## 5. Updating `docs/memory.md` (do this every session, without being asked)

Update it:
- Before ending a session (always, even if the user just says "stop" or the context is about to run out).
- After finishing any deliverable-sized chunk of work (not after every single file edit — use judgment).
- Immediately if you make an architectural decision, hit a blocker, or deviate from what a doc says (and note *why*).

**How to update it:**
- Keep the `## Current State` section at the top always accurate and current — rewrite it, don't append to it. This is the part a human (or the next session) reads first to get oriented in 30 seconds.
- Append to `## Session Log` — never delete old entries, this is a running history.
- Keep entries factual and short: what changed, what's still open, what's next. Not a narrative.
- If `docs/rules.md`, `docs/TRD.md`, or `docs/Architecture.md` needs updating because of a decision made this session (protocol drift, changed approach), do that update in the same session — don't leave docs and code out of sync.

### Template for `docs/memory.md` (use this if the file doesn't exist yet)

```markdown
# CipherChat — Project Memory

> Read this first, every session. Update it before ending every session.

## Current State
- **Active phase:** (e.g. Phase 0 — Foundations & Spikes)
- **Status:** (one or two lines — what's actively in progress right now)
- **Blockers / open questions:** (or "none")
- **Last touched files/areas:** 

## Key Decisions Log
- YYYY-MM-DD — Decision made, brief why, link to ADR if applicable.

## Session Log
### YYYY-MM-DD
- What was done
- What's left / next steps
- Anything that deviated from the docs, and why
```
