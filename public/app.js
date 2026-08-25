const $ = selector => document.querySelector(selector);
const socket = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);

let myId = null, room = null, skew = 0, requests = 0;
const callbacks = new Map();
const seats = new Map();

/* ---------- forbindelsen ---------- */
socket.onmessage = ({ data }) => {
  const message = JSON.parse(data);
  const handlers = {
    state: apply,
    reply: payload => { const done = callbacks.get(payload.requestId); if (done) { callbacks.delete(payload.requestId); done(payload); } },
    typing: showTyping,
    accepted: onAccepted,
    rejected: onRejected,
    boom: onBoom,
    cheat: onCheat
  };
  if (handlers[message.type]) handlers[message.type](message.data);
};
function emit(type, data, done) {
  if (socket.readyState !== WebSocket.OPEN) return setReady(false);
  const requestId = ++requests;
  if (done) callbacks.set(requestId, done);
  socket.send(JSON.stringify({ type, data, requestId }));
}
function setReady(ready) {
  $('#create').disabled = !ready;
  $('#join').disabled = !ready;
  if (!ready) $('#error').textContent = 'Forbinder til spillet…';
  else if ($('#error').textContent === 'Forbinder til spillet…') $('#error').textContent = '';
}
socket.onopen = () => setReady(true);
socket.onclose = () => { setReady(false); $('#error').textContent = 'Forbindelsen røg. Genindlæs siden.'; $('#status').textContent = 'Forbindelsen røg — genindlæs siden'; };
setReady(socket.readyState === WebSocket.OPEN);

/* ---------- ind i et rum ---------- */
const params = new URLSearchParams(location.search);
if (params.get('rum') || params.get('room')) $('#code').value = (params.get('rum') || params.get('room')).toUpperCase();
$('#name').value = localStorage.getItem('ordbombe-navn') || '';
$('#name').focus();

const playerName = () => $('#name').value.trim() || 'Spiller';
$('#create').onclick = () => { localStorage.setItem('ordbombe-navn', playerName()); emit('create', { name: playerName() }, enter); };
$('#join').onclick = () => { localStorage.setItem('ordbombe-navn', playerName()); emit('join', { name: playerName(), code: $('#code').value }, enter); };
$('#code').addEventListener('input', event => event.target.value = event.target.value.toUpperCase());
$('#code').addEventListener('keydown', event => { if (event.key === 'Enter') $('#join').click(); });
$('#name').addEventListener('keydown', event => { if (event.key === 'Enter') ($('#code').value ? $('#join') : $('#create')).click(); });

function enter(reply) {
  if (!reply.ok) return $('#error').textContent = reply.error;
  myId = reply.playerId;
  $('#landing').hidden = true;
  $('#game').hidden = false;
  $('#room-code').textContent = reply.code;
  history.replaceState(null, '', '?rum=' + reply.code);
  apply(reply.state);
}

/* ---------- knapper ---------- */
$('#start').onclick = () => emit('start');
$('#copy').onclick = async () => {
  try { await navigator.clipboard.writeText(location.origin + '/?rum=' + room.code); } catch { return; }
  $('#copy').textContent = 'Linket er kopieret!';
  setTimeout(() => $('#copy').textContent = 'Kopiér invitationslink', 1600);
};
for (const pill of document.querySelectorAll('.pills button'))
  pill.onclick = () => emit('lives', { lives: +pill.dataset.lives });

/* ---------- admin ---------- */
// Unlocked with a code; from then on the server whispers the longest word that
// would be accepted for each new prompt. Click it to drop it in the field.
let cheatWord = null;
$('#admin-unlock').onclick = () => {
  const code = window.prompt('Adminkode');
  if (!code) return;
  emit('admin', { code }, reply => {
    if (!reply.ok) return window.alert(reply.error);
    $('#admin').hidden = false;
    $('#admin-unlock').hidden = true;
  });
};
$('#cheat').onclick = () => {
  if (!cheatWord || $('#word').disabled) return;
  $('#word').value = cheatWord;
  $('#word').focus();
  emit('typing', { text: cheatWord });
  lastSent = cheatWord;
};
function onCheat({ longest }) {
  cheatWord = longest;
  $('#cheat').textContent = longest || 'intet ord passer';
  $('#cheat').disabled = !longest;
}

