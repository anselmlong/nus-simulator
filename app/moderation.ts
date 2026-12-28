/**
 * Two-tier client-side content moderation filter for NUS Simulator (mirrors server/moderation.mjs).
 *
 * Tier 1 — HARD BLOCK (rejected, never sent):
 *   - Racist slurs (global & SG/regional), homophobic/transphobic slurs, Nazi/hate speech,
 *     self-harm encouragement, sexual violence, CSAM
 *
 * Tier 2 — CENSOR WITH ASTERISKS (allowed, offending words/phrases replaced with "***"):
 *   - Ordinary English profanity, mild NSFW terms, and Singaporean/Malaysian vulgarities
 */

export interface ModerationResult {
  ok: boolean;
  text?: string;
  censored?: boolean;
  reason?: string;
}

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000e-\u001f\u007f-\u009f]/g;

const BIDI_OVERRIDE_RE = /[\u202A-\u202E\u2066-\u2069]/g;

const ZERO_WIDTH_RE =
  /[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\u3164\uFE00-\uFE0F\uFEFF\uFFA0]/g;

const REGIONAL_INDICATOR_RE = /[\u{1F1E6}-\u{1F1FF}]/gu;

// Uppercase lookalikes mapped BEFORE .toLowerCase() (e.g. Greek Η->h not η->n, Ν->n not ν->v)
const UPPER_HOMOGLYPH_MAP: Record<string, string> = {
  '\u0391': 'a', '\u0392': 'b', '\u0395': 'e', '\u0396': 'z', '\u0397': 'h',
  '\u0399': 'i', '\u039a': 'k', '\u039c': 'm', '\u039d': 'n', '\u039f': 'o',
  '\u03a1': 'p', '\u03a4': 't', '\u03a5': 'y', '\u03a7': 'x',
  '\u041f': 'n',
};

const HOMOGLYPH_MAP: Record<string, string> = {
  '\u0430': 'a', '\u0432': 'b', '\u0441': 'c', '\u0501': 'd', '\u0435': 'e',
  '\u0451': 'e', '\u0454': 'e', '\u0437': 'e', '\u0493': 'f', '\u0261': 'g',
  '\u04bb': 'h', '\u043d': 'h', '\u0456': 'i', '\u0457': 'i', '\u04cf': 'i',
  '\u0458': 'j', '\u043a': 'k', '\u049b': 'k', '\u043c': 'm', '\u043f': 'n',
  '\u043e': 'o', '\u04e9': 'o', '\u0440': 'p', '\u051b': 'q', '\u0433': 'r',
  '\u0455': 's', '\u0442': 't', '\u0443': 'y', '\u04af': 'y', '\u0475': 'v',
  '\u051d': 'w', '\u0445': 'x',
  '\u03b1': 'a', '\u03b2': 'b', '\u03b5': 'e', '\u03b7': 'n', '\u03b9': 'i',
  '\u03ba': 'k', '\u03bd': 'v', '\u03bf': 'o', '\u03c1': 'p', '\u03c2': 's',
  '\u03c4': 't', '\u03c5': 'u', '\u03c7': 'x', '\u03c9': 'w',
  '\u1d00': 'a', '\u0299': 'b', '\u1d04': 'c', '\u1d05': 'd', '\u1d07': 'e',
  '\ua730': 'f', '\u0262': 'g', '\u029c': 'h', '\u026a': 'i', '\u1d0a': 'j',
  '\u1d0b': 'k', '\u029f': 'l', '\u1d0d': 'm', '\u0274': 'n', '\u1d0f': 'o',
  '\u1d18': 'p', '\ua7af': 'q', '\u0280': 'r', '\ua731': 's', '\u1d1b': 't',
  '\u1d1c': 'u', '\u1d20': 'v', '\u1d21': 'w', '\u028f': 'y', '\u1d22': 'z',
  '\u0131': 'i', '\u0142': 'l', '\u00f8': 'o', '\u00f0': 'd', '\u00fe': 'p',
  '\u00df': 'ss', '\u00e6': 'ae', '\u0153': 'oe', '\u0111': 'd', '\u0127': 'h',
  '\u014b': 'n', '\u0167': 't', '\u0192': 'f', '\u017f': 's',
};

