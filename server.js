const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const DATA_PATH = process.env.DATA_PATH || path.join(__dirname, 'db.json');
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

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function defaultDb() {
  return {
    users: [],
    sessions: [],
    draft: {
      players: [],
      commissionerId: null,
      started: false,
      completed: false,
      picks: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
  };
}

function ensureDb() {
  if (!fs.existsSync(DATA_PATH)) {
    fs.writeFileSync(DATA_PATH, JSON.stringify(defaultDb(), null, 2));
  }
}

function migrateDb(db) {
  db.users ||= [];
  db.sessions ||= [];
  db.draft ||= defaultDb().draft;
  db.draft.players ||= [];
  db.draft.picks ||= [];
  if (!('commissionerId' in db.draft)) db.draft.commissionerId = db.draft.players[0] || null;
  db.users.forEach(user => {
    user.favorites ||= [];
  });
  if (!db.draft.commissionerId && db.draft.players.length) {
    db.draft.commissionerId = db.draft.players[0];
  }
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
      try {
        resolve(JSON.parse(data));
      } catch (err) {
        reject(new Error('Invalid JSON'));
      }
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
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(candidate, 'hex'));
}

function randomId(prefix) {
  return `${prefix}_${crypto.randomBytes(12).toString('hex')}`;
}

function makeToken() {
  return crypto.randomBytes(32).toString('hex');
}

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
    const team = TEAMS.find(item => item.name === pick.team);
    return {
      pickNumber: index + 1,
      round: Math.floor(index / MAX_PLAYERS) + 1,
      playerId: pick.userId,
      playerName: player?.name || 'Unknown player',
      team: pick.team,
      group: team?.group || null,
      flag: team?.flag || '🏳️',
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
      canPick: Boolean(viewer && currentPlayer && currentPlayer.id === viewer.id)
    }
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
      if (name.length < 2 || name.length > 32) {
        return sendJson(res, 400, { error: 'Name must be between 2 and 32 characters.' });
      }
      if (password.length < 6) {
        return sendJson(res, 400, { error: 'Password must be at least 6 characters.' });
      }
      if (db.users.some(existing => existing.name.toLowerCase() === name.toLowerCase())) {
        return sendJson(res, 409, { error: 'That display name is already taken.' });
      }
      const newUser = {
        id: randomId('user'),
        name,
        passwordHash: createPasswordHash(password),
        favorites: [],
        createdAt: new Date().toISOString()
      };
      const token = makeToken();
      db.users.push(newUser);
      db.sessions.push({
        token,
        userId: newUser.id,
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString()
      });
      writeDb(db);
      return sendJson(res, 201, { token, user: publicUser(newUser), state: enrichedState(db, newUser) });
    }

    if (route === 'POST /api/login') {
      const body = await parseBody(req);
      const name = String(body.name || '').trim();
      const password = String(body.password || '');
      const existing = db.users.find(item => item.name.toLowerCase() === name.toLowerCase());
      if (!existing || !verifyPassword(password, existing.passwordHash)) {
        return sendJson(res, 401, { error: 'Name or password is incorrect.' });
      }
      existing.favorites ||= [];
      const token = makeToken();
      db.sessions.push({
        token,
        userId: existing.id,
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString()
      });
      writeDb(db);
      return sendJson(res, 200, { token, user: publicUser(existing), state: enrichedState(db, existing) });
    }

    if (route === 'POST /api/logout') {
      const token = getToken(req);
      if (token) {
        db.sessions = db.sessions.filter(session => session.token !== token);
        writeDb(db);
      }
      return sendJson(res, 200, { ok: true });
    }

    if (!user) {
      return sendJson(res, 401, { error: 'Please log in first.' });
    }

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
      if (nextPlayers.some(playerId => !currentSet.has(playerId)) || nextSet.size !== currentSet.size) {
        return sendJson(res, 400, { error: 'The draft order can only use players already in the room.' });
      }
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

      db.draft.picks.push({
        userId: user.id,
        team: team.name,
        pickedAt: new Date().toISOString()
      });
      if (db.draft.picks.length >= TOTAL_PICKS) {
        db.draft.completed = true;
      }
      writeDb(db);
      return sendJson(res, 200, enrichedState(db, user));
    }

    if (route === 'POST /api/reset') {
      const commissionerId = db.draft.commissionerId || db.draft.players[0] || null;
      if (commissionerId !== user.id) return sendJson(res, 403, { error: 'Only the commissioner can reset the draft.' });
      db.draft = defaultDb().draft;
      db.draft.players = [user.id];
      db.draft.commissionerId = user.id;
      writeDb(db);
      return sendJson(res, 200, enrichedState(db, user));
    }

    return sendJson(res, 404, { error: 'API route not found.' });
  } catch (err) {
    return sendJson(res, 400, { error: err.message || 'Something went wrong.' });
  }
}

const server = http.createServer((req, res) => {
  if (req.url.startsWith('/api/')) return handleApi(req, res);
  return serveStatic(req, res);
});

server.listen(PORT, () => {
  ensureDb();
  console.log(`2026 World Cup Snake Draft running on http://localhost:${PORT}`);
});