$('#answer').onsubmit = event => {
  event.preventDefault();
  const word = $('#word').value.trim();
  if (word) emit('submit', { word });
};
let lastSent = '';
$('#word').addEventListener('input', () => {
  const text = $('#word').value.trim();
  if (text === lastSent) return;
  lastSent = text;
  emit('typing', { text });
});

/* ---------- tegn brættet ---------- */
function apply(next) {
  const wasPhase = room && room.phase;
  const wasTurn = room && room.turnId;
  skew = next.now - Date.now();
  room = next;
  if (wasPhase !== next.phase || wasTurn !== next.turnId) { $('#hint').classList.remove('on'); lastTick = 0; }
  if (next.phase !== 'playing') { cheatWord = null; $('#cheat').textContent = 'venter på bogstaver…'; $('#cheat').disabled = true; }
  if (wasPhase !== 'playing' && next.phase === 'playing') { $('#log').replaceChildren(); $('#bomb').classList.remove('gone'); }
  render();
}

function render() {
  const me = room.players.find(player => player.id === myId);
  const isHost = room.host === myId;
  const current = room.players.find(player => player.id === room.turnId);
  const myTurn = room.phase === 'playing' && room.turnId === myId && room.stage !== 'boom';

  renderSeats();
  renderScores();
  drawLive(current, current ? current.typing : '');

  $('#status').textContent = statusLine(current);
  $('#used-count').textContent = room.wordsPlayed;
  $('#prompt').textContent = room.prompt ? room.prompt.letters.toUpperCase() : (room.phase === 'countdown' ? countdownNumber() : '💣');
  $('#extra').hidden = !(room.prompt && room.prompt.extra);
  if (room.prompt && room.prompt.extra) $('#extra').textContent = '☠ skal også have ' + room.prompt.extra.toUpperCase();
  $('#bomb').classList.toggle('red', room.stage === 'red');
  $('#bomb').classList.toggle('skull', room.stage === 'skull');
  $('#pointer').classList.toggle('aiming', room.phase === 'playing' && room.stage !== 'boom');

  const input = $('#word');
  input.disabled = !myTurn;
  $('#send').disabled = !myTurn;
  input.placeholder = myTurn ? 'skriv et ord med ' + room.prompt.letters.toUpperCase()
    : room.phase === 'playing' ? (current ? current.name + ' er i gang…' : 'venter…')
    : room.phase === 'countdown' ? 'gør dig klar…' : 'venter på runden…';
  if (myTurn && document.activeElement !== input) { input.focus(); }
  if (!myTurn) { input.value = ''; lastSent = ''; }

  const canStart = isHost && room.players.length >= 2 && (room.phase === 'lobby' || room.phase === 'finished');
  $('#start').hidden = !canStart;
  $('#start').firstChild.textContent = room.phase === 'finished' ? 'Spil igen ' : 'Start runden ';
  $('#lives-row').hidden = !(isHost && (room.phase === 'lobby' || room.phase === 'finished'));
  for (const pill of document.querySelectorAll('.pills button')) pill.classList.toggle('on', +pill.dataset.lives === room.livesSetting);
  $('#host-note').textContent = hostNote(isHost, me);
}

function statusLine(current) {
  if (room.phase === 'lobby') return room.players.length < 2 ? 'Venter på flere spillere' : 'Klar når I er';
  if (room.phase === 'countdown') return 'Bomben tændes…';
  if (room.phase === 'finished') {
    const winner = room.players.find(player => player.id === room.winner);
    if (!winner) return 'Runden er slut';
    return winner.id === myId ? 'Du vandt! 🏆' : winner.name + ' vandt runden 🏆';
  }
  if (room.stage === 'boom') return 'BOOM!';
  if (!current) return 'Runden kører';
  return current.id === myId ? 'Din tur — skriv!' : current.name + ' har bomben';
}