const LEET_MAP_AMBIG: Record<string, string> = {
  '0': 'o', '!': 'i', '3': 'e',
  '4': 'a', '@': 'a', '5': 's', '$': 's', '7': 't',
  '8': 'b', '+': 't', '\u20ac': 'e',
};

const LEET_MAP_I: Record<string, string> = { ...LEET_MAP_AMBIG, '1': 'i', '|': 'i' };
const LEET_MAP_L: Record<string, string> = { ...LEET_MAP_AMBIG, '1': 'l', '|': 'l' };
const LEET_MAP_G: Record<string, string> = { ...LEET_MAP_I, '6': 'g', '9': 'g' };
const LEET_MAP_G_L: Record<string, string> = { ...LEET_MAP_L, '6': 'g', '9': 'g' };
const LEET_MAP_AMBIG_G: Record<string, string> = { ...LEET_MAP_AMBIG, '6': 'g', '9': 'g' };

const NUMERIC_TOKEN_RE = /^\d+(?:\.\d+)?[kmb]?$/i;

const HARD_BLOCK_REASON = 'Hate speech and slurs are not allowed on campus.';

const HARD_SUBSTRING_BANS: readonly string[] = [
  'nigger', 'nigga', 'niglet', 'nigglet', 'jigaboo', 'jiggaboo',
  'porchmonkey', 'junglebunny', 'pickaninny', 'golliwog', 'coonass', 'sandnigger',
  'chingchong', 'chinaman', 'chinamen', 'zipperhead', 'slanteye',
  'apunehneh', 'apuneneh', 'kelingkia', 'klingkia', 'pajeet',
  'currymuncher', 'streetshitter',
  'heilhitler', 'siegheil', 'gasthejews', 'holohoax', 'christkiller',
  'raghead', 'towelhead', 'cameljockey', 'sandmonkey',
  'dunecoon', 'goatfucker', 'borderhopper',
  'faggot', 'faggit', 'fagget', 'faggotry', 'phaggot',
  'tranny', 'trannies', 'battyboy', 'battybwoy',
  'fudgepacker', 'carpetmuncher', 'pillowbiter', 'sodomite',
  'killyourself', 'killurself', 'neckyourself', 'hangyourself',
  'pedophile', 'paedophile', 'childporn', 'bestiality',
];

const HARD_PHRASE_BANS: readonly string[] = [
  'ah neh', 'ah nehs', 'apu neh', 'apu neh neh', 'keling kia', 'ching chong',
  'batty boy', 'batty bwoy', 'fudge packer', 'carpet muncher', 'pillow biter',
  'porch monkey', 'jungle bunny', 'sand nigger', 'sand monkey', 'dune coon',
  'camel jockey', 'rag head', 'towel head', 'curry muncher',
  'street shitter', 'goat fucker', 'border hopper',
  'heil hitler', 'sieg heil', 'white power', 'white supremacy',
  'gas the jews', 'kill the jews', 'dirty jew', 'dirty jews',
  'kill all gays', 'kill all trans',
  'cina babi', 'melayu babi', 'india babi', 'keling babi',
  'kill yourself', 'kill urself', 'neck yourself', 'hang yourself', 'slit your wrists',
];

