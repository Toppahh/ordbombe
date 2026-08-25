const path = require('path');
const fs = require('fs');
const http = require('http');
const websocket = require('./lib/websocket');
const dictionary = require('./lib/dictionary');

// ---------- how the bomb behaves ----------
// One fuse length for the whole room. Every word that gets through shortens it,
// every life lost gives it a little back. Below RED_AT the bomb turns red; below
// SKULL_AT it becomes the skull bomb, which demands one extra letter.
const FUSE_START = 12000, FUSE_MIN = 3500, FUSE_MAX = 15000;
const FUSE_FASTER = 350, FUSE_SLOWER = 2000;
const RED_AT = 9000, SKULL_AT = 6000;
const COUNTDOWN_MS = 5000, BLAST_MS = 2600;
const MIN_WORD = 2, MAX_WORD = 40;
const ADMIN_CODE = process.env.ADMIN_CODE || 'admin1234';
const COLORS = ['#ff6b4a', '#4ad6c0', '#ffc857', '#a78bfa', '#ff8fc7', '#7ee081', '#5eb0ff', '#f4845f'];

const rooms = new Map();

function makeCode() {
  let code;
  do code = Math.random().toString(36).slice(2, 6).toUpperCase(); while (rooms.has(code));
  return code;
}

const stageFor = fuse => fuse <= SKULL_AT ? 'skull' : fuse <= RED_AT ? 'red' : 'normal';
const seated = room => room.order.map(id => room.players.get(id)).filter(Boolean);
const standing = room => seated(room).filter(player => player.alive && !player.waiting);

function state(room) {
  return {
    code: room.code,
    host: room.host,
    phase: room.phase,
    now: Date.now(),                                 // lets the client correct for clock skew
    livesSetting: room.livesSetting,
    startAt: room.startAt,
    turnId: room.turnId,
    prompt: room.prompt,
    stage: room.stage,
    deadline: room.deadline,
    fuse: room.fuse,
    blast: room.blast,
    winner: room.winner,
    wordsPlayed: room.used.size,
    order: room.order.filter(id => room.players.has(id)),
    players: [...room.players.values()].map(({ id, name, color, lives, alive, waiting, words, best, typing }) =>
      ({ id, name, color, lives, alive, waiting, words, best, typing }))
  };
}

function broadcast(room) { for (const socket of room.sockets.values()) socket.send('state', state(room)); }
function announce(room, type, data) { for (const socket of room.sockets.values()) socket.send(type, data); }

// ---------- the round ----------
function beginCountdown(room) {
  room.phase = 'countdown';
  room.startAt = Date.now() + COUNTDOWN_MS;
  room.winner = null;
  room.blast = null;
  clearTimeout(room.timer);
  room.timer = setTimeout(() => beginRound(room), COUNTDOWN_MS);
  broadcast(room);
}

function beginRound(room) {
  if (room.phase !== 'countdown') return;
  room.phase = 'playing';
  room.startAt = null;
  room.fuse = FUSE_START;
  room.used = new Set();
  room.recent = [];
  room.blast = null;
  room.winner = null;
  for (const player of room.players.values()) {
    player.lives = room.livesSetting;
    player.alive = true;
    player.waiting = false;                      // anyone who joined mid-round is in from here
    player.words = 0;
    player.best = '';
    player.typing = '';
  }
  room.order = shuffle([...room.players.keys()]);
  room.turnId = null;
  nextTurn(room);
}

function nextTurn(room) {
  clearTimeout(room.timer);
  const alive = standing(room);
  if (alive.length <= 1) return finish(room);

  const ids = room.order.filter(id => room.players.has(id));
  const from = ids.indexOf(room.turnId);
  let next = null;
  for (let step = 1; step <= ids.length; step++) {
    const candidate = room.players.get(ids[(from + step + ids.length) % ids.length]);
    if (candidate && candidate.alive && !candidate.waiting) { next = candidate; break; }
  }
  if (!next) return finish(room);

  room.stage = stageFor(room.fuse);
  const pressure = (FUSE_START - room.fuse) / (FUSE_START - FUSE_MIN);
  const letters = dictionary.pickPrompt(pressure, room.recent);
  const extra = room.stage === 'skull' ? dictionary.pickExtraLetter(letters) : null;
  room.recent = [...room.recent, letters].slice(-12);
  room.prompt = { letters, extra };
  room.turnId = next.id;
  room.deadline = Date.now() + room.fuse;
  room.blast = null;
  for (const player of room.players.values()) player.typing = '';
  room.timer = setTimeout(() => explode(room), room.fuse);
  broadcast(room);
  tipOffAdmins(room);
}