function hostNote(isHost, me) {
  if (room.phase === 'lobby')
    return isHost ? (room.players.length < 2 ? 'Del linket — I skal være mindst to.' : 'Alle klar? Så tænder vi lunten.')
                  : 'Værten starter runden.';
  if (room.phase === 'finished') return isHost ? 'Kør en runde til når I er klar.' : 'Venter på værten.';
  if (me && me.waiting) return 'Du er med fra næste runde.';
  if (me && !me.alive) return 'Du er ude — se resten brænde.';
  return 'Lunte: ' + (room.fuse / 1000).toFixed(1) + ' sek. Den bliver kortere for hvert ord.';
}

/* ---------- kredsen ---------- */
function renderSeats() {
  const wanted = room.order.length ? room.order : room.players.map(player => player.id);
  const byId = new Map(room.players.map(player => [player.id, player]));

  for (const [id, node] of seats) if (!byId.has(id)) { node.remove(); seats.delete(id); }
  for (const id of wanted) {
    if (seats.has(id)) continue;
    const node = $('#seat-template').content.firstElementChild.cloneNode(true);
    seats.set(id, node);
    $('#seats').append(node);
  }

  // Pull the circle in far enough that the hearts and the name under the lowest
  // avatar still land inside the board instead of being clipped by its edge.
  const ring = $('#ring').getBoundingClientRect();
  const radiusX = Math.min(ring.width * 0.385, ring.width / 2 - 50);
  const radiusY = Math.min(ring.height * 0.355, ring.height / 2 - 52);
  wanted.forEach((id, index) => {
    const player = byId.get(id), node = seats.get(id);
    if (!player || !node) return;
    const angle = -Math.PI / 2 + (index / wanted.length) * Math.PI * 2;
    node.style.translate = `${(Math.cos(angle) * radiusX).toFixed(1)}px ${(Math.sin(angle) * radiusY).toFixed(1)}px`;
    node.style.setProperty('--tint', player.color);
    node.classList.toggle('turn', player.id === room.turnId && room.phase === 'playing');
    node.classList.toggle('out', !player.alive && !player.waiting);
    node.classList.toggle('waiting', !!player.waiting);
    node.classList.toggle('you', player.id === myId);
    node.classList.toggle('below', Math.sin(angle) > 0.15);   // pops open away from the middle
    node.querySelector('.initials').textContent = initials(player.name);
    node.querySelector('.seat-name').textContent = player.name + (player.id === myId ? ' (dig)' : '');
    node.querySelector('.hearts').innerHTML = hearts(player);
    if (player.id === room.turnId) {
      // The seats sit on an ellipse, so the way to a seat is not the angle used to
      // place it — point along the real bearing or the arrow lands beside people.
      const bearing = Math.atan2(Math.sin(angle) * radiusY, Math.cos(angle) * radiusX) * 180 / Math.PI;
      $('#pointer').style.setProperty('--reach', Math.round(Math.min(radiusX, radiusY) * 0.66) + 'px');
      $('#pointer').style.rotate = nearestTurn($('#pointer').style.rotate, bearing + 90) + 'deg';
    }
  });
}

// Keep the arrow spinning the short way round instead of unwinding 350 degrees.
function nearestTurn(previous, target) {
  const from = parseFloat(previous) || 0;
  return from + ((((target - from) % 360) + 540) % 360) - 180;
}

const initials = name => name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() || '?';
function hearts(player) {
  if (player.waiting) return '<span style="color:#9aa1b3">venter</span>';
  const total = Math.max(player.lives, room.livesSetting);
  return Array.from({ length: total }, (unused, index) =>
    `<span class="${index < player.lives ? '' : 'lost'}">♥</span>`).join('');
}