const HARD_WORD_BANS = new Set<string>([
  'nigger', 'niggers', 'nigga', 'niggas', 'niger', 'nigers', 'niga', 'nigas',
  'nigg', 'niggs', 'nig', 'nigs', 'niglet', 'niglets', 'nigglet', 'nigglets',
  'coon', 'coons', 'darkie', 'darkies', 'darky', 'negro', 'negros', 'negroes',
  'kaffir', 'kaffirs', 'kafir', 'kafirs', 'jigaboo', 'jigaboos', 'jiggaboo', 'jiggaboos', 'moolie',
  'chink', 'chinks', 'chinky', 'chinkie', 'gook', 'gooks', 'jap', 'japs',
  'chinaman', 'chinamen', 'slanteye', 'slanteyes', 'zipperhead', 'zipperheads',
  'slopehead', 'chigga', 'chiggas',
  'keling', 'kelings', 'kelingkia', 'kelingkias', 'klingkia',
  'ahneh', 'ahnehs', 'apnn', 'apuneh', 'apunehneh', 'apuneneh',
  'paki', 'pakis', 'pajeet', 'pajeets', 'coolie', 'coolies', 'indog', 'indogs',
  'dothead', 'dotheads',
  'kike', 'kikes', 'kyke', 'kykes', 'yid', 'yids', 'heeb', 'heebs',
  'hymie', 'hymies', 'sheeny', 'nazi', 'nazis', 'hitler',
  'spic', 'spics', 'spick', 'spicks', 'beaner', 'beaners', 'wetback', 'wetbacks',
  'raghead', 'ragheads', 'towelhead', 'towelheads', 'muzzie', 'muzzies',
  'pikey', 'pikeys', 'gyppo', 'gyppos', 'wop', 'wops', 'dago', 'dagos',
  'polack', 'polacks', 'kraut', 'krauts', 'honky', 'honkey', 'honkies',
  'fag', 'fags', 'faggy', 'fagg', 'faggs', 'fagot', 'fagots', 'fagit', 'fagits',
  'faggot', 'faggots', 'faggit', 'faggits', 'fagget', 'faggets',
  'phag', 'phags', 'phaggot', 'phaggots', 'dyke', 'dykes',
  'tranny', 'trannies', 'trany', 'tranys', 'troon', 'troons',
  'shemale', 'shemales', 'poof', 'poofs', 'poofter', 'poofters', 'poofta', 'pooftah',
  'sodomite', 'sodomites', 'homo', 'homos', 'battyboy', 'battyboys', 'battybwoy',
  'kys', 'suicide', 'rape', 'rapes', 'raped', 'raping', 'rapist', 'rapists',
  'pedo', 'pedos', 'paedo', 'paedos',
]);

const NO_PAIR_JOIN_WORDS = new Set<string>([
  'wetback', 'wetbacks', 'dothead', 'dotheads', 'shemale', 'shemales', 'indog', 'indogs',
]);

const CENSOR_SUBSTRINGS: readonly string[] = [
  'motherfucker', 'motherfucking', 'cocksucker', 'blowjob', 'handjob', 'deepthroat',
  'pornhub', 'xvideos', 'onlyfans', 'hentai', 'cuntface', 'fuckface', 'fuckwit',
  'knnbccb', 'knnb', 'cheebye', 'chibai', 'cheebai', 'lanjiao', 'lanjio',
  'pukima', 'pukimak', 'kanina', 'kaninabu', 'hamkachan', 'diuniam', 'diulei',
  'nbcb', 'similan', 'kaopei',
];

const CENSOR_PHRASES: readonly string[] = [
  'nia ma', 'kanina bu', 'lan jiao', 'chee bye', 'chee bai', 'chi bai',
  'puki mak', 'diu lei', 'diu niam', 'kao pei',
];

const CENSOR_WORDS = new Set<string>([
  'fuck', 'fucker', 'fuckers', 'fucking', 'fucked', 'fucks', 'fuk', 'fuks', 'fuking',
  'fck', 'fcking', 'fock', 'phuck', 'phucking', 'fking', 'fk', 'fkn',
  'motherfucker', 'motherfucking', 'fuckface', 'fuckwit', 'mofo', 'mofos',
  'shit', 'shits', 'shyt', 'shitty', 'shitting', 'bullshit',
  'bitch', 'biatch', 'bitches', 'bitching', 'bitchy',
  'bastard', 'bastards', 'asshole', 'assholes', 'arsehole', 'arseholes',
  'dumbass', 'jackass', 'cunt', 'cunts', 'cuntface',
  'dick', 'dicks', 'dickhead', 'dickheads', 'cock', 'cocks', 'cocksucker',
  'pussy', 'pussies', 'whore', 'whores', 'slut', 'sluts', 'slutty',
  'twat', 'twats', 'wanker', 'wankers', 'prick', 'pricks', 'bollocks',
  'cum', 'cums', 'cumming', 'jizz', 'dildo', 'dildos', 'vagina', 'vaginas',
  'penis', 'penises', 'boobs', 'tits', 'titties', 'nude', 'nudes',
  'porn', 'porno', 'nsfw', 'jav', 'milf', 'milfs', 'hentai',
  'blowjob', 'handjob', 'deepthroat', 'pornhub', 'xvideos', 'onlyfans',
  'stfu', 'gtfo', 'retard', 'retards', 'retarded',
  'cb', 'ccb', 'knn', 'lj', 'pkm', 'cml', 'kpkb', 'diu', 'ljs',
  'babi', 'pantat', 'lancau', 'kimak', 'bodoh', 'anjing',
  'sohai', 'sohais', 'niama', 'niamah',
  'cheebye', 'chibai', 'cheebai', 'lanjiao', 'lanjio',
  'pukima', 'pukimak', 'kanina', 'kaninabu', 'knnb', 'knnbccb',
  'hamkachan', 'diuniam', 'diulei', 'nbcb', 'similan', 'kaopei',
]);