// Unlocked admins get the longest word that would be accepted for this prompt.
// Sent to those sockets alone, never in the shared state.
function tipOffAdmins(room) {
  for (const [id, socket] of room.sockets) {
    const player = room.players.get(id);
    if (player && player.admin) socket.send('cheat', { longest: dictionary.longest(room.prompt, room.used) });
  }
}

function explode(room) {
  if (room.phase !== 'playing') return;
  const player = room.players.get(room.turnId);
  if (!player) return nextTurn(room);

  player.lives -= 1;
  if (player.lives <= 0) { player.lives = 0; player.alive = false; }
  room.fuse = Math.min(FUSE_MAX, room.fuse + FUSE_SLOWER);   // a death slows the bomb back down
  room.stage = 'boom';
  room.deadline = null;
  room.blast = { playerId: player.id, out: !player.alive, suggestion: dictionary.suggest(room.prompt, room.used) };
  announce(room, 'boom', room.blast);
  broadcast(room);
  clearTimeout(room.timer);
  room.timer = setTimeout(() => nextTurn(room), BLAST_MS);
}

function finish(room) {
  clearTimeout(room.timer);
  room.phase = 'finished';
  room.deadline = null;
  room.stage = 'done';
  room.prompt = null;
  const left = standing(room);
  room.winner = left.length === 1 ? left[0].id : null;
  broadcast(room);
}

// ---------- a word arrives ----------
const REASONS = {
  short: 'For kort',
  letters: 'Kun danske bogstaver',
  missing: 'Ordet skal indeholde',
  extra: 'Mangler bogstavet',
  used: 'Ordet er brugt',
  unknown: 'Findes ikke i ordbogen'
};

function judge(room, raw) {
  const word = dictionary.normalise(raw);
  if (word.length < MIN_WORD) return { ok: false, word, reason: 'short' };
  if (word.length > MAX_WORD || !dictionary.isDanish(word)) return { ok: false, word, reason: 'letters' };
  if (!word.includes(room.prompt.letters)) return { ok: false, word, reason: 'missing' };
  if (room.prompt.extra && !word.includes(room.prompt.extra)) return { ok: false, word, reason: 'extra' };
  if (room.used.has(word)) return { ok: false, word, reason: 'used' };
  if (!dictionary.has(word)) return { ok: false, word, reason: 'unknown' };
  return { ok: true, word };
}

function submit(room, player, raw) {
  if (room.phase !== 'playing' || room.turnId !== player.id || room.stage === 'boom') return;
  const verdict = judge(room, raw);
  if (!verdict.ok) {
    announce(room, 'rejected', {
      playerId: player.id, word: verdict.word,
      reason: REASONS[verdict.reason],
      detail: verdict.reason === 'missing' ? room.prompt.letters : verdict.reason === 'extra' ? room.prompt.extra : null
    });
    return;
  }
  room.used.add(verdict.word);
  player.words += 1;
  if (verdict.word.length > player.best.length) player.best = verdict.word;
  player.typing = '';
  room.fuse = Math.max(FUSE_MIN, room.fuse - FUSE_FASTER);   // every answer tightens the fuse
  announce(room, 'accepted', { playerId: player.id, word: verdict.word, prompt: room.prompt });
  nextTurn(room);
}

// ---------- plumbing ----------
function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function join(room, rawName, socket) {
  const name = String(rawName || '').trim().slice(0, 14) || 'Spiller';
  const taken = new Set([...room.players.values()].map(player => player.color));
  const color = COLORS.find(option => !taken.has(option)) || COLORS[room.players.size % COLORS.length];
  room.players.set(socket.id, {
    id: socket.id, name, color, lives: room.livesSetting, alive: true,
    waiting: room.phase === 'playing' || room.phase === 'countdown',   // sits out until the next round
    words: 0, best: '', typing: ''
  });
  room.sockets.set(socket.id, socket);
  if (!room.order.includes(socket.id)) room.order.push(socket.id);   // seat them before anyone is told
  socket.data = { room: room.code };
  broadcast(room);
}