function renderScores() {
  const template = $('#score-template').content.firstElementChild;
  const sorted = [...room.players].sort((a, b) => (b.alive - a.alive) || (b.words - a.words));
  $('#scores').replaceChildren(...sorted.map(player => {
    const row = template.cloneNode(true);
    row.classList.toggle('out', !player.alive || player.waiting);
    row.querySelector('.dot').style.background = player.color;
    row.querySelector('.score-name').textContent = player.name + (player.id === myId ? ' (dig)' : '');
    row.querySelector('.score-words').textContent = player.words;
    if (room.phase === 'playing' || room.phase === 'countdown') {
      const lives = document.createElement('span');
      lives.className = 'lives';
      lives.innerHTML = hearts(player);
      row.querySelector('.score-name').after(lives);
    }
    return row;
  }));
}

/* ---------- lunten brænder ---------- */
const CIRCLE = 2 * Math.PI * 54;
// A round line cap still paints a dot when the dash is fully offset, so an unlit
// fuse gets hidden outright rather than left showing a stray bead of light.
function unlit() {
  $('#burn').style.strokeDashoffset = CIRCLE;
  $('#burn').style.opacity = 0;
  $('#tick').textContent = '';
}
function frame() {
  requestAnimationFrame(frame);
  if (!room) return;
  if (room.phase === 'countdown') {
    $('#prompt').textContent = countdownNumber();
    return unlit();
  }
  if (room.phase !== 'playing' || !room.deadline) {
    if (room.stage !== 'boom') unlit();
    $('#bomb').classList.remove('hot');
    return;
  }
  const left = Math.max(0, room.deadline - (Date.now() + skew));
  const share = Math.min(1, left / room.fuse);
  $('#burn').style.opacity = 1;
  $('#burn').style.strokeDashoffset = CIRCLE * (1 - share);
  $('#tick').textContent = (left / 1000).toFixed(1);
  $('#bomb').classList.toggle('hot', left < 4000);
  $('#tick').classList.toggle('urgent', left < 4000);
  if (left < 5000) tickSound(Math.ceil(left / 1000));
}
const countdownNumber = () => String(Math.max(1, Math.ceil((room.startAt - (Date.now() + skew)) / 1000)));
requestAnimationFrame(frame);

/* ---------- begivenheder ---------- */
function showTyping({ playerId, text }) {
  const player = room && room.players.find(each => each.id === playerId);
  if (player) player.typing = text;
  if (playerId === room.turnId) drawLive(player, text);
}

// Shows the word taking shape under the bomb, with the required letters lit up,
// so everyone can watch the person on the spot get there — or not.
function drawLive(player, text) {
  const live = $('#live');
  const playing = room.phase === 'playing' && room.stage !== 'boom';
  if (!playing || !player) { live.classList.remove('on'); return live.replaceChildren(); }

  live.style.setProperty('--seat', player.color);
  live.classList.add('on');
  if (!text) {
    live.innerHTML = '<span class="quiet">' + (player.id === myId ? 'din tur — skriv løs' : safe(player.name) + ' skriver…') + '</span>';
    return;
  }
  const at = room.prompt ? text.indexOf(room.prompt.letters) : -1;
  live.innerHTML = at === -1 ? safe(text)
    : safe(text.slice(0, at)) + '<mark>' + safe(text.slice(at, at + room.prompt.letters.length)) + '</mark>' + safe(text.slice(at + room.prompt.letters.length));
  live.insertAdjacentHTML('beforeend', '<i class="caret"></i>');
}
const safe = text => text.replace(/[&<>]/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[character]);

function onAccepted({ playerId, word, prompt }) {
  popAt(playerId, word, 'good');
  addToLog(playerId, word, prompt.letters);
  if (playerId === myId) { $('#word').value = ''; lastSent = ''; }
  blip(660, 0.07); setTimeout(() => blip(990, 0.09), 70);
}