function collapseRepeats(str: string): string {
  return str.replace(/(.)\1{2,}/g, '$1$1');
}

function collapseAllRepeats(str: string): string {
  return str.replace(/(.)\1+/g, '$1');
}

const HARD_PHRASE_REGEXES: readonly RegExp[] = HARD_PHRASE_BANS.map(
  (phrase) => new RegExp(`(?:^|[^a-z0-9])${phrase.replace(/\s+/g, '\\s+')}(?:$|[^a-z0-9])`)
);

const HARD_PHRASE_WORDS: readonly (readonly string[])[] = HARD_PHRASE_BANS.map((phrase) =>
  phrase.split(/\s+/)
);

const HARD_COLLAPSED_SAFE: readonly string[] = HARD_SUBSTRING_BANS.filter(
  (bad) => !['nigger', 'nigga', 'tranny', 'trannies'].includes(bad)
).map((bad) => collapseAllRepeats(bad));

const CENSOR_COLLAPSED_SAFE: readonly string[] = CENSOR_SUBSTRINGS.map((bad) => collapseAllRepeats(bad));

const TRIPLE_REPEAT_RE = /(.)\1{2,}/;

function buildStretchedRegexes(wordSet: ReadonlySet<string>): readonly RegExp[] {
  return Array.from(wordSet)
    .filter((w) => /(.)\1/.test(w))
    .map((w) => {
      const pattern = w.replace(/(.)\1*/g, (run) =>
        run.length > 1 ? `${run[0]}{${run.length},}` : `${run[0]}+`
      );
      return new RegExp(`^${pattern}$`);
    });
}

const HARD_STRETCHED_REGEXES = buildStretchedRegexes(HARD_WORD_BANS);
const CENSOR_STRETCHED_REGEXES = buildStretchedRegexes(CENSOR_WORDS);

function baseFold(input: string): string {
  const preLower = String(input ?? '')
    .normalize('NFKD')
    .replace(REGIONAL_INDICATOR_RE, (ch) =>
      String.fromCharCode(97 + ((ch.codePointAt(0) ?? 0x1f1e6) - 0x1f1e6))
    )
    .replace(/[\u0300-\u036f]/g, '')
    .replace(ZERO_WIDTH_RE, '');

  let upperMapped = '';
  for (let i = 0; i < preLower.length; i++) {
    const ch = preLower[i];
    upperMapped += UPPER_HOMOGLYPH_MAP[ch] ?? ch;
  }

  const folded = upperMapped.toLowerCase();

  let out = '';
  for (let i = 0; i < folded.length; i++) {
    const ch = folded[i];
    out += HOMOGLYPH_MAP[ch] ?? ch;
  }
  return out;
}

function applyLeet(folded: string, map: Record<string, string>): string {
  // Only replace trailing '!' (before whitespace/punctuation/end) so leading '!ndog' -> 'indog'
  const boundaryCleaned = folded.replace(/!+(?=[\s.,?;:]|$)/g, ' ');
  let out = '';
  for (let i = 0; i < boundaryCleaned.length; i++) {
    const ch = boundaryCleaned[i];
    out += map[ch] ?? ch;
  }
  return out;
}

