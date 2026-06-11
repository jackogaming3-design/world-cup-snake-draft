const app = document.querySelector('#app');
const toast = document.querySelector('#toast');
const STORAGE_KEY = 'wcSnakeDraftToken';
const SOUND_KEY = 'wcSnakeDraftSound';

let token = localStorage.getItem(STORAGE_KEY) || '';
let state = null;
let authMode = 'signup';
let filters = { search: '', group: 'all', availability: 'available' };
let pollTimer = null;
let soundEnabled = localStorage.getItem(SOUND_KEY) !== 'off';
let audioContext = null;
let customAudio = null;
let lastTurnKey = '';

const escapeHtml = (value = '') => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#039;');

function notify(message) {
  toast.textContent = message;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2800);
}

function playGeneratedTurnSound() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    audioContext ||= new AudioCtx();
    if (audioContext.state === 'suspended') audioContext.resume().catch(() => null);

    const now = audioContext.currentTime;
    const master = audioContext.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(0.24, now + 0.02);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 1.08);
    master.connect(audioContext.destination);

    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((frequency, index) => {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      const start = now + index * 0.16;
      oscillator.type = index === notes.length - 1 ? 'triangle' : 'square';
      oscillator.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.16, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);
      oscillator.connect(gain);
      gain.connect(master);
      oscillator.start(start);
      oscillator.stop(start + 0.22);
    });
  } catch (err) {
    console.warn('Generated turn sound could not play:', err);
  }
}

function playTurnSound() {
  if (!soundEnabled) return;
  try {
    customAudio ||= new Audio('/draft-alert.mp3');
    customAudio.volume = 0.75;
    customAudio.currentTime = 0;
    const playPromise = customAudio.play();
    if (playPromise?.catch) playPromise.catch(() => playGeneratedTurnSound());
  } catch (err) {
    playGeneratedTurnSound();
  }
}

function maybePlayTurnSound(nextState) {
  const draft = nextState?.draft;
  const viewer = nextState?.viewer;
  const isMyTurn = Boolean(draft?.started && !draft?.completed && draft.currentPlayer?.id === viewer?.id);
  const nextTurnKey = isMyTurn ? `${draft.currentPickNumber}:${viewer.id}` : '';

  if (isMyTurn && nextTurnKey && nextTurnKey !== lastTurnKey) {
    lastTurnKey = nextTurnKey;
    playTurnSound();
    notify('You are on the clock!');
    return;
  }

  if (!isMyTurn) lastTurnKey = '';
}

function applyState(nextState, options = {}) {
  state = nextState;
  if (options.checkTurn !== false) maybePlayTurnSound(state);
  renderDashboard();
}

async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(path, { ...options, headers });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) {
      localStorage.removeItem(STORAGE_KEY);
      token = '';
      state = null;
      renderAuth();
    }
    throw new Error(payload.error || 'Something went wrong.');
  }
  return payload;
}

function setToken(nextToken) {
  token = nextToken;
  if (nextToken) localStorage.setItem(STORAGE_KEY, nextToken);
  else localStorage.removeItem(STORAGE_KEY);
}

function startPolling() {
  clearInterval(pollTimer);
  if (!token) return;
  pollTimer = setInterval(refreshState, 2500);
}

async function refreshState(silent = true) {
  if (!token) return renderAuth();
  try {
    const nextState = await api('/api/state');
    applyState(nextState);
  } catch (err) {
    if (!silent) notify(err.message);
  }
}