function onRejected({ playerId, word, reason, detail }) {
  popAt(playerId, detail ? reason + ' ' + detail.toUpperCase() : reason, 'bad');
  if (playerId === myId) {
    const input = $('#word');
    input.classList.remove('wrong');
    void input.offsetWidth;
    input.classList.add('wrong');
    input.select();
  }
  blip(150, 0.16, 'square');
}

function onBoom({ playerId, suggestion }) {
  $('#flash').classList.remove('blow'); void $('#flash').offsetWidth; $('#flash').classList.add('blow');
  $('#ring').classList.remove('rattled'); void $('#ring').offsetWidth; $('#ring').classList.add('rattled');
  $('#bomb').classList.add('gone');
  setTimeout(() => $('#bomb').classList.remove('gone'), 900);
  const node = seats.get(playerId);
  if (node) { node.classList.remove('hit'); void node.offsetWidth; node.classList.add('hit'); }
  if (suggestion) {
    $('#hint').innerHTML = 'Du kunne have skrevet <b>' + suggestion + '</b>';
    $('#hint').classList.add('on');
  }
  boomSound();
  if (navigator.vibrate && playerId === myId) navigator.vibrate(180);
}

function popAt(playerId, text, kind) {
  const node = seats.get(playerId);
  if (!node) return;
  const bubble = document.createElement('div');
  bubble.className = 'pop ' + kind;
  bubble.textContent = text;
  node.append(bubble);
  setTimeout(() => bubble.remove(), 1200);
}

function addToLog(playerId, word, letters) {
  const player = room.players.find(each => each.id === playerId);
  const row = document.createElement('div');
  const at = word.indexOf(letters);
  row.innerHTML = '<b>' + word.slice(0, at) + '<mark>' + word.slice(at, at + letters.length) + '</mark>' + word.slice(at + letters.length) + '</b>';
  const who = document.createElement('span');
  who.className = 'who';
  who.textContent = player ? player.name : '';
  row.append(who);
  $('#log').prepend(row);
  while ($('#log').children.length > 40) $('#log').lastElementChild.remove();
}

/* ---------- lyd ---------- */
let context = null, muted = localStorage.getItem('ordbombe-lyd') === 'fra', lastTick = 0;
$('#sound').classList.toggle('off', muted);
$('#sound').onclick = () => {
  muted = !muted;
  localStorage.setItem('ordbombe-lyd', muted ? 'fra' : 'til');
  $('#sound').classList.toggle('off', muted);
  $('#sound').textContent = muted ? '🔇' : '🔊';
};
function audio() {
  if (muted) return null;
  if (!context) context = new (window.AudioContext || window.webkitAudioContext)();
  if (context.state === 'suspended') context.resume();
  return context;
}
function blip(frequency, length, shape = 'sine', volume = 0.1) {
  const sound = audio();
  if (!sound) return;
  const oscillator = sound.createOscillator(), gain = sound.createGain();
  oscillator.type = shape;
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(volume, sound.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, sound.currentTime + length);
  oscillator.connect(gain).connect(sound.destination);
  oscillator.start();
  oscillator.stop(sound.currentTime + length);
}
function tickSound(second) {
  if (second === lastTick) return;
  lastTick = second;
  blip(1500 - second * 90, 0.04, 'square', 0.05);
}
function boomSound() {
  const sound = audio();
  if (!sound) return;
  const seconds = 0.7, buffer = sound.createBuffer(1, sound.sampleRate * seconds, sound.sampleRate);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < channel.length; i++) channel[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / channel.length, 2.4);
  const noise = sound.createBufferSource(), filter = sound.createBiquadFilter(), gain = sound.createGain();
  noise.buffer = buffer;
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1800, sound.currentTime);
  filter.frequency.exponentialRampToValueAtTime(120, sound.currentTime + seconds);
  gain.gain.value = 0.35;
  noise.connect(filter).connect(gain).connect(sound.destination);
  noise.start();
}

addEventListener('resize', () => { if (room) renderSeats(); });