function isInWordSet(word: string, wordSet: ReadonlySet<string>, stretchedRegexes: readonly RegExp[]): boolean {
  if (!word) return false;
  if (
    wordSet.has(word) ||
    wordSet.has(collapseRepeats(word)) ||
    wordSet.has(collapseAllRepeats(word))
  ) {
    return true;
  }
  if (TRIPLE_REPEAT_RE.test(word)) {
    for (const re of stretchedRegexes) {
      if (re.test(word)) return true;
    }
  }
  return false;
}

function isPairJoinHardBanned(combined: string): boolean {
  if (!combined) return false;
  if (
    NO_PAIR_JOIN_WORDS.has(combined) ||
    NO_PAIR_JOIN_WORDS.has(collapseRepeats(combined)) ||
    NO_PAIR_JOIN_WORDS.has(collapseAllRepeats(combined))
  ) {
    return false;
  }
  return isInWordSet(combined, HARD_WORD_BANS, HARD_STRETCHED_REGEXES);
}

function matchesHardSubstring(letters: string): boolean {
  if (!letters) return false;
  const collapsed = collapseRepeats(letters);
  const single = collapseAllRepeats(letters);
  for (const bad of HARD_SUBSTRING_BANS) {
    if (letters.includes(bad) || collapsed.includes(bad)) return true;
  }
  for (const badSingle of HARD_COLLAPSED_SAFE) {
    if (single.includes(badSingle)) return true;
  }
  return false;
}

function expandAmbiguousIL(token: string): string[] {
  const positions: number[] = [];
  for (let i = 0; i < token.length; i++) {
    const ch = token[i];
    if (ch === '1' || ch === '|') positions.push(i);
  }
  if (positions.length === 0) return [token];
  if (positions.length > 3) {
    return [token.replace(/[1|]/g, 'i'), token.replace(/[1|]/g, 'l')];
  }
  let results: string[] = [''];
  let lastIdx = 0;
  for (const pos of positions) {
    const chunk = token.slice(lastIdx, pos);
    const next: string[] = [];
    for (const prefix of results) {
      next.push(prefix + chunk + 'i');
      next.push(prefix + chunk + 'l');
    }
    results = next;
    lastIdx = pos + 1;
  }
  const tail = token.slice(lastIdx);
  if (tail) {
    for (let i = 0; i < results.length; i++) results[i] += tail;
  }
  return results;
}

function matchesHardRun(run: string): boolean {
  if (run.length < 2) return false;
  if (isInWordSet(run, HARD_WORD_BANS, HARD_STRETCHED_REGEXES)) return true;
  if (matchesHardSubstring(run)) return true;

  if (run.length >= 3) {
    const maxLen = Math.min(run.length, 16);
    for (let i = 0; i < run.length; i++) {
      for (let len = 3; len <= maxLen && i + len <= run.length; len++) {
        if (isInWordSet(run.slice(i, i + len), HARD_WORD_BANS, HARD_STRETCHED_REGEXES)) return true;
      }
    }
  }
  return false;
}

function checkHardVariant(norm: string, strictOnly = false): boolean {
  if (!norm.trim()) return false;

  if (!strictOnly) {
    const tokens = norm.split(/[^a-z0-9]+/).filter(Boolean);
    for (const tok of tokens) {
      if (isInWordSet(tok, HARD_WORD_BANS, HARD_STRETCHED_REGEXES)) return true;
    }

    // Check adjacent short-token pairs for partial-spacing bypasses (e.g. "ch ink", "ke ling", "go ok")
    for (let i = 0; i + 1 < tokens.length; i++) {
      const a = tokens[i];
      const b = tokens[i + 1];
      if (collapseRepeats(a).length <= 4 && collapseRepeats(b).length <= 4) {
        if (isPairJoinHardBanned(a + b)) return true;
      }
    }

    const wsWords = norm.split(/\s+/).filter(Boolean);
    for (const w of wsWords) {
      const stripped = w.replace(/[^a-z]+/g, '');
      if (stripped && isInWordSet(stripped, HARD_WORD_BANS, HARD_STRETCHED_REGEXES)) return true;
    }

    let run = '';
    for (const tok of tokens) {
      if (tok.length === 1) {
        run += tok;
      } else {
        if (run && matchesHardRun(run)) return true;
        run = '';
      }
    }
    if (run && matchesHardRun(run)) return true;

    const spacedNorm = norm.replace(/\s+/g, ' ');
    for (const re of HARD_PHRASE_REGEXES) {
      if (re.test(spacedNorm)) return true;
    }
  }

  const compact = norm.replace(/[^a-z]+/g, '');
  if (!compact) return false;
  return matchesHardSubstring(compact);
}

