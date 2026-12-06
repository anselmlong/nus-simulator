/**
 * Content moderation filter for NUS Simulator (chat, proximity bubbles, sticky notes, names).
 * Handles:
 *  - Unicode NFKD & zero-width character stripping
 *  - Leetspeak normalization (0->o, 1/!->i, 3->e, 4/@->a, 5/$->s, 7->t, 8->b)
 *  - Repeated character collapsing (e.g. "fuuuuck" -> "fuck")
 *  - Spaced/punctuated bypass detection (e.g. "f u c k", "c.c.b")
 *  - English profanity, hate speech/slurs, NSFW terms, plus Singaporean/Malaysian local vulgarities
 */

const ZERO_WIDTH_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;

const LEET_MAP = {
  '0': 'o',
  '1': 'i',
  '!': 'i',
  '|': 'i',
  '3': 'e',
  '4': 'a',
  '@': 'a',
  '5': 's',
  '$': 's',
  '7': 't',
  '8': 'b',
  '+': 't',
};

// Unambiguous slurs & extreme terms matched even as substrings in compacted text
const STRICT_SUBSTRING_BANS = [
  'nigger',
  'nigga',
  'faggot',
  'faggit',
  'chink',
  'kike',
  'spic',
  'wetback',
  'tranny',
  'retard',
  'rape',
  'rapist',
  'pedo',
  'paedo',
  'pedophile',
  'kys',
  'kill yourself',
  'kill urself',
  'neck yourself',
  'suicide',
  'motherfucker',
  'mofo',
  'cocksucker',
  'blowjob',
  'handjob',
  'deepthroat',
  'pornhub',
  'xvideos',
  'onlyfans',
  'hentai',
  'jav',
  // Singapore / local unambiguous vulgarities
  'knnbccb',
  'knnb',
  'cheebye',
  'chibai',
  'cheebai',
  'lanjiao',
  'lanjio',
  'pukima',
  'pukimak',
  'kanina',
  'kaninabu',
  'sohai',
  'hamkachan',
  'diuniam',
  'diulei',
  'niama',
  'nbcb',
  'similan',
  'kaopei',
];

// Word-boundary profanity & local acronyms (checked on normalized tokens so words like "class" or "hello" pass)
const WORD_BANS = new Set([
  'fuck',
  'fucker',
  'fucking',
  'fucked',
  'fucks',
  'fuk',
  'fck',
  'fock',
  'phuck',
  'fking',
  'fk',
  'shit',
  'shyt',
  'shitty',
  'bullshit',
  'bitch',
  'biatch',
  'bitches',
  'bitching',
  'bastard',
  'asshole',
  'arsehole',
  'dumbass',
  'jackass',
  'cunt',
  'cunts',
  'dick',
  'dicks',
  'dickhead',
  'cock',
  'cocks',
  'pussy',
  'pussies',
  'whore',
  'slut',
  'sluts',
  'twat',
  'wanker',
  'prick',
  'bollocks',
  'cum',
  'jizz',
  'dildo',
  'vagina',
  'penis',
  'boobs',
  'tits',
  'titties',
  'nude',
  'nudes',
  'porn',
  'porno',
  'nsfw',
  'jav',
  'milf',
  'fag',
  'fags',
  'dyke',
  'coon',
  'nazi',
  'hitler',
  'stfu',
  'gtfo',
  'wtf',
  // SG / MY local vulgar acronyms & terms
  'cb',
  'ccb',
  'knn',
  'lj',
  'pkm',
  'cml',
  'kpkb',
  'diu',
  'ljs',
  'babi',
  'pantat',
  'lancau',
  'kimak',
  'bodoh',
  'anjing',
  'sial',
  'siao',
  'jiak',
]);

// Remove mild words that NUS students casually use ("siao", "sial", "jiak", "wtf") from hard ban
// so normal Singlish banter works while real profanity/slurs/NSFW are strictly blocked
WORD_BANS.delete('siao');
WORD_BANS.delete('sial');
WORD_BANS.delete('jiak');
WORD_BANS.delete('wtf');

function normalizeText(input) {
  let s = String(input ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(ZERO_WIDTH_RE, '')
    .toLowerCase();

  let mapped = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    mapped += LEET_MAP[ch] ?? ch;
  }
  return mapped;
}

function collapseRepeats(str) {
  return str.replace(/(.)\1{2,}/g, '$1$1');
}

function collapseAllRepeats(str) {
  return str.replace(/(.)\1+/g, '$1');
}

/**
 * Checks if a message or name violates the campus moderation policy.
 * Returns { ok: true } or { ok: false, reason: string }.
 */
export function checkModeration(rawText) {
  const norm = normalizeText(rawText);
  if (!norm.trim()) return { ok: true };

  // 1. Token-level checks (punctuation split)
  const tokens = norm.split(/[^a-z0-9]+/).filter(Boolean);
  for (const tok of tokens) {
    if (
      WORD_BANS.has(tok) ||
      WORD_BANS.has(collapseRepeats(tok)) ||
      WORD_BANS.has(collapseAllRepeats(tok))
    ) {
      return { ok: false, reason: 'Inappropriate language is not allowed on campus.' };
    }
  }

  // 2. Spaced-letter bypass detection (e.g. "f u c k", "c c b", "k n n")
  // Join runs of 1-letter tokens (length >= 2)
  let run = '';
  const flushRun = () => {
    if (run.length >= 2) {
      if (WORD_BANS.has(run) || WORD_BANS.has(collapseAllRepeats(run))) {
        return true;
      }
      for (const bad of STRICT_SUBSTRING_BANS) {
        if (bad.length >= 3 && run.includes(bad.replace(/\s+/g, ''))) return true;
      }
    }
    run = '';
    return false;
  };
  for (const tok of tokens) {
    if (tok.length === 1) {
      run += tok;
    } else {
      if (flushRun()) {
        return { ok: false, reason: 'Inappropriate language is not allowed on campus.' };
      }
    }
  }
  if (flushRun()) {
    return { ok: false, reason: 'Inappropriate language is not allowed on campus.' };
  }

  // 3. Compacted string substring check for unambiguous slurs / NSFW / local vulgarities
  const compact = norm.replace(/[^a-z]+/g, '');
  const compactCollapsed = collapseRepeats(compact);
  const compactSingle = collapseAllRepeats(compact);
  const spacedNorm = norm.replace(/\s+/g, ' ');

  for (const bad of STRICT_SUBSTRING_BANS) {
    if (bad.includes(' ')) {
      if (spacedNorm.includes(bad)) {
        return { ok: false, reason: 'Inappropriate language is not allowed on campus.' };
      }
    } else {
      // Short 3-letter terms like "kys" or "jav" must match as whole word or start/end token to avoid false positives like "java" / "skyscape"
      if (bad.length <= 3) {
        if (tokens.includes(bad)) {
          return { ok: false, reason: 'Inappropriate language is not allowed on campus.' };
        }
      } else if (
        compact.includes(bad) ||
        compactCollapsed.includes(bad) ||
        compactSingle.includes(collapseAllRepeats(bad))
      ) {
        return { ok: false, reason: 'Inappropriate language is not allowed on campus.' };
      }
    }
  }

  return { ok: true };
}

/**
 * Sanitizes a display name; if inappropriate, replaces with a friendly default.
 */
export function moderateDisplayName(rawName, fallback = 'NUS Student') {
  const clean = String(rawName ?? '')
    .replace(ZERO_WIDTH_RE, '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, 24);
  if (!clean) return fallback;
  const res = checkModeration(clean);
  return res.ok ? clean : fallback;
}