function leave(socket) {
  const room = roomFor(socket);
  if (!room) return;
  const wasTheirTurn = room.turnId === socket.id;
  room.players.delete(socket.id);
  room.sockets.delete(socket.id);
  if (!room.players.size) { clearTimeout(room.timer); rooms.delete(room.code); return; }
  if (room.host === socket.id) room.host = room.players.keys().next().value;
  if (room.phase === 'playing') {
    if (standing(room).length <= 1) return finish(room);
    if (wasTheirTurn) return nextTurn(room);
  }
  broadcast(room);
}

const roomFor = socket => rooms.get(socket.data && socket.data.room);

function handle(socket, message) {
  const { type, data = {}, requestId } = message;
  const reply = payload => socket.send('reply', { requestId, ...payload });

  if (type === 'create') {
    const code = makeCode();
    const room = {
      code, host: socket.id, phase: 'lobby', livesSetting: 3, startAt: null,
      turnId: null, prompt: null, stage: 'normal', deadline: null, fuse: FUSE_START,
      blast: null, winner: null, used: new Set(), recent: [], order: [],
      players: new Map(), sockets: new Map(), timer: null
    };
    rooms.set(code, room);
    join(room, data.name, socket);
    return reply({ ok: true, code, playerId: socket.id, state: state(room) });
  }

  if (type === 'join') {
    const room = rooms.get(String(data.code || '').trim().toUpperCase());
    if (!room) return reply({ ok: false, error: 'Den kode findes ikke.' });
    if (room.players.size >= 12) return reply({ ok: false, error: 'Rummet er fuldt (12 spillere).' });
    join(room, data.name, socket);
    return reply({ ok: true, code: room.code, playerId: socket.id, state: state(room) });
  }

  const room = roomFor(socket);
  const player = room && room.players.get(socket.id);
  if (!room || !player) return;

  if (type === 'lives' && room.host === socket.id && (room.phase === 'lobby' || room.phase === 'finished')) {
    const lives = Math.min(5, Math.max(1, Math.round(Number(data.lives) || 3)));
    room.livesSetting = lives;
    for (const each of room.players.values()) each.lives = lives;
    return broadcast(room);
  }

  if (type === 'start' && room.host === socket.id && room.players.size >= 2 &&
      (room.phase === 'lobby' || room.phase === 'finished')) return beginCountdown(room);

  if (type === 'typing' && room.turnId === socket.id && room.phase === 'playing') {
    player.typing = dictionary.normalise(data.text).slice(0, MAX_WORD);
    return announce(room, 'typing', { playerId: socket.id, text: player.typing });
  }

  if (type === 'admin') {
    if (String(data.code || '') !== ADMIN_CODE) return reply({ ok: false, error: 'Forkert kode.' });
    player.admin = true;
    reply({ ok: true });
    if (room.phase === 'playing' && room.prompt) socket.send('cheat', { longest: dictionary.longest(room.prompt, room.used) });
    return;
  }

  if (type === 'submit') return submit(room, player, data.word);

  if (type === 'play-again' && room.host === socket.id) {
    clearTimeout(room.timer);
    room.phase = 'lobby';
    room.prompt = null; room.stage = 'normal'; room.deadline = null; room.blast = null;
    room.winner = null; room.turnId = null; room.fuse = FUSE_START; room.used = new Set();
    for (const each of room.players.values()) {
      each.lives = room.livesSetting; each.alive = true; each.waiting = false;
      each.words = 0; each.best = ''; each.typing = '';
    }
    return broadcast(room);
  }
}

// ---------- static files ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const server = http.createServer((request, response) => {
  const pathname = request.url.split('?')[0];                 // invite links arrive as /?rum=KODE
  const wanted = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = path.join(__dirname, 'public', path.normalize(wanted));
  if (!file.startsWith(path.join(__dirname, 'public'))) { response.writeHead(403); return response.end(); }
  fs.readFile(file, (error, content) => {
    if (error) { response.writeHead(404); return response.end('Ikke fundet'); }
    response.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    response.end(content);
  });
});

websocket.serve(server, { onMessage: handle, onClose: leave });

const port = process.env.PORT || 3000;
server.listen(port, () => console.log(`Ordbombe kører på port ${port} — ${dictionary.size.toLocaleString('da-DK')} danske ord indlæst`));