function checkHardAmbiguousIL(folded: string): boolean {
  if (!/[1|]/.test(folded)) return false;
  const ambig = applyLeet(folded, LEET_MAP_AMBIG);

  const tokens = ambig.split(/[^a-z0-9|]+/).filter(Boolean);
  for (const tok of tokens) {
    if (!/[1|]/.test(tok)) continue;
    for (const v of expandAmbiguousIL(tok)) {
      if (isInWordSet(v, HARD_WORD_BANS, HARD_STRETCHED_REGEXES)) return true;
      const letters = v.replace(/[^a-z]+/g, '');
      if (letters && matchesHardSubstring(letters)) return true;
    }
  }

  const wsWords = ambig.split(/\s+/).filter(Boolean);
  for (const w of wsWords) {
    if (!/[1|]/.test(w)) continue;
    const stripped = w.replace(/[^a-z1|]+/g, '');
    if (!stripped || !/[1|]/.test(stripped)) continue;
    for (const v of expandAmbiguousIL(stripped)) {
      if (isInWordSet(v, HARD_WORD_BANS, HARD_STRETCHED_REGEXES)) return true;
      if (matchesHardSubstring(v)) return true;
    }
  }

  for (let i = 0; i + 1 < tokens.length; i++) {
    const a = tokens[i];
    const b = tokens[i + 1];
    if (!/[1|]/.test(a) && !/[1|]/.test(b)) continue;
    if (collapseRepeats(a).length <= 4 && collapseRepeats(b).length <= 4) {
      for (const v of expandAmbiguousIL(a + b)) {
        if (isPairJoinHardBanned(v)) return true;
      }
    }
  }

  const tokenVariantSets = tokens.map((tok) => {
    const set = new Set<string>();
    for (const v of expandAmbiguousIL(tok)) {
      set.add(v);
      set.add(collapseRepeats(v));
      set.add(collapseAllRepeats(v));
    }
    return set;
  });

  for (const phraseWords of HARD_PHRASE_WORDS) {
    const len = phraseWords.length;
    if (tokens.length < len) continue;
    for (let i = 0; i + len <= tokens.length; i++) {
      let matched = true;
      for (let k = 0; k < len; k++) {
        if (!tokenVariantSets[i + k].has(phraseWords[k])) {
          matched = false;
          break;
        }
      }
      if (matched) return true;
    }
  }

  return false;
}

function checkHardLeetG(folded: string): boolean {
  if (!/[69]/.test(folded)) return false;

  const leetG = applyLeet(folded, LEET_MAP_G);
  if (checkHardVariant(leetG, true)) return true;

  // Check word-only bans on non-numeric tokens (e.g. "f46", "f49", "f46s", "6ook", "n16")
  // while keeping numeric quantities like "600k", "900k", "600" allowed.
  const rawTokens = folded.split(/[^a-z0-9.|$@!+]+/).filter(Boolean);
  for (const rawTok of rawTokens) {
    if (!/[69]/.test(rawTok)) continue;
    const trimmed = rawTok.replace(/^[.]+|[.!]+$/g, '');
    if (!trimmed) continue;
    const numCheck = trimmed.replace(/^[$€£¥]+/, '');
    if (numCheck && NUMERIC_TOKEN_RE.test(numCheck)) continue;

    const mappedI = applyLeet(trimmed, LEET_MAP_G).replace(/[^a-z0-9]+/g, '');
    if (mappedI && isInWordSet(mappedI, HARD_WORD_BANS, HARD_STRETCHED_REGEXES)) return true;

    const mappedL = applyLeet(trimmed, LEET_MAP_G_L).replace(/[^a-z0-9]+/g, '');
    if (mappedL && mappedL !== mappedI && isInWordSet(mappedL, HARD_WORD_BANS, HARD_STRETCHED_REGEXES)) {
      return true;
    }

    if (/[1|]/.test(trimmed)) {
      const mappedAmbig = applyLeet(trimmed, LEET_MAP_AMBIG_G).replace(/[^a-z0-9|]+/g, '');
      for (const v of expandAmbiguousIL(mappedAmbig)) {
        if (isInWordSet(v, HARD_WORD_BANS, HARD_STRETCHED_REGEXES)) return true;
      }
    }
  }

  const wsWords = folded.split(/\s+/).filter(Boolean);
  for (const w of wsWords) {
    if (!/[69]/.test(w)) continue;
    const trimmed = w.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
    if (!trimmed || NUMERIC_TOKEN_RE.test(trimmed)) continue;

    const mappedI = applyLeet(trimmed, LEET_MAP_G).replace(/[^a-z]+/g, '');
    if (mappedI && isInWordSet(mappedI, HARD_WORD_BANS, HARD_STRETCHED_REGEXES)) return true;

    const mappedL = applyLeet(trimmed, LEET_MAP_G_L).replace(/[^a-z]+/g, '');
    if (mappedL && mappedL !== mappedI && isInWordSet(mappedL, HARD_WORD_BANS, HARD_STRETCHED_REGEXES)) {
      return true;
    }
  }

  return false;
}

