# 2026 World Cup Snake Draft

A simple four-person World Cup snake draft website.

## Features

- Create account / log in
- Four draft seats
- Commissioner can manually set pick 1, 2, 3 and 4 before starting
- Snake draft order: 1, 2, 3, 4, then 4, 3, 2, 1
- Eight total picks, two teams each
- Personal team favourites saved to each account
- Sound alert when it is your turn to pick
- Live shared draft board
- Locked picks once selected
- Live scoreboard after the draft
- Scoring: win = 3, draw = 1, loss = 0
- Commissioner can add results manually inside the website
- Optional API-Football sync endpoint for automatic result updates

## Run locally

```bash
npm install
npm start
```

Open:

```text
http://localhost:3000
```

## Render settings

Use Render as a Web Service, not a Static Site.

Build command:

```bash
npm install
```

Start command:

```bash
npm start
```

## Important persistence note

The app saves accounts, picks and results into `db.json`.

On Render, local files can reset on redeploys/restarts unless you use persistent storage. For the safest setup, add a Render Persistent Disk mounted at `/var/data`. This app automatically uses `/var/data/db.json` if that folder exists.

If you stay on the free/no-disk setup, avoid redeploying after the draft starts because your saved picks may reset.

## Optional automatic World Cup result sync

The website can sync final World Cup results from API-Football if you set these Render environment variables:

```text
API_FOOTBALL_KEY=your_api_football_key
CRON_SECRET=make-up-a-long-secret-code
```

Then create a Render Cron Job that calls:

```text
curl "https://YOUR-RENDER-LINK.onrender.com/api/cron/update-results?secret=YOUR_CRON_SECRET"
```

Suggested schedule: once each morning.

You can also click **Sync results** inside the website if you are the commissioner.

## Draft alert sound

The app will try to play:

```text
public/draft-alert.mp3
```

If that file is not there, it uses a built-in generated alert sound instead. To use your own sound, add an MP3 called `draft-alert.mp3` inside the `public` folder.
