// Turns the Stavekontrolden hunspell dictionary into the two files the game needs:
//   data/words.txt.gz    every accepted Danish word form, one per line, sorted
//   data/prompts.json    letter combinations that appear in enough words to be fair
//
// Run with: npm run build:dict   (needs data/da_DK.aff and data/da_DK.dic)
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const data = file => path.join(__dirname, '..', 'data', file);
const FORBIDDEN = '6', NEEDAFFIX = '8', ONLY_IN_COMPOUND = '36';
const LETTERS = /^[a-zæøå]+$/;
const CAPITALISED = /^[A-ZÆØÅÄÖÉÜ]/;
const MIN_LENGTH = 2, MAX_LENGTH = 26;

function readAffixes(text) {
  const groups = new Map();                       // flag -> { kind, cross, rules }
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const head = lines[i].match(/^(SFX|PFX)\s+(\S+)\s+([YN])\s+(\d+)/);
    if (!head) continue;
    const [, kind, flag, cross, count] = head;
    const rules = [];
    for (let n = 1; n <= +count && i + n < lines.length; n++) {
      const parts = lines[i + n].split(/\s+/);
      if (parts[0] !== kind || parts[1] !== flag) break;
      const [affix, ...extra] = parts[3].split('/');
      const condition = parts[4] || '.';
      rules.push({
        strip: parts[2] === '0' ? '' : parts[2],
        add: affix === '0' ? '' : affix,
        flags: extra.length ? extra[0].split(',') : [],
        test: kind === 'SFX' ? new RegExp(condition + '$') : new RegExp('^' + condition)
      });
    }
    groups.set(flag, { kind, cross: cross === 'Y', rules });
    i += rules.length;
  }
  return groups;
}

// One affix applied to one stem. Returns null when the rule's condition does not hold.
function apply(word, rule, kind) {
  if (!rule.test.test(word)) return null;
  if (kind === 'SFX') {
    if (rule.strip && !word.endsWith(rule.strip)) return null;
    return word.slice(0, word.length - rule.strip.length) + rule.add;
  }
  if (rule.strip && !word.startsWith(rule.strip)) return null;
  return rule.add + word.slice(rule.strip.length);
}

function build() {
  const affixes = readAffixes(fs.readFileSync(data('da_DK.aff'), 'utf8'));
  const entries = fs.readFileSync(data('da_DK.dic'), 'utf8').split('\n').slice(1);
  const words = new Set();

  const keep = word => {
    const lower = word.toLowerCase();
    if (lower.length < MIN_LENGTH || lower.length > MAX_LENGTH || !LETTERS.test(lower)) return;
    words.add(lower);
  };

  for (const line of entries) {
    if (!line || line.startsWith('#') || line.startsWith('\t')) continue;
    const entry = line.split(/[ \t]/)[0];        // trailing fields are morphology notes (st:, al:)
    const slash = entry.indexOf('/');
    const stem = slash === -1 ? entry : entry.slice(0, slash);
    if (!stem) continue;
    const flags = slash === -1 ? [] : entry.slice(slash + 1).split(',');
    if (flags.includes(FORBIDDEN) || flags.includes(ONLY_IN_COMPOUND)) continue;
    // Proper nouns are out. Danish has written common nouns in lower case since 1948,
    // so anything genuinely playable also appears as its own lower-case entry —
    // dropping the capitals loses Rio and Bakr but keeps rio(t) and bakke.
    if (CAPITALISED.test(stem)) continue;
    if (!flags.includes(NEEDAFFIX)) keep(stem);

    const prefixes = [], suffixes = [];
    for (const flag of flags) {
      const group = affixes.get(flag);
      if (group) (group.kind === 'PFX' ? prefixes : suffixes).push(group);
    }

    const prefixed = [];                          // stems that already carry a prefix
    for (const group of prefixes) {
      for (const rule of group.rules) {
        const form = apply(stem, rule, 'PFX');
        if (form === null || rule.flags.includes(ONLY_IN_COMPOUND)) continue;
        keep(form);
        if (group.cross) prefixed.push(form);
      }
    }
    for (const group of suffixes) {
      for (const rule of group.rules) {
        const form = apply(stem, rule, 'SFX');
        if (form === null || rule.flags.includes(ONLY_IN_COMPOUND)) continue;
        keep(form);
        if (!group.cross) continue;
        for (const base of prefixed) {            // prefix + suffix on the same stem
          const both = apply(base, rule, 'SFX');
          if (both !== null) keep(both);
        }
      }
    }
  }

  const sorted = [...words].sort();
  fs.writeFileSync(data('words.txt.gz'), zlib.gzipSync(sorted.join('\n'), { level: 9 }));
  console.log('words:', sorted.length.toLocaleString('da-DK'));
  return sorted;
}

// A prompt is only fun if a good number of words contain it. Counting only the
// short words keeps the score honest: the dictionary is full of long compounds
// nobody would ever type, and they made rare prompts look far easier than they are.
const PROMPT_WORD_MAX = 11;

function buildPrompts(words) {
  const counts = new Map();
  for (const word of words) {
    if (word.length > PROMPT_WORD_MAX) continue;
    const seen = new Set();
    for (let size = 2; size <= 3; size++)
      for (let i = 0; i + size <= word.length; i++) seen.add(word.slice(i, i + size));
    for (const piece of seen) counts.set(piece, (counts.get(piece) || 0) + 1);
  }
  const prompts = [...counts]
    .filter(([piece, count]) => count >= 120 && !/^(.)\1+$/.test(piece))
    .sort((a, b) => b[1] - a[1])
    .map(([piece, count]) => [piece, count]);
  fs.writeFileSync(data('prompts.json'), JSON.stringify(prompts));
  const twos = prompts.filter(([p]) => p.length === 2).length;
  console.log('prompts:', prompts.length, '(' + twos + ' two-letter,', prompts.length - twos, 'three-letter)');
}

buildPrompts(build());