function renderAuth() {
  clearInterval(pollTimer);
  app.innerHTML = `
    <div class="auth-wrap">
      <section class="hero-card">
        <span class="kicker">⚽ Four mates • eight picks • one draft board</span>
        <h1>2026 World Cup Snake Draft</h1>
        <p>Create an account, favourite your preferred teams, then draft two World Cup nations each. The order snakes back in round two, so pick four also gets pick five.</p>
        <div class="hero-actions">
          <span class="badge live">Live shared room</span>
          <span class="badge">4 players</span>
          <span class="badge">2 teams each</span>
          <span class="badge">Favourites</span>
          <span class="badge">Pick alert sound</span>
        </div>
      </section>

      <section class="auth-card">
        <div class="tabs">
          <button class="tab ${authMode === 'signup' ? 'active' : ''}" data-auth-tab="signup">Create account</button>
          <button class="tab ${authMode === 'login' ? 'active' : ''}" data-auth-tab="login">Log in</button>
        </div>
        <h2>${authMode === 'signup' ? 'Join the draft' : 'Welcome back'}</h2>
        <p>${authMode === 'signup' ? 'Use a simple display name and password. This is made for a private mates draft, not a public betting site.' : 'Log back in to keep drafting from the same account.'}</p>
        <form id="authForm" class="form-stack">
          <div>
            <label for="name">Display name</label>
            <input id="name" class="input" autocomplete="username" placeholder="e.g. Jackson" required />
          </div>
          <div>
            <label for="password">Password</label>
            <input id="password" class="input" autocomplete="current-password" type="password" minlength="6" placeholder="Minimum 6 characters" required />
          </div>
          <button class="btn" type="submit">${authMode === 'signup' ? 'Create account' : 'Log in'}</button>
        </form>
        <p class="footer-note">Tip: once this is hosted, send the link to the other three people. Everyone sees the same draft state.</p>
      </section>
    </div>
  `;

  document.querySelectorAll('[data-auth-tab]').forEach(button => {
    button.addEventListener('click', () => {
      authMode = button.dataset.authTab;
      renderAuth();
    });
  });

  document.querySelector('#authForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = document.querySelector('#name').value.trim();
    const password = document.querySelector('#password').value;
    try {
      const result = await api(authMode === 'signup' ? '/api/signup' : '/api/login', {
        method: 'POST',
        body: JSON.stringify({ name, password })
      });
      setToken(result.token);
      state = result.state;
      notify(authMode === 'signup' ? 'Account created. You’re in.' : 'Logged in. Good to go.');
      renderDashboard();
      startPolling();
    } catch (err) {
      notify(err.message);
    }
  });
}

function renderDashboard() {
  if (!state) return;
  const { draft, viewer, app: appMeta } = state;
  const statusLabel = draft.completed ? 'Draft complete' : draft.started ? 'Live draft' : 'Lobby open';
  const currentText = draft.completed
    ? 'All teams drafted'
    : draft.started && draft.currentPlayer
      ? draft.currentPlayer.name
      : 'Waiting to start';
  const pickedCount = draft.picks.length;
  const isInRoom = draft.players.some(player => player.id === viewer.id);

  app.innerHTML = `
    <section class="hero">
      <div class="hero-card">
        <span class="kicker">${draft.started ? '🟢 Live snake draft' : '⚪ Draft lobby'}</span>
        <h1>${escapeHtml(appMeta.title)}</h1>
        <p>Four players. The commissioner can set pick 1, 2, 3 and 4 before starting. Round two flips back 4 → 3 → 2 → 1.</p>
        <div class="hero-actions">
          ${draft.canJoin ? '<button class="btn" data-action="join">Join draft room</button>' : ''}
          ${draft.canStart ? '<button class="btn" data-action="start">Start draft</button>' : ''}
          <button class="btn secondary" data-action="toggle-sound">${soundEnabled ? 'Sound on 🔊' : 'Sound off 🔇'}</button>
          <button class="btn secondary" data-action="test-sound">Test sound</button>
          <button class="btn secondary" data-action="logout">Sign out</button>
        </div>
      </div>
      <aside class="status-card panel">
        <div class="current-pick ${draft.canPick ? 'you-pick' : ''}">
          <small>${escapeHtml(statusLabel)}</small>
          <strong>${escapeHtml(currentText)}</strong>
          <span class="pick-number">${draft.completed ? '✓' : draft.currentPickNumber || '-'}</span>
        </div>
        <div class="stat-row">
          <div class="stat"><strong>${draft.players.length}/4</strong><span>players</span></div>
          <div class="stat"><strong>${pickedCount}/8</strong><span>picks</span></div>
          <div class="stat"><strong>${draft.availableCount}</strong><span>teams left</span></div>
        </div>
      </aside>
    </section>

    <section class="dashboard-grid">
      <aside class="sidebar">
        ${renderRoomPanel(isInRoom)}
        ${renderOrderPanel()}
        ${renderControlsPanel()}
      </aside>
      <section class="main-board">
        ${renderDraftBoard()}
        ${renderScoreboardPanel()}
        ${renderTeamsPanel()}
      </section>
    </section>
  `;

  bindDashboardEvents();
}