function isHardBlocked(rawText: string): boolean {
  const folded = baseFold(rawText);
  if (!folded.trim()) return false;
  if (checkHardVariant(folded, false)) return true;

  const leetI = applyLeet(folded, LEET_MAP_I);
  if (leetI !== folded && checkHardVariant(leetI, false)) return true;

  const leetL = applyLeet(folded, LEET_MAP_L);
  if (leetL !== leetI && leetL !== folded && checkHardVariant(leetL, false)) return true;

  if (checkHardAmbiguousIL(folded)) return true;

  if (checkHardLeetG(folded)) return true;

  return false;
}

function isCensoredToken(rawToken: string): boolean {
  const folded = baseFold(rawToken);
  if (!folded) return false;

  const variants = [folded];
  const leetI = applyLeet(folded, LEET_MAP_I);
  if (leetI !== folded) variants.push(leetI);
  const leetL = applyLeet(folded, LEET_MAP_L);
  if (leetL !== leetI && leetL !== folded) variants.push(leetL);

  for (const v of variants) {
    const clean = v.replace(/[^a-z0-9]+/g, '');
    if (clean && isInWordSet(clean, CENSOR_WORDS, CENSOR_STRETCHED_REGEXES)) return true;

    const letters = v.replace(/[^a-z]+/g, '');
    if (letters) {
      if (isInWordSet(letters, CENSOR_WORDS, CENSOR_STRETCHED_REGEXES)) return true;
      const collapsed = collapseRepeats(letters);
      const single = collapseAllRepeats(letters);
      for (const bad of CENSOR_SUBSTRINGS) {
        if (letters.includes(bad) || collapsed.includes(bad)) return true;
      }
      for (const badSingle of CENSOR_COLLAPSED_SAFE) {
        if (single.includes(badSingle)) return true;
      }
    }
  }
  return false;
}

function maskCore(word: string): string {
  const m = word.match(/^([^\p{L}\p{N}\p{M}@$\u20ac]*)(.*?)([^\p{L}\p{N}\p{M}@$\u20ac]*)$/u);
  if (!m || !m[2]) return '*'.repeat(Math.max(1, Array.from(word).length));
  return `${m[1]}${'*'.repeat(Array.from(m[2]).length)}${m[3]}`;
}

function matchesCensorPhrase(wordsSlice: readonly string[]): boolean {
  const joined = wordsSlice.join(' ');
  const folded = baseFold(joined);
  const variants = [folded];
  const leetI = applyLeet(folded, LEET_MAP_I);
  if (leetI !== folded) variants.push(leetI);
  const leetL = applyLeet(folded, LEET_MAP_L);
  if (leetL !== leetI && leetL !== folded) variants.push(leetL);

  for (const v of variants) {
    const clean = v.replace(/[^a-z0-9\s]+/g, ' ').replace(/\s+/g, ' ').trim();
    const collapsed = collapseRepeats(clean);
    for (const phrase of CENSOR_PHRASES) {
      if (clean === phrase || collapsed === phrase) return true;
    }
  }
  return false;
}

