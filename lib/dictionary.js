// The Danish dictionary: 900k+ word forms expanded from Stavekontrolden's
// hunspell files (see scripts/build-dictionary.js and data/ORDBOG-LICENS.txt).
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const data = file => path.join(__dirname, '..', 'data', file);

const words = zlib.gunzipSync(fs.readFileSync(data('words.txt.gz'))).toString('utf8').split('\n');
const lookup = new Set(words);
const prompts = JSON.parse(fs.readFileSync(data('prompts.json'), 'utf8'));   // [[letters, how many words contain it], ...]

const DANISH = /^[a-zæøå]+$/;

// Players type with capitals, stray spaces and the odd hyphen. None of that
// should be the difference between a life kept and a life lost.
function normalise(raw) {
  return String(raw || '').toLowerCase().replace(/[\s\-'’.]/g, '');
}
function has(word) { return lookup.has(word); }
function isDanish(word) { return DANISH.test(word); }

// Pressure runs 0 (start of a round, long fuse) to 1 (fuse as short as it gets).
// The target slides geometrically from "thousands of words fit" down to "a couple
// of hundred do", and prompts are drawn from a band around it.
const EASIEST = 20000, HARDEST = 150;

function pickPrompt(pressure, avoid = []) {
  const target = EASIEST * Math.pow(HARDEST / EASIEST, Math.min(1, Math.max(0, pressure)));
  const skip = new Set(avoid);
  let pool = prompts.filter(([letters, count]) =>
    count >= target * 0.6 && count <= target * 3 && !skip.has(letters));
  if (!pool.length) pool = prompts.filter(([letters]) => !skip.has(letters));
  if (!pool.length) pool = prompts;
  return pool[Math.floor(Math.random() * pool.length)][0];
}

// Walk the list from a random spot so the same prompt does not always suggest
// the same word. Stops early — every prompt we ship has hundreds of matches.
function matches(fits, wanted) {
  const found = [];
  const start = Math.floor(Math.random() * words.length);
  for (let step = 0; step < words.length && found.length < wanted; step++) {
    const word = words[(start + step) % words.length];
    if (fits(word)) found.push(word);
  }
  return found;
}

// The skull bomb demands one more letter anywhere in the word. Pick it from
// words that actually contain the prompt, so the turn is always winnable.
function pickExtraLetter(letters) {
  const sample = matches(word => word.includes(letters), 70);
  if (!sample.length) return null;
  const counts = new Map();
  for (const word of sample)
    for (const letter of new Set(word))
      if (!letters.includes(letter)) counts.set(letter, (counts.get(letter) || 0) + 1);
  const usable = [...counts].filter(([, count]) => count >= Math.max(3, sample.length * 0.12));
  if (!usable.length) return null;
  usable.sort((a, b) => a[1] - b[1]);                       // rarest that is still fair
  const pick = usable[Math.floor(Math.random() * Math.min(4, usable.length))];
  return pick[0];
}

// Used to show "you could have said …" when the bomb goes off.
function suggest(prompt, used) {
  const fits = word =>
    word.includes(prompt.letters) &&
    (!prompt.extra || word.includes(prompt.extra)) &&
    !(used && used.has(word));
  // Everyday words first — the dictionary is thick with long compounds, and
  // "you could have said blomst" lands better than a nine-syllable place name.
  const pool = matches(word => word.length <= 9 && fits(word), 60);
  if (!pool.length) pool.push(...matches(fits, 40));
  if (!pool.length) return null;
  pool.sort((a, b) => a.length - b.length);                 // the shortest answer is the one that stings
  return pool[Math.floor(Math.random() * Math.min(3, pool.length))];
}

// Admin helper: the longest word in the whole dictionary that would be accepted
// right now. A full sweep of 640k words, but only ever run for an unlocked admin.
function longest(prompt, used) {
  let best = '';
  for (const word of words) {
    if (word.length <= best.length) continue;
    if (!word.includes(prompt.letters)) continue;
    if (prompt.extra && !word.includes(prompt.extra)) continue;
    if (used && used.has(word)) continue;
    best = word;
  }
  return best || null;
}

module.exports = { has, isDanish, normalise, pickPrompt, pickExtraLetter, suggest, longest, size: words.length };