function renderRoomPanel(isInRoom) {
  const players = [...state.draft.players];
  while (players.length < 4) players.push(null);
  return `
    <section class="panel">
      <h2>Draft room</h2>
      <p class="panel-copy">Logged in as <strong>${escapeHtml(state.viewer.name)}</strong>${isInRoom ? '. You have a seat.' : '. Join to claim a seat.'}</p>
      <div class="seats">
        ${players.map((player, index) => `
          <div class="seat">
            <div class="seat-number">${index + 1}</div>
            <div>
              <strong>${player ? escapeHtml(player.name) : 'Open seat'}</strong>
              <span>${player ? (player.isCommissioner ? 'Commissioner' : `Pick slot ${index + 1}`) : 'Waiting for a player'}</span>
            </div>
            <span class="badge ${player ? 'live' : ''}">${player ? 'Ready' : 'Open'}</span>
          </div>
        `).join('')}
      </div>
    </section>
  `;
}

function renderOrderPanel() {
  const { draft } = state;
  return `
    <section class="panel">
      <h3>Snake order</h3>
      <div class="order-track">
        ${draft.order.map(item => {
          const isPicked = item.pickNumber <= draft.picks.length;
          const isActive = !draft.completed && draft.started && item.pickNumber === draft.currentPickNumber;
          return `
            <div class="order-item ${isPicked ? 'picked' : ''} ${isActive ? 'active' : ''}">
              <div class="order-number">${item.pickNumber}</div>
              <div>
                <strong>Round ${item.round} • Pick slot ${item.slot}</strong><br />
                <span>${escapeHtml(item.playerName)}</span>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </section>
  `;
}

function renderOrderEditor() {
  const { draft } = state;
  if (!draft.canArrangeOrder || draft.started) return '';
  if (!draft.players.length) return '';

  const rows = [0, 1, 2, 3].map(index => {
    const selectedPlayer = draft.players[index];
    return `
      <label class="order-editor-row">
        <span>Pick ${index + 1}</span>
        <select class="select order-select" data-order-slot="${index}" ${draft.players.length < 2 ? 'disabled' : ''}>
          ${draft.players.map(player => `
            <option value="${escapeHtml(player.id)}" ${selectedPlayer?.id === player.id ? 'selected' : ''}>${escapeHtml(player.name)}</option>
          `).join('')}
        </select>
      </label>
    `;
  }).join('');

  return `
    <div class="order-editor">
      <h4>Set pick order</h4>
      <p class="panel-copy">Choose who gets pick 1, 2, 3 and 4 before you start.</p>
      ${rows}
      <button class="btn secondary" data-action="save-order" ${draft.players.length < 2 ? 'disabled' : ''}>Save pick order</button>
    </div>
  `;
}

function renderControlsPanel() {
  const { draft } = state;
  if (!draft.canReset) {
    return `
      <section class="panel">
        <h3>How it works</h3>
        <p class="panel-copy">Favourite teams with the star. When it’s your turn, your account plays a quick draft alert sound.</p>
      </section>
    `;
  }
  return `
    <section class="panel">
      <h3>Commissioner controls</h3>
      ${renderOrderEditor()}
      <p class="panel-copy">Reset clears all picks and starts a new lobby with you as commissioner.</p>
      <button class="btn danger" data-action="reset">Reset draft</button>
    </section>
  `;
}

function renderDraftBoard() {
  const { draft } = state;
  const columns = draft.players.map(player => {
    const playerPicks = draft.picks.filter(pick => pick.playerId === player.id);
    const isActive = draft.currentPlayer?.id === player.id && draft.started && !draft.completed;
    return `
      <div class="draft-tile ${isActive ? 'active' : ''}">
        <h4>
          <span>${escapeHtml(player.name)}</span>
          <span class="badge">Pick slot ${player.slot}</span>
        </h4>
        <div class="pick-list">
          ${[0, 1].map(index => {
            const pick = playerPicks[index];
            if (!pick) return `<div class="pick-chip empty">Pick ${index + 1}<span>Available</span></div>`;
            return `
              <div class="pick-chip">
                <span class="team"><span>${pick.flag}</span>${escapeHtml(pick.team)}</span>
                <span class="group-pill">#${pick.pickNumber}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }).join('');

  return `
    <section class="panel">
      <h2>Draft board</h2>
      <p class="panel-copy">This is the live board everyone sees. Picks lock immediately once selected.</p>
      <div class="board-grid">
        ${columns || '<p class="panel-copy">No one has joined yet.</p>'}
      </div>
    </section>
  `;
}

function formatDate(value) {
  if (!value) return 'Not synced yet';
  try {
    return new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return value;
  }
}

function renderScoreboardPanel() {
  const { draft, scoreboard } = state;
  const playerScores = scoreboard?.playerScores || [];
  const results = scoreboard?.results || [];
  const draftedCount = draft.picks.length;
  return `
    <section class="panel scoreboard-panel" style="margin-top:18px;">
      <div class="section-header">
        <div>
          <h2>Live scoreboard</h2>
          <p class="panel-copy">Scoring is simple: win = 3, draw = 1, loss = 0. Picks stay locked; results only update the scores.</p>
        </div>
        <div class="score-rules">
          <span>W 3</span><span>D 1</span><span>L 0</span>
        </div>
      </div>

      ${draftedCount === 0 ? '<p class="panel-copy">No teams have been drafted yet. Once picks are locked, they’ll show here with their points.</p>' : `
        <div class="scoreboard-table-wrap">
          <table class="scoreboard-table">
            <thead>
              <tr>
                <th>Rank</th>
                <th>Player</th>
                <th>Teams</th>
                <th>Pts</th>
                <th>GD</th>
              </tr>
            </thead>
            <tbody>
              ${playerScores.map(row => `
                <tr>
                  <td>#${row.rank}</td>
                  <td><strong>${escapeHtml(row.playerName)}</strong></td>
                  <td>
                    <div class="score-team-list">
                      ${row.teams.length ? row.teams.map(team => `
                        <span class="score-team-chip" title="${team.wins}W ${team.draws}D ${team.losses}L">
                          <span>${team.flag}</span>${escapeHtml(team.team)} <strong>${team.points}</strong>
                        </span>
                      `).join('') : '<span class="muted">No picks yet</span>'}
                    </div>
                  </td>
                  <td class="score-big">${row.totalPoints}</td>
                  <td>${row.totalGoalDifference > 0 ? '+' : ''}${row.totalGoalDifference}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `}

      <div class="results-meta">
        <span>Results saved: <strong>${results.length}</strong></span>
        <span>Last update: <strong>${escapeHtml(formatDate(scoreboard?.lastUpdated))}</strong></span>
        <span>Source: <strong>${escapeHtml(scoreboard?.source || 'manual')}</strong></span>
      </div>

      ${draft.canManageResults ? renderResultsManager() : ''}
      ${renderRecentResults(results)}
    </section>
  `;
}

function renderResultsManager() {
  const teams = state.draft.teams.map(team => team.name).sort((a, b) => a.localeCompare(b));
  const options = teams.map(team => `<option value="${escapeHtml(team)}">${escapeHtml(team)}</option>`).join('');
  return `
    <div class="results-manager">
      <h3>Commissioner result update</h3>
      <p class="panel-copy">Use this to add a result manually, or sync automatically if you’ve set up the World Cup API key on Render.</p>
      <form id="resultForm" class="result-form">
        <label>
          <span>Home team</span>
          <select class="select" id="homeTeam" required>${options}</select>
        </label>
        <label>
          <span>Score</span>
          <input class="input score-input" id="homeScore" type="number" min="0" max="99" value="0" required />
        </label>
        <label>
          <span>Away team</span>
          <select class="select" id="awayTeam" required>${options}</select>
        </label>
        <label>
          <span>Score</span>
          <input class="input score-input" id="awayScore" type="number" min="0" max="99" value="0" required />
        </label>
        <label>
          <span>Stage</span>
          <input class="input" id="stage" value="Group stage" />
        </label>
        <label>
          <span>Date</span>
          <input class="input" id="playedAt" type="date" />
        </label>
        <button class="btn" type="submit">Save result</button>
        <button class="btn secondary" type="button" data-action="sync-results">Sync results</button>
      </form>
    </div>
  `;
}

function renderRecentResults(results) {
  if (!results.length) return '<p class="panel-copy" style="margin-top:14px;">No match results saved yet.</p>';
  return `
    <div class="recent-results">
      <h3>Recent results</h3>
      <div class="results-list">
        ${results.slice(0, 10).map(result => `
          <div class="result-row">
            <div>
              <strong>${escapeHtml(result.homeTeam)} ${result.homeScore} - ${result.awayScore} ${escapeHtml(result.awayTeam)}</strong>
              <span>${escapeHtml(result.stage || 'World Cup')} • ${escapeHtml(formatDate(result.playedAt))} • ${escapeHtml(result.source || 'manual')}</span>
            </div>
            ${state.draft.canManageResults ? `<button class="mini-btn" data-delete-result="${escapeHtml(result.id)}">Delete</button>` : ''}
          </div>
        `).join('')}
      </div>
    </div>
  `;
}


function getFilteredTeams() {
  return state.draft.teams.filter(team => {
    const matchesSearch = !filters.search || team.name.toLowerCase().includes(filters.search.toLowerCase());
    const matchesGroup = filters.group === 'all' || team.group === filters.group;
    const matchesAvailability =
      filters.availability === 'all' ||
      (filters.availability === 'available' ? !team.taken : false) ||
      (filters.availability === 'taken' ? team.taken : false) ||
      (filters.availability === 'favorites' ? team.favorite : false);
    return matchesSearch && matchesGroup && matchesAvailability;
  });
}

function renderTeamsPanel() {
  const { draft } = state;
  const teams = getFilteredTeams();
  const groups = [...new Set(draft.teams.map(team => team.group))].sort();
  const favoriteCount = draft.teams.filter(team => team.favorite).length;
  return `
    <section class="panel" style="margin-top:18px;">
      <h2>Team pool</h2>
      <p class="panel-copy">${draft.canPick ? 'You are on the clock. Pick your country.' : draft.started && !draft.completed ? 'Waiting for the current manager to pick.' : 'Star your favourites before the draft starts, then filter to them later.'}</p>
      <div class="tools-row">
        <input class="input" id="teamSearch" value="${escapeHtml(filters.search)}" placeholder="Search teams..." />
        <select class="select" id="groupFilter" aria-label="Filter by group">
          <option value="all">All groups</option>
          ${groups.map(group => `<option value="${group}" ${filters.group === group ? 'selected' : ''}>Group ${group}</option>`).join('')}
        </select>
        <select class="select" id="availabilityFilter" aria-label="Filter by availability">
          <option value="available" ${filters.availability === 'available' ? 'selected' : ''}>Available</option>
          <option value="favorites" ${filters.availability === 'favorites' ? 'selected' : ''}>My favourites (${favoriteCount})</option>
          <option value="taken" ${filters.availability === 'taken' ? 'selected' : ''}>Taken</option>
          <option value="all" ${filters.availability === 'all' ? 'selected' : ''}>All teams</option>
        </select>
      </div>
      <div class="team-grid">
        ${teams.map(team => `
          <article class="team-card ${team.taken ? 'taken' : 'available'} ${team.favorite ? 'favorite' : ''} ${draft.canPick ? 'can-pick' : ''}">
            <button class="favorite-btn ${team.favorite ? 'active' : ''}" data-favorite="${escapeHtml(team.name)}" title="${team.favorite ? 'Remove favourite' : 'Favourite team'}" aria-label="${team.favorite ? 'Remove favourite' : 'Favourite team'}">★</button>
            <div class="team-top">
              <span class="flag">${team.flag}</span>
              <span class="group-pill">Group ${team.group}</span>
            </div>
            <strong>${escapeHtml(team.name)}</strong>
            <span>${team.taken ? `Picked by ${escapeHtml(team.pickedBy || 'someone')}` : team.favorite ? 'In your favourites' : 'Available'}</span>
            <button class="btn pick-btn" data-team="${escapeHtml(team.name)}" ${team.taken || !draft.canPick ? 'disabled' : ''}>${draft.canPick && !team.taken ? 'Draft team' : team.taken ? 'Taken' : 'Draft'}</button>
          </article>
        `).join('') || '<p class="panel-copy">No teams match that filter.</p>'}
      </div>
    </section>
  `;
}

function bindDashboardEvents() {
  document.querySelectorAll('[data-action]').forEach(button => {
    button.addEventListener('click', async () => {
      const action = button.dataset.action;
      try {
        if (action === 'join') {
          const nextState = await api('/api/join', { method: 'POST' });
          state = nextState;
          notify('Seat claimed. You’re on the board.');
        }
        if (action === 'start') {
          const nextState = await api('/api/start', { method: 'POST' });
          applyState(nextState);
          notify('Draft started. Pick one is on the clock.');
          return;
        }
        if (action === 'toggle-sound') {
          soundEnabled = !soundEnabled;
          localStorage.setItem(SOUND_KEY, soundEnabled ? 'on' : 'off');
          notify(soundEnabled ? 'Sound alerts are on.' : 'Sound alerts are off.');
        }
        if (action === 'test-sound') {
          playTurnSound();
          notify('Sound tested.');
        }
        if (action === 'logout') {
          await api('/api/logout', { method: 'POST' }).catch(() => null);
          setToken('');
          state = null;
          renderAuth();
          return;
        }
        if (action === 'save-order') {
          const selects = [...document.querySelectorAll('[data-order-slot]')];
          const players = selects.map(select => select.value);
          if (new Set(players).size !== players.length) {
            notify('Each pick slot needs a different person.');
            return;
          }
          const nextState = await api('/api/order', {
            method: 'POST',
            body: JSON.stringify({ players })
          });
          state = nextState;
          notify('Pick order saved.');
        }
        if (action === 'sync-results') {
          button.disabled = true;
          notify('Syncing World Cup results...');
          const nextState = await api('/api/results/sync', { method: 'POST' });
          state = nextState;
          notify(nextState.sync ? `Results synced: ${nextState.sync.saved} final fixtures checked.` : 'Results synced.');
        }
        if (action === 'reset') {
          const ok = window.confirm('Reset the entire draft, all picks and all results? Only do this if you want a fresh draft.');
          if (!ok) return;
          const nextState = await api('/api/reset?confirm=yes', { method: 'POST' });
          state = nextState;
          filters.availability = 'available';
          notify('Draft reset. Fresh room started.');
        }
        renderDashboard();
      } catch (err) {
        notify(err.message);
      }
    });
  });

  document.querySelectorAll('[data-favorite]').forEach(button => {
    button.addEventListener('click', async () => {
      const team = button.dataset.favorite;
      try {
        const nextState = await api('/api/favorites', {
          method: 'POST',
          body: JSON.stringify({ team })
        });
        state = nextState;
        const favorite = state.draft.teams.find(item => item.name === team)?.favorite;
        notify(favorite ? `${team} favourited.` : `${team} removed from favourites.`);
        renderDashboard();
      } catch (err) {
        notify(err.message);
      }
    });
  });

  document.querySelectorAll('[data-team]').forEach(button => {
    button.addEventListener('click', async () => {
      const team = button.dataset.team;
      const ok = window.confirm(`Draft ${team}? This will lock the pick in for everyone.`);
      if (!ok) return;
      try {
        const nextState = await api('/api/pick', {
          method: 'POST',
          body: JSON.stringify({ team })
        });
        applyState(nextState);
        notify(`${team} drafted.`);
        filters.availability = 'available';
      } catch (err) {
        notify(err.message);
      }
    });
  });


  const resultForm = document.querySelector('#resultForm');
  if (resultForm) {
    resultForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const homeTeam = document.querySelector('#homeTeam').value;
      const awayTeam = document.querySelector('#awayTeam').value;
      const homeScore = document.querySelector('#homeScore').value;
      const awayScore = document.querySelector('#awayScore').value;
      const stage = document.querySelector('#stage').value;
      const playedAtInput = document.querySelector('#playedAt').value;
      if (homeTeam === awayTeam) {
        notify('Pick two different teams.');
        return;
      }
      try {
        const nextState = await api('/api/result', {
          method: 'POST',
          body: JSON.stringify({ homeTeam, awayTeam, homeScore, awayScore, stage, playedAt: playedAtInput || undefined })
        });
        state = nextState;
        notify('Result saved and scoreboard updated.');
        renderDashboard();
      } catch (err) {
        notify(err.message);
      }
    });
  }

  document.querySelectorAll('[data-delete-result]').forEach(button => {
    button.addEventListener('click', async () => {
      const resultId = button.dataset.deleteResult;
      const ok = window.confirm('Delete this result from the scoreboard?');
      if (!ok) return;
      try {
        const nextState = await api('/api/result/delete', {
          method: 'POST',
          body: JSON.stringify({ resultId })
        });
        state = nextState;
        notify('Result deleted.');
        renderDashboard();
      } catch (err) {
        notify(err.message);
      }
    });
  });

  const search = document.querySelector('#teamSearch');
  const group = document.querySelector('#groupFilter');
  const availability = document.querySelector('#availabilityFilter');
  if (search) {
    search.addEventListener('input', () => {
      filters.search = search.value;
      renderDashboard();
      search.focus();
      search.setSelectionRange(search.value.length, search.value.length);
    });
  }
  if (group) group.addEventListener('change', () => { filters.group = group.value; renderDashboard(); });
  if (availability) availability.addEventListener('change', () => { filters.availability = availability.value; renderDashboard(); });
}

(async function init() {
  if (!token) return renderAuth();
  try {
    await refreshState(false);
    startPolling();
  } catch (err) {
    notify(err.message);
    renderAuth();
  }
})();
