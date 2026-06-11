const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const DEFAULT_DATA_PATH = fs.existsSync('/var/data') ? '/var/data/db.json' : path.join(__dirname, 'db.json');
const DATA_PATH = process.env.DATA_PATH || DEFAULT_DATA_PATH;
const PUBLIC_DIR = path.join(__dirname, 'public');
const MAX_PLAYERS = 4;
const PICKS_PER_PLAYER = 2;
const TOTAL_PICKS = MAX_PLAYERS * PICKS_PER_PLAYER;
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30;

const TEAMS = [
  { name: 'Mexico', group: 'A', flag: '🇲🇽' },
  { name: 'South Africa', group: 'A', flag: '🇿🇦' },
  { name: 'South Korea', group: 'A', flag: '🇰🇷' },
  { name: 'Czech Republic', group: 'A', flag: '🇨🇿' },
  { name: 'Canada', group: 'B', flag: '🇨🇦' },
  { name: 'Bosnia & Herzegovina', group: 'B', flag: '🇧🇦' },
  { name: 'Qatar', group: 'B', flag: '🇶🇦' },
  { name: 'Switzerland', group: 'B', flag: '🇨🇭' },
  { name: 'Brazil', group: 'C', flag: '🇧🇷' },
  { name: 'Morocco', group: 'C', flag: '🇲🇦' },
  { name: 'Haiti', group: 'C', flag: '🇭🇹' },
  { name: 'Scotland', group: 'C', flag: '🏴' },
  { name: 'USA', group: 'D', flag: '🇺🇸' },
  { name: 'Paraguay', group: 'D', flag: '🇵🇾' },
  { name: 'Australia', group: 'D', flag: '🇦🇺' },
  { name: 'Türkiye', group: 'D', flag: '🇹🇷' },
  { name: 'Germany', group: 'E', flag: '🇩🇪' },
  { name: 'Curaçao', group: 'E', flag: '🇨🇼' },
  { name: "Côte d'Ivoire", group: 'E', flag: '🇨🇮' },
  { name: 'Ecuador', group: 'E', flag: '🇪🇨' },
  { name: 'Netherlands', group: 'F', flag: '🇳🇱' },
  { name: 'Japan', group: 'F', flag: '🇯🇵' },
  { name: 'Sweden', group: 'F', flag: '🇸🇪' },
  { name: 'Tunisia', group: 'F', flag: '🇹🇳' },
  { name: 'Belgium', group: 'G', flag: '🇧🇪' },
  { name: 'Egypt', group: 'G', flag: '🇪🇬' },
  { name: 'Iran', group: 'G', flag: '🇮🇷' },
  { name: 'New Zealand', group: 'G', flag: '🇳🇿' },
  { name: 'Spain', group: 'H', flag: '🇪🇸' },
  { name: 'Cabo Verde', group: 'H', flag: '🇨🇻' },
  { name: 'Saudi Arabia', group: 'H', flag: '🇸🇦' },
  { name: 'Uruguay', group: 'H', flag: '🇺🇾' },
  { name: 'France', group: 'I', flag: '🇫🇷' },
  { name: 'Senegal', group: 'I', flag: '🇸🇳' },
  { name: 'Iraq', group: 'I', flag: '🇮🇶' },
  { name: 'Norway', group: 'I', flag: '🇳🇴' },
  { name: 'Argentina', group: 'J', flag: '🇦🇷' },
  { name: 'Algeria', group: 'J', flag: '🇩🇿' },
  { name: 'Austria', group: 'J', flag: '🇦🇹' },
  { name: 'Jordan', group: 'J', flag: '🇯🇴' },
  { name: 'Portugal', group: 'K', flag: '🇵🇹' },
  { name: 'DR Congo', group: 'K', flag: '🇨🇩' },
  { name: 'Uzbekistan', group: 'K', flag: '🇺🇿' },
  { name: 'Colombia', group: 'K', flag: '🇨🇴' },
  { name: 'England', group: 'L', flag: '🏴' },
  { name: 'Croatia', group: 'L', flag: '🇭🇷' },
  { name: 'Ghana', group: 'L', flag: '🇬🇭' },
  { name: 'Panama', group: 'L', flag: '🇵🇦' }
];

