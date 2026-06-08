# 2026 World Cup Snake Draft

A simple four-player web app for a **2026 World Cup snake draft**.

## What it does

- Lets people create an account and log in
- Lets four people join the same draft room
- Uses snake-draft rules for 8 total picks:
  - Round 1: Seat 1 → Seat 2 → Seat 3 → Seat 4
  - Round 2: Seat 4 → Seat 3 → Seat 2 → Seat 1
- Everyone drafts two teams
- Shows a live draft board, current picker, order, and available teams
- Stores everything locally in `db.json`

## Run it locally

```bash
cd world-cup-snake-draft
npm start
```

Open:

```text
http://localhost:3000
```

For local testing with four people on the same Wi-Fi, find your computer’s local IP address and share:

```text
http://YOUR_LOCAL_IP:3000
```

## Deploy it online

This is a plain Node app with no external packages. It can be deployed to services such as Render, Railway, Fly.io, or a VPS.

Suggested settings:

- Build command: leave blank or use `npm install`
- Start command: `npm start`
- Node version: 20 or newer

Important: the app stores data in `db.json`. On some free hosts, files reset when the app redeploys or sleeps. For a serious long-term version, swap `db.json` for a hosted database such as Postgres, Supabase, or SQLite with persistent disk.

## Resetting the draft

The first person to join the draft becomes the commissioner. They can reset the draft from the app.

## Team pool

The team pool is seeded from the 48-team 2026 World Cup group list available at the time this app was created.