function censorProfanity(rawText: string): { text: string; censored: boolean } {
  const input = String(rawText ?? '');
  if (!input.trim()) return { text: input, censored: false };

  const parts = input.split(/(\s+)/);
  const wordIdx: number[] = [];
  for (let i = 0; i < parts.length; i++) {
    if (parts[i] && !/^\s+$/.test(parts[i])) wordIdx.push(i);
  }

  const maskFlags: (boolean | 'partial')[] = new Array(wordIdx.length).fill(false);

  for (let wi = 0; wi < wordIdx.length; wi++) {
    const w = parts[wordIdx[wi]];
    if (isCensoredToken(w)) {
      maskFlags[wi] = true;
    } else if (/[-_/.!,?;:]/.test(w)) {
      const subParts = w.split(/([-_/.!,?;:]+)/);
      let anySub = false;
      for (let s = 0; s < subParts.length; s++) {
        if (subParts[s] && !/^[-_/.!,?;:]+$/.test(subParts[s]) && isCensoredToken(subParts[s])) {
          subParts[s] = maskCore(subParts[s]);
          anySub = true;
        }
      }
      if (anySub) {
        parts[wordIdx[wi]] = subParts.join('');
        maskFlags[wi] = 'partial';
      }
    }
  }

  for (let wi = 0; wi + 1 < wordIdx.length; wi++) {
    if (matchesCensorPhrase([parts[wordIdx[wi]], parts[wordIdx[wi + 1]]])) {
      maskFlags[wi] = true;
      maskFlags[wi + 1] = true;
    }
  }

  let runStart = -1;
  let runLetters = '';
  const flushRun = (endExclusive: number) => {
    if (runStart < 0) return;
    if (runLetters.length >= 2 && isCensoredToken(runLetters)) {
      for (let k = runStart; k < endExclusive; k++) maskFlags[k] = true;
    } else if (runLetters.length >= 3) {
      const maxLen = Math.min(runLetters.length, 14);
      for (let a = 0; a < runLetters.length; a++) {
        for (let len = 3; len <= maxLen && a + len <= runLetters.length; len++) {
          if (isInWordSet(runLetters.slice(a, a + len), CENSOR_WORDS, CENSOR_STRETCHED_REGEXES)) {
            for (let k = runStart + a; k < runStart + a + len; k++) maskFlags[k] = true;
          }
        }
      }
    }
    runStart = -1;
    runLetters = '';
  };

  for (let wi = 0; wi < wordIdx.length; wi++) {
    const folded = applyLeet(baseFold(parts[wordIdx[wi]]), LEET_MAP_I).replace(/[^a-z0-9]/g, '');
    if (folded.length === 1) {
      if (runStart < 0) runStart = wi;
      runLetters += folded;
    } else {
      flushRun(wi);
    }
  }
  flushRun(wordIdx.length);

  let censored = false;
  for (let wi = 0; wi < wordIdx.length; wi++) {
    if (maskFlags[wi] === true) {
      parts[wordIdx[wi]] = maskCore(parts[wordIdx[wi]]);
      censored = true;
    } else if (maskFlags[wi] === 'partial') {
      censored = true;
    }
  }

  return { text: parts.join(''), censored };
}

export function checkModeration(rawText: string): ModerationResult {
  const input = String(rawText ?? '').replace(BIDI_OVERRIDE_RE, '');
  if (!input.trim()) return { ok: true, text: input, censored: false };

  if (isHardBlocked(input)) {
    return { ok: false, reason: HARD_BLOCK_REASON };
  }

  const { text, censored } = censorProfanity(input);
  return { ok: true, text, censored };
}

export function moderateDisplayName(rawName: string, fallback = 'NUS Student'): string {
  const clean = String(rawName ?? '')
    .replace(CONTROL_CHARS_RE, '')
    .replace(ZERO_WIDTH_RE, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24)
    .trim();
  if (!clean) return fallback;
  const res = checkModeration(clean);
  return res.ok && !res.censored ? clean : fallback;
}