const TEAM_ALIASES = {
  'united states': 'USA',
  'usa': 'USA',
  'usmnt': 'USA',
  'czechia': 'Czech Republic',
  'czech republic': 'Czech Republic',
  'turkey': 'Türkiye',
  'türkiye': 'Türkiye',
  'turkiye': 'Türkiye',
  'ivory coast': "Côte d'Ivoire",
  "cote d'ivoire": "Côte d'Ivoire",
  'côte d’ivoire': "Côte d'Ivoire",
  "côte d'ivoire": "Côte d'Ivoire",
  'curacao': 'Curaçao',
  'curaçao': 'Curaçao',
  'cape verde': 'Cabo Verde',
  'cabo verde': 'Cabo Verde',
  'dr congo': 'DR Congo',
  'congo dr': 'DR Congo',
  'korea republic': 'South Korea',
  'south korea': 'South Korea',
  'bosnia-herzegovina': 'Bosnia & Herzegovina',
  'bosnia and herzegovina': 'Bosnia & Herzegovina',
  'bosnia & herzegovina': 'Bosnia & Herzegovina'
};

const FINAL_STATUS_CODES = new Set(['FT', 'AET', 'PEN', 'AWD', 'WO']);

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4'
};

function defaultDb() {
  return {
    users: [],
    sessions: [],
    results: [],
    draft: {
      players: [],
      commissionerId: null,
      started: false,
      completed: false,
      picks: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    },
    settings: {
      scoring: { win: 3, draw: 1, loss: 0 },
      resultsLastSyncedAt: null,
      resultsSource: 'manual'
    }
  };
}

function ensureDb() {
  const dir = path.dirname(DATA_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(DATA_PATH)) {
    fs.writeFileSync(DATA_PATH, JSON.stringify(defaultDb(), null, 2));
  }
}

function migrateDb(db) {
  const base = defaultDb();
  db.users ||= [];
  db.sessions ||= [];
  db.draft ||= base.draft;
  db.draft.players ||= [];
  db.draft.picks ||= [];
  db.results ||= [];
  db.settings ||= base.settings;
  db.settings.scoring ||= base.settings.scoring;
  if (!('resultsLastSyncedAt' in db.settings)) db.settings.resultsLastSyncedAt = null;
  if (!('resultsSource' in db.settings)) db.settings.resultsSource = 'manual';
  if (!('commissionerId' in db.draft)) db.draft.commissionerId = db.draft.players[0] || null;
  db.users.forEach(user => { user.favorites ||= []; });
  if (!db.draft.commissionerId && db.draft.players.length) db.draft.commissionerId = db.draft.players[0];
  db.results = db.results.map(result => normalizeResult(result)).filter(Boolean);
  return db;
}

function readDb() {
  ensureDb();
  const raw = fs.readFileSync(DATA_PATH, 'utf8');
  try {
    return migrateDb(JSON.parse(raw));
  } catch (err) {
    throw new Error('Database file is not valid JSON.');
  }
}

function writeDb(db) {
  migrateDb(db);
  db.draft.updatedAt = new Date().toISOString();
  fs.writeFileSync(DATA_PATH, JSON.stringify(db, null, 2));
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => {
      data += chunk;
      if (data.length > 1024 * 1024) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try { resolve(JSON.parse(data)); }
      catch (err) { reject(new Error('Invalid JSON')); }
    });
  });
}

function publicUser(user) {
  return { id: user.id, name: user.name, favorites: user.favorites || [], createdAt: user.createdAt };
}

function createPasswordHash(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.pbkdf2Sync(password, salt, 120000, 64, 'sha512').toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  const candidate = createPasswordHash(password, salt).split(':')[1];
  if (!salt || !hash || !candidate) return false;
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(candidate, 'hex'));
}

function randomId(prefix) { return `${prefix}_${crypto.randomBytes(12).toString('hex')}`; }
function makeToken() { return crypto.randomBytes(32).toString('hex'); }

function cleanSessions(db) {
  const now = Date.now();
  db.sessions = db.sessions.filter(session => new Date(session.expiresAt).getTime() > now);
}

function getToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice('Bearer '.length).trim();
  return null;
}

function getAuthedUser(req, db) {
  cleanSessions(db);
  const token = getToken(req);
  if (!token) return null;
  const session = db.sessions.find(item => item.token === token);
  if (!session) return null;
  return db.users.find(user => user.id === session.userId) || null;
}

function snakeOrder(playerCount = MAX_PLAYERS, picksPerPlayer = PICKS_PER_PLAYER) {
  const order = [];
  for (let round = 0; round < picksPerPlayer; round++) {
    const base = [...Array(playerCount).keys()];
    const roundOrder = round % 2 === 0 ? base : base.reverse();
    order.push(...roundOrder);
  }
  return order;
}

function normalizeTeamName(name) {
  const raw = String(name || '').trim();
  if (!raw) return null;
  const exact = TEAMS.find(team => team.name.toLowerCase() === raw.toLowerCase());
  if (exact) return exact.name;
  const key = raw.toLowerCase().replace(/[’`]/g, "'");
  const alias = TEAM_ALIASES[key];
  if (alias) return alias;
  return null;
}

function teamMeta(name) {
  return TEAMS.find(team => team.name === name) || { name, group: null, flag: '🏳️' };
}

function cleanScore(value) {
  const num = Number(value);
  if (!Number.isInteger(num) || num < 0 || num > 99) return null;
  return num;
}

function normalizeResult(result) {
  const homeTeam = normalizeTeamName(result.homeTeam);
  const awayTeam = normalizeTeamName(result.awayTeam);
  const homeScore = cleanScore(result.homeScore);
  const awayScore = cleanScore(result.awayScore);
  if (!homeTeam || !awayTeam || homeTeam === awayTeam || homeScore === null || awayScore === null) return null;
  return {
    id: result.id || randomId('result'),
    externalId: result.externalId ? String(result.externalId) : null,
    source: result.source || 'manual',
    stage: result.stage || 'Group stage',
    playedAt: result.playedAt || new Date().toISOString(),
    homeTeam,
    awayTeam,
    homeScore,
    awayScore,
    status: 'final',
    createdAt: result.createdAt || new Date().toISOString(),
    updatedAt: result.updatedAt || new Date().toISOString()
  };
}

function resultPoints(result, teamName) {
  if (result.homeTeam !== teamName && result.awayTeam !== teamName) return 0;
  if (result.homeScore === result.awayScore) return 1;
  const won = (result.homeTeam === teamName && result.homeScore > result.awayScore) ||
    (result.awayTeam === teamName && result.awayScore > result.homeScore);
  return won ? 3 : 0;
}

function buildTeamStats(results) {
  const stats = new Map();
  function get(teamName) {
    if (!stats.has(teamName)) {
      const team = teamMeta(teamName);
      stats.set(teamName, {
        team: teamName,
        flag: team.flag,
        group: team.group,
        played: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        goalDifference: 0,
        points: 0
      });
    }
    return stats.get(teamName);
  }

  for (const result of results) {
    const home = get(result.homeTeam);
    const away = get(result.awayTeam);
    home.played += 1;
    away.played += 1;
    home.goalsFor += result.homeScore;
    home.goalsAgainst += result.awayScore;
    away.goalsFor += result.awayScore;
    away.goalsAgainst += result.homeScore;
    if (result.homeScore === result.awayScore) {
      home.draws += 1;
      away.draws += 1;
      home.points += 1;
      away.points += 1;
    } else if (result.homeScore > result.awayScore) {
      home.wins += 1;
      away.losses += 1;
      home.points += 3;
    } else {
      away.wins += 1;
      home.losses += 1;
      away.points += 3;
    }
    home.goalDifference = home.goalsFor - home.goalsAgainst;
    away.goalDifference = away.goalsFor - away.goalsAgainst;
  }

  return [...stats.values()].sort((a, b) =>
    b.points - a.points || b.goalDifference - a.goalDifference || b.goalsFor - a.goalsFor || a.team.localeCompare(b.team)
  );
}

function buildScoreboard(db, playerUsers) {
  const results = [...(db.results || [])].sort((a, b) => new Date(b.playedAt) - new Date(a.playedAt));
  const teamStatsList = buildTeamStats(results);
  const statsByTeam = new Map(teamStatsList.map(stat => [stat.team, stat]));
  const playerScores = playerUsers.map(player => {
    const picks = db.draft.picks.filter(pick => pick.userId === player.id);
    const teams = picks.map(pick => {
      const meta = teamMeta(pick.team);
      const stats = statsByTeam.get(pick.team) || {
        team: pick.team,
        flag: meta.flag,
        group: meta.group,
        played: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        goalDifference: 0,
        points: 0
      };
      return stats;
    });
    const totalPoints = teams.reduce((sum, team) => sum + team.points, 0);
    const totalGoalDifference = teams.reduce((sum, team) => sum + team.goalDifference, 0);
    const totalGoalsFor = teams.reduce((sum, team) => sum + team.goalsFor, 0);
    return {
      playerId: player.id,
      playerName: player.name,
      slot: player.slot,
      totalPoints,
      totalGoalDifference,
      totalGoalsFor,
      teams
    };
  }).sort((a, b) =>
    b.totalPoints - a.totalPoints || b.totalGoalDifference - a.totalGoalDifference || b.totalGoalsFor - a.totalGoalsFor || a.slot - b.slot
  ).map((row, index) => ({ ...row, rank: index + 1 }));

  return {
    rules: { win: 3, draw: 1, loss: 0, progressionBonus: 0 },
    playerScores,
    teamStats: teamStatsList,
    results,
    lastUpdated: db.settings?.resultsLastSyncedAt || db.draft.updatedAt,
    source: db.settings?.resultsSource || 'manual'
  };
}

function enrichedState(db, viewer = null) {
  migrateDb(db);
  const commissionerId = db.draft.commissionerId || db.draft.players[0] || null;
  const order = snakeOrder(db.draft.players.length || MAX_PLAYERS, PICKS_PER_PLAYER);
  const playerUsers = db.draft.players.map((userId, index) => {
    const user = db.users.find(item => item.id === userId);
    return {
      id: userId,
      name: user?.name || 'Unknown player',
      slot: index + 1,
      isCommissioner: userId === commissionerId
    };
  });
  const takenTeams = new Set(db.draft.picks.map(pick => pick.team));
  const favoriteTeams = new Set(viewer?.favorites || []);
  const currentPickNumber = db.draft.picks.length + 1;
  const currentOrderIndex = order[db.draft.picks.length];
  const currentPlayer = db.draft.started && !db.draft.completed && playerUsers[currentOrderIndex]
    ? playerUsers[currentOrderIndex]
    : null;

  const picks = db.draft.picks.map((pick, index) => {
    const player = playerUsers.find(item => item.id === pick.userId);
    const team = teamMeta(pick.team);
    return {
      pickNumber: index + 1,
      round: Math.floor(index / MAX_PLAYERS) + 1,
      playerId: pick.userId,
      playerName: player?.name || 'Unknown player',
      team: pick.team,
      group: team.group || null,
      flag: team.flag || '🏳️',
      pickedAt: pick.pickedAt
    };
  });

  const teams = TEAMS.map(team => ({
    ...team,
    taken: takenTeams.has(team.name),
    favorite: favoriteTeams.has(team.name),
    pickedBy: picks.find(pick => pick.team === team.name)?.playerName || null
  }));

  const viewerPlayer = viewer ? playerUsers.find(player => player.id === viewer.id) : null;

  return {
    app: {
      title: '2026 World Cup Snake Draft',
      maxPlayers: MAX_PLAYERS,
      picksPerPlayer: PICKS_PER_PLAYER,
      totalPicks: TOTAL_PICKS
    },
    viewer: viewer ? publicUser(viewer) : null,
    draft: {
      started: db.draft.started,
      completed: db.draft.completed,
      players: playerUsers,
      commissionerId,
      currentPickNumber: db.draft.completed ? null : currentPickNumber,
      currentPlayer,
      order: order.map((playerIndex, index) => ({
        pickNumber: index + 1,
        round: Math.floor(index / MAX_PLAYERS) + 1,
        slot: playerIndex + 1,
        playerId: db.draft.players[playerIndex] || null,
        playerName: playerUsers[playerIndex]?.name || `Seat ${playerIndex + 1}`
      })),
      picks,
      teams,
      availableCount: TEAMS.length - db.draft.picks.length,
      canJoin: Boolean(viewer && !viewerPlayer && !db.draft.started && db.draft.players.length < MAX_PLAYERS),
      canStart: Boolean(viewer && !db.draft.started && db.draft.players.length === MAX_PLAYERS && viewer.id === commissionerId),
      canReset: Boolean(viewer && viewer.id === commissionerId),
      canArrangeOrder: Boolean(viewer && viewer.id === commissionerId && !db.draft.started),
      canManageResults: Boolean(viewer && viewer.id === commissionerId),
      canPick: Boolean(viewer && currentPlayer && currentPlayer.id === viewer.id)
    },
    scoreboard: buildScoreboard(db, playerUsers)
  };
}

function serveStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const requestedPath = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
  const safePath = path.normalize(requestedPath).replace(/^([.][.][\/])+/, '');
  const filePath = path.join(PUBLIC_DIR, safePath);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Not found');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
    res.end(data);
  });
}

function upsertResult(db, result) {
  const normalized = normalizeResult(result);
  if (!normalized) throw new Error('Invalid result. Check both teams and scores.');
  const existingIndex = normalized.externalId
    ? db.results.findIndex(item => item.externalId === normalized.externalId)
    : db.results.findIndex(item => item.homeTeam === normalized.homeTeam && item.awayTeam === normalized.awayTeam && item.playedAt.slice(0, 10) === normalized.playedAt.slice(0, 10));
  if (existingIndex >= 0) {
    db.results[existingIndex] = { ...db.results[existingIndex], ...normalized, id: db.results[existingIndex].id, updatedAt: new Date().toISOString() };
  } else {
    db.results.push(normalized);
  }
}

async function syncResultsFromApiFootball(db) {
  const apiKey = process.env.API_FOOTBALL_KEY;
  if (!apiKey) throw new Error('API_FOOTBALL_KEY is not set on Render yet.');

  const response = await fetch('https://v3.football.api-sports.io/fixtures?league=1&season=2026', {
    headers: { 'x-apisports-key': apiKey }
  });
  if (!response.ok) throw new Error(`API-Football sync failed: ${response.status}`);
  const payload = await response.json();
  const fixtures = Array.isArray(payload.response) ? payload.response : [];
  let saved = 0;
  let skipped = 0;

  for (const fixture of fixtures) {
    const status = fixture?.fixture?.status?.short;
    if (!FINAL_STATUS_CODES.has(status)) { skipped += 1; continue; }
    const homeName = normalizeTeamName(fixture?.teams?.home?.name);
    const awayName = normalizeTeamName(fixture?.teams?.away?.name);
    const homeScore = cleanScore(fixture?.goals?.home);
    const awayScore = cleanScore(fixture?.goals?.away);
    if (!homeName || !awayName || homeScore === null || awayScore === null) { skipped += 1; continue; }
    upsertResult(db, {
      id: randomId('result'),
      externalId: String(fixture.fixture.id),
      source: 'api-football',
      stage: fixture.league?.round || 'World Cup',
      playedAt: fixture.fixture?.date || new Date().toISOString(),
      homeTeam: homeName,
      awayTeam: awayName,
      homeScore,
      awayScore,
      status: 'final'
    });
    saved += 1;
  }

  db.settings.resultsLastSyncedAt = new Date().toISOString();
  db.settings.resultsSource = 'api-football';
  writeDb(db);
  return { saved, skipped, totalFixtures: fixtures.length };
}

async function handleCron(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const secret = url.searchParams.get('secret') || '';
  if (!process.env.CRON_SECRET || secret !== process.env.CRON_SECRET) {
    return sendJson(res, 403, { error: 'Bad or missing cron secret.' });
  }
  const db = readDb();
  try {
    const sync = await syncResultsFromApiFootball(db);
    return sendJson(res, 200, { ok: true, sync });
  } catch (err) {
    return sendJson(res, 400, { ok: false, error: err.message });
  }
}

async function handleApi(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const route = `${req.method} ${url.pathname}`;
  const db = readDb();
  const user = getAuthedUser(req, db);

  try {
    if (route === 'POST /api/signup') {
      const body = await parseBody(req);
      const name = String(body.name || '').trim();
      const password = String(body.password || '');
      if (name.length < 2 || name.length > 32) return sendJson(res, 400, { error: 'Name must be between 2 and 32 characters.' });
      if (password.length < 6) return sendJson(res, 400, { error: 'Password must be at least 6 characters.' });
      if (db.users.some(existing => existing.name.toLowerCase() === name.toLowerCase())) return sendJson(res, 409, { error: 'That display name is already taken.' });
      const newUser = { id: randomId('user'), name, passwordHash: createPasswordHash(password), favorites: [], createdAt: new Date().toISOString() };
      const token = makeToken();
      db.users.push(newUser);
      db.sessions.push({ token, userId: newUser.id, createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString() });
      writeDb(db);
      return sendJson(res, 201, { token, user: publicUser(newUser), state: enrichedState(db, newUser) });
    }

    if (route === 'POST /api/login') {
      const body = await parseBody(req);
      const name = String(body.name || '').trim();
      const password = String(body.password || '');
      const existing = db.users.find(item => item.name.toLowerCase() === name.toLowerCase());
      if (!existing || !verifyPassword(password, existing.passwordHash)) return sendJson(res, 401, { error: 'Name or password is incorrect.' });
      existing.favorites ||= [];
      const token = makeToken();
      db.sessions.push({ token, userId: existing.id, createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString() });
      writeDb(db);
      return sendJson(res, 200, { token, user: publicUser(existing), state: enrichedState(db, existing) });
    }

    if (route === 'POST /api/logout') {
      const token = getToken(req);
      if (token) { db.sessions = db.sessions.filter(session => session.token !== token); writeDb(db); }
      return sendJson(res, 200, { ok: true });
    }

    if (!user) return sendJson(res, 401, { error: 'Please log in first.' });

    if (route === 'GET /api/state') {
      writeDb(db);
      return sendJson(res, 200, enrichedState(db, user));
    }

    if (route === 'POST /api/join') {
      if (db.draft.started) return sendJson(res, 400, { error: 'The draft has already started.' });
      if (db.draft.players.includes(user.id)) return sendJson(res, 200, enrichedState(db, user));
      if (db.draft.players.length >= MAX_PLAYERS) return sendJson(res, 400, { error: 'The draft room is full.' });
      db.draft.players.push(user.id);
      if (!db.draft.commissionerId) db.draft.commissionerId = user.id;
      writeDb(db);
      return sendJson(res, 200, enrichedState(db, user));
    }

    if (route === 'POST /api/order') {
      const commissionerId = db.draft.commissionerId || db.draft.players[0] || null;
      if (user.id !== commissionerId) return sendJson(res, 403, { error: 'Only the commissioner can change the order.' });
      if (db.draft.started) return sendJson(res, 400, { error: 'You cannot change the order after the draft starts.' });
      const body = await parseBody(req);
      const nextPlayers = Array.isArray(body.players) ? body.players.map(String) : [];
      if (nextPlayers.length !== db.draft.players.length) return sendJson(res, 400, { error: 'The draft order must include every joined player.' });
      const currentSet = new Set(db.draft.players);
      const nextSet = new Set(nextPlayers);
      if (nextSet.size !== nextPlayers.length) return sendJson(res, 400, { error: 'Each player can only appear once in the order.' });
      if (nextPlayers.some(playerId => !currentSet.has(playerId)) || nextSet.size !== currentSet.size) return sendJson(res, 400, { error: 'The draft order can only use players already in the room.' });
      db.draft.players = nextPlayers;
      writeDb(db);
      return sendJson(res, 200, enrichedState(db, user));
    }

    if (route === 'POST /api/favorites') {
      const body = await parseBody(req);
      const teamName = String(body.team || '').trim();
      const team = TEAMS.find(item => item.name.toLowerCase() === teamName.toLowerCase());
      if (!team) return sendJson(res, 404, { error: 'That team is not in the draft pool.' });
      user.favorites ||= [];
      const hasFavorite = user.favorites.includes(team.name);
      const shouldFavorite = typeof body.favorite === 'boolean' ? body.favorite : !hasFavorite;
      if (shouldFavorite && !hasFavorite) user.favorites.push(team.name);
      if (!shouldFavorite && hasFavorite) user.favorites = user.favorites.filter(item => item !== team.name);
      writeDb(db);
      return sendJson(res, 200, enrichedState(db, user));
    }

    if (route === 'POST /api/start') {
      const commissionerId = db.draft.commissionerId || db.draft.players[0] || null;
      if (db.draft.started) return sendJson(res, 400, { error: 'The draft has already started.' });
      if (commissionerId !== user.id) return sendJson(res, 403, { error: 'Only the commissioner can start the draft.' });
      if (db.draft.players.length !== MAX_PLAYERS) return sendJson(res, 400, { error: 'You need four players before starting.' });
      db.draft.started = true;
      db.draft.completed = false;
      writeDb(db);
      return sendJson(res, 200, enrichedState(db, user));
    }

    if (route === 'POST /api/pick') {
      const body = await parseBody(req);
      const teamName = String(body.team || '').trim();
      const team = TEAMS.find(item => item.name.toLowerCase() === teamName.toLowerCase());
      if (!db.draft.started) return sendJson(res, 400, { error: 'The draft has not started yet.' });
      if (db.draft.completed) return sendJson(res, 400, { error: 'The draft is already complete.' });
      if (!team) return sendJson(res, 404, { error: 'That team is not in the draft pool.' });
      if (db.draft.picks.some(pick => pick.team === team.name)) return sendJson(res, 409, { error: `${team.name} has already been selected.` });
      const order = snakeOrder(MAX_PLAYERS, PICKS_PER_PLAYER);
      const currentPlayerIndex = order[db.draft.picks.length];
      const expectedUserId = db.draft.players[currentPlayerIndex];
      if (user.id !== expectedUserId) return sendJson(res, 403, { error: 'It is not your pick right now.' });
      db.draft.picks.push({ userId: user.id, team: team.name, pickedAt: new Date().toISOString() });
      if (db.draft.picks.length >= TOTAL_PICKS) db.draft.completed = true;
      writeDb(db);
      return sendJson(res, 200, enrichedState(db, user));
    }

    if (route === 'POST /api/result') {
      const commissionerId = db.draft.commissionerId || db.draft.players[0] || null;
      if (user.id !== commissionerId) return sendJson(res, 403, { error: 'Only the commissioner can add results.' });
      const body = await parseBody(req);
      const result = normalizeResult({
        id: randomId('result'),
        source: 'manual',
        stage: String(body.stage || 'Group stage').trim() || 'Group stage',
        playedAt: body.playedAt ? new Date(body.playedAt).toISOString() : new Date().toISOString(),
        homeTeam: body.homeTeam,
        awayTeam: body.awayTeam,
        homeScore: body.homeScore,
        awayScore: body.awayScore,
        status: 'final'
      });
      if (!result) return sendJson(res, 400, { error: 'Please choose two different teams and valid scores.' });
      upsertResult(db, result);
      db.settings.resultsSource = 'manual';
      writeDb(db);
      return sendJson(res, 200, enrichedState(db, user));
    }

    if (route === 'POST /api/result/delete') {
      const commissionerId = db.draft.commissionerId || db.draft.players[0] || null;
      if (user.id !== commissionerId) return sendJson(res, 403, { error: 'Only the commissioner can delete results.' });
      const body = await parseBody(req);
      const resultId = String(body.resultId || '');
      const before = db.results.length;
      db.results = db.results.filter(result => result.id !== resultId);
      if (db.results.length === before) return sendJson(res, 404, { error: 'Result not found.' });
      writeDb(db);
      return sendJson(res, 200, enrichedState(db, user));
    }

    if (route === 'POST /api/results/sync') {
      const commissionerId = db.draft.commissionerId || db.draft.players[0] || null;
      if (user.id !== commissionerId) return sendJson(res, 403, { error: 'Only the commissioner can sync results.' });
      const sync = await syncResultsFromApiFootball(db);
      return sendJson(res, 200, { ...enrichedState(db, user), sync });
    }

    if (route === 'POST /api/reset') {
      const commissionerId = db.draft.commissionerId || db.draft.players[0] || null;
      if (commissionerId !== user.id) return sendJson(res, 403, { error: 'Only the commissioner can reset the draft.' });
      const ok = url.searchParams.get('confirm') === 'yes';
      if (!ok) return sendJson(res, 400, { error: 'Reset requires confirmation.' });
      db.draft = defaultDb().draft;
      db.draft.players = [user.id];
      db.draft.commissionerId = user.id;
      db.results = [];
      db.settings.resultsLastSyncedAt = null;
      db.settings.resultsSource = 'manual';
      writeDb(db);
      return sendJson(res, 200, enrichedState(db, user));
    }

    return sendJson(res, 404, { error: 'API route not found.' });
  } catch (err) {
    return sendJson(res, 400, { error: err.message || 'Something went wrong.' });
  }
}

const server = http.createServer((req, res) => {
  if (req.url.startsWith('/api/cron/update-results')) return handleCron(req, res);
  if (req.url.startsWith('/api/')) return handleApi(req, res);
  return serveStatic(req, res);
});

server.listen(PORT, () => {
  ensureDb();
  console.log(`2026 World Cup Snake Draft running on http://localhost:${PORT}`);
  console.log(`Data file: ${DATA_PATH}`);
});
