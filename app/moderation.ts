/**
 * Content moderation filter for NUS Simulator (chat, proximity bubbles, sticky notes, names).
 * Mirrors the authoritative server filter so the client can reject violations immediately.
 * Handles:
 *  - Unicode NFKD, regional-indicator folding, combining mark & zero-width stripping
 *  - Cyrillic / Greek / Latin-extended homoglyph folding
 *  - Leetspeak normalization (0->o, 1/!/|->i/l, 3->e, 4/@->a, 5/$->s, 7/+->t, 8->b, 6/9->g)
 *  - Repeated character collapsing (e.g. "fuuuuck" -> "fuck", "niiigggeeer" -> "niger")
 *  - Spaced/punctuated bypass detection (e.g. "n i g g e r", "f.a.g.g.o.t", "u r a f a g")
 *  - Racist slurs (global & SG/regional), homophobic/transphobic slurs, hate speech,
 *    severe profanity, NSFW terms, and Singaporean/Malaysian vulgarities
 *  - Carefully avoids false positives on normal student chat & casual Singlish banter
 */

export interface ModerationResult {
  ok: boolean;
  reason?: string;
}

const ZERO_WIDTH_RE =
  /[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\u3164\uFE00-\uFE0F\uFEFF\uFFA0]/g;

const REGIONAL_INDICATOR_RE = /[\u{1F1E6}-\u{1F1FF}]/gu;

const HOMOGLYPH_MAP: Record<string, string> = {
  // Cyrillic lookalikes
  '\u0430': 'a', // а
  '\u0432': 'b', // в
  '\u0441': 'c', // с
  '\u0501': 'd', // ԁ
  '\u0435': 'e', // е
  '\u0451': 'e', // ё
  '\u0454': 'e', // є
  '\u0437': 'e', // з (looks like 3)
  '\u0493': 'f', // ғ
  '\u0261': 'g', // ɡ
  '\u04bb': 'h', // һ
  '\u043d': 'h', // н
  '\u0456': 'i', // і
  '\u0457': 'i', // ї
  '\u04cf': 'i', // ӏ
  '\u0458': 'j', // ј
  '\u043a': 'k', // к
  '\u049b': 'k', // қ
  '\u043c': 'm', // м
  '\u043e': 'o', // о
  '\u04e9': 'o', // ө
  '\u0440': 'p', // р
  '\u051b': 'q', // ԛ
  '\u0433': 'r', // г
  '\u0455': 's', // ѕ
  '\u0442': 't', // т
  '\u0443': 'y', // у
  '\u04af': 'y', // ү
  '\u0475': 'v', // ѵ
  '\u051d': 'w', // ԝ
  '\u0445': 'x', // х
  // Greek lookalikes
  '\u03b1': 'a', // α
  '\u03b2': 'b', // β
  '\u03b5': 'e', // ε
  '\u03b7': 'n', // η
  '\u03b9': 'i', // ι
  '\u03ba': 'k', // κ
  '\u03bd': 'v', // ν
  '\u03bf': 'o', // ο
  '\u03c1': 'p', // ρ
  '\u03c2': 's', // ς
  '\u03c4': 't', // τ
  '\u03c5': 'u', // υ
  '\u03c7': 'x', // χ
  '\u03c9': 'w', // ω
  // Latin-extended / special characters not decomposed by NFKD
  '\u0131': 'i', // ı (dotless i)
  '\u0142': 'l', // ł
  '\u00f8': 'o', // ø
  '\u00f0': 'd', // ð
  '\u00fe': 'p', // þ
  '\u00df': 'ss', // ß
  '\u00e6': 'ae', // æ
  '\u0153': 'oe', // œ
  '\u0111': 'd', // đ
  '\u0127': 'h', // ħ
  '\u014b': 'n', // ŋ
  '\u0167': 't', // ŧ
  '\u0192': 'f', // ƒ
  '\u017f': 's', // ſ (long s)
};

const LEET_MAP_I: Record<string, string> = {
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
  '\u20ac': 'e', // €
};

const LEET_MAP_L: Record<string, string> = {
  ...LEET_MAP_I,
  '1': 'l',
  '|': 'l',
};

const LEET_MAP_G: Record<string, string> = {
  ...LEET_MAP_I,
  '6': 'g',
  '9': 'g',
};

const MODERATION_REASON = 'Inappropriate language is not allowed on campus.';

const STRICT_SUBSTRING_BANS: readonly string[] = [
  // Anti-Black racist slurs
  'nigger',
  'nigga',
  'niglet',
  'nigglet',
  'jigaboo',
  'jiggaboo',
  'porchmonkey',
  'junglebunny',
  'pickaninny',
  'golliwog',
  'coonass',
  'sandnigger',
  // Anti-Asian / Chinese / SE Asian racist slurs
  'chingchong',
  'chinaman',
  'chinamen',
  'zipperhead',
  'slanteye',
  // Anti-Indian / South Asian / SG regional racist slurs
  'apunehneh',
  'apuneneh',
  'kelingkia',
  'klingkia',
  'pajeet',
  'currymuncher',
  'streetshitter',
  'dothead',
  // Anti-Semitic / hate speech
  'heilhitler',
  'siegheil',
  'gasthejews',
  'holohoax',
  'christkiller',
  // Anti-Hispanic / Middle Eastern / xenophobic slurs
  'wetback',
  'raghead',
  'towelhead',
  'cameljockey',
  'sandmonkey',
  'dunecoon',
  'goatfucker',
  'borderhopper',
  // Homophobic & transphobic slurs
  'faggot',
  'faggit',
  'fagget',
  'faggotry',
  'phaggot',
  'tranny',
  'trannies',
  'shemale',
  'battyboy',
  'battybwoy',
  'fudgepacker',
  'carpetmuncher',
  'pillowbiter',
  'sodomite',
  // Self-harm / CSAM / severe NSFW / extreme profanity
  'killyourself',
  'killurself',
  'neckyourself',
  'hangyourself',
  'pedophile',
  'paedophile',
  'childporn',
  'bestiality',
  'motherfucker',
  'motherfucking',
  'cocksucker',
  'blowjob',
  'handjob',
  'deepthroat',
  'pornhub',
  'xvideos',
  'onlyfans',
  'hentai',
  'cuntface',
  'fuckface',
  'fuckwit',
  // Singapore / regional unambiguous vulgarities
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
  'hamkachan',
  'diuniam',
  'diulei',
  'nbcb',
  'similan',
  'kaopei',
];

const PHRASE_BANS: readonly string[] = [
  'ah neh',
  'ah nehs',
  'apu neh',
  'apu neh neh',
  'keling kia',
  'ching chong',
  'batty boy',
  'batty bwoy',
  'fudge packer',
  'carpet muncher',
  'pillow biter',
  'porch monkey',
  'jungle bunny',
  'sand nigger',
  'sand monkey',
  'dune coon',
  'camel jockey',
  'rag head',
  'towel head',
  'wet back',
  'curry muncher',
  'street shitter',
  'dot head',
  'goat fucker',
  'border hopper',
  'heil hitler',
  'sieg heil',
  'white power',
  'white supremacy',
  'gas the jews',
  'kill the jews',
  'dirty jew',
  'dirty jews',
  'kill all gays',
  'kill all trans',
  'cina babi',
  'melayu babi',
  'india babi',
  'keling babi',
  'kill yourself',
  'kill urself',
  'neck yourself',
  'hang yourself',
  'slit your wrists',
  'nia ma',
  'kanina bu',
  'lan jiao',
  'chee bye',
  'chee bai',
  'chi bai',
  'puki mak',
  'diu lei',
  'diu niam',
  'kao pei',
];

const PHRASE_BAN_REGEXES: readonly RegExp[] = PHRASE_BANS.map(
  (phrase) => new RegExp(`(?:^|[^a-z0-9])${phrase.replace(/\s+/g, '\\s+')}(?:$|[^a-z0-9])`)
);

const WORD_BANS = new Set<string>([
  // Racist slurs
  'nigger',
  'niggers',
  'nigga',
  'niggas',
  'niger',
  'nigers',
  'niga',
  'nigas',
  'nigg',
  'niggs',
  'nig',
  'nigs',
  'niglet',
  'niglets',
  'nigglet',
  'nigglets',
  'coon',
  'coons',
  'darkie',
  'darkies',
  'darky',
  'negro',
  'negros',
  'negroes',
  'kaffir',
  'kaffirs',
  'kafir',
  'kafirs',
  'jigaboo',
  'jigaboos',
  'jiggaboo',
  'jiggaboos',
  'moolie',
  'chink',
  'chinks',
  'chinky',
  'chinkie',
  'gook',
  'gooks',
  'jap',
  'japs',
  'chinaman',
  'chinamen',
  'slanteye',
  'slanteyes',
  'zipperhead',
  'zipperheads',
  'slopehead',
  'chigga',
  'chiggas',
  'keling',
  'kelings',
  'kelingkia',
  'kelingkias',
  'klingkia',
  'ahneh',
  'ahnehs',
  'apnn',
  'apuneh',
  'apunehneh',
  'apuneneh',
  'paki',
  'pakis',
  'pajeet',
  'pajeets',
  'coolie',
  'coolies',
  'indog',
  'indogs',
  'kike',
  'kikes',
  'kyke',
  'kykes',
  'yid',
  'yids',
  'heeb',
  'heebs',
  'hymie',
  'hymies',
  'sheeny',
  'nazi',
  'nazis',
  'hitler',
  'spic',
  'spics',
  'spick',
  'spicks',
  'beaner',
  'beaners',
  'wetback',
  'wetbacks',
  'raghead',
  'ragheads',
  'towelhead',
  'towelheads',
  'muzzie',
  'muzzies',
  'pikey',
  'pikeys',
  'gyppo',
  'gyppos',
  'wop',
  'wops',
  'dago',
  'dagos',
  'polack',
  'polacks',
  'kraut',
  'krauts',
  'honky',
  'honkey',
  'honkies',
  // Homophobic & transphobic slurs
  'fag',
  'fags',
  'faggy',
  'fagg',
  'faggs',
  'fagot',
  'fagots',
  'fagit',
  'fagits',
  'faggot',
  'faggots',
  'faggit',
  'faggits',
  'fagget',
  'faggets',
  'phag',
  'phags',
  'phaggot',
  'phaggots',
  'dyke',
  'dykes',
  'tranny',
  'trannies',
  'trany',
  'tranys',
  'troon',
  'troons',
  'shemale',
  'shemales',
  'poof',
  'poofs',
  'poofter',
  'poofters',
  'poofta',
  'pooftah',
  'sodomite',
  'sodomites',
  'homo',
  'homos',
  'battyboy',
  'battyboys',
  'battybwoy',
  // Severe profanity, harassment, self-harm & NSFW
  'fuck',
  'fucker',
  'fuckers',
  'fucking',
  'fucked',
  'fucks',
  'fuk',
  'fuks',
  'fuking',
  'fck',
  'fcking',
  'fock',
  'phuck',
  'phucking',
  'fking',
  'fk',
  'fkn',
  'shit',
  'shits',
  'shyt',
  'shitty',
  'shitting',
  'bullshit',
  'bitch',
  'biatch',
  'bitches',
  'bitching',
  'bitchy',
  'bastard',
  'bastards',
  'asshole',
  'assholes',
  'arsehole',
  'arseholes',
  'dumbass',
  'jackass',
  'cunt',
  'cunts',
  'dick',
  'dicks',
  'dickhead',
  'dickheads',
  'cock',
  'cocks',
  'pussy',
  'pussies',
  'whore',
  'whores',
  'slut',
  'sluts',
  'slutty',
  'twat',
  'twats',
  'wanker',
  'wankers',
  'prick',
  'pricks',
  'bollocks',
  'cum',
  'cums',
  'cumming',
  'jizz',
  'dildo',
  'dildos',
  'vagina',
  'vaginas',
  'penis',
  'penises',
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
  'milfs',
  'stfu',
  'gtfo',
  'kys',
  'suicide',
  'rape',
  'rapes',
  'raped',
  'raping',
  'rapist',
  'rapists',
  'pedo',
  'pedos',
  'paedo',
  'paedos',
  'retard',
  'retards',
  'retarded',
  'mofo',
  'mofos',
  // SG / MY local vulgar acronyms & terms (keeping casual Singlish like siao/sial/jiak/wtf allowed)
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
  'sohai',
  'sohais',
  'niama',
  'niamah',
  'cheebye',
  'chibai',
  'cheebai',
  'lanjiao',
  'lanjio',
  'pukima',
  'pukimak',
  'kanina',
  'kaninabu',
  'knnb',
  'knnbccb',
  'nbcb',
  'similan',
  'kaopei',
]);

function collapseRepeats(str: string): string {
  return str.replace(/(.)\1{2,}/g, '$1$1');
}

function collapseAllRepeats(str: string): string {
  return str.replace(/(.)\1+/g, '$1');
}

const STRICT_COLLAPSED_SAFE: readonly string[] = STRICT_SUBSTRING_BANS.filter(
  (bad) => !['nigger', 'nigga', 'tranny', 'trannies'].includes(bad)
).map((bad) => collapseAllRepeats(bad));

function baseFold(input: string): string {
  const folded = String(input ?? '')
    .normalize('NFKD')
    .replace(REGIONAL_INDICATOR_RE, (ch) =>
      String.fromCharCode(97 + ((ch.codePointAt(0) ?? 0x1f1e6) - 0x1f1e6))
    )
    .replace(/[\u0300-\u036f]/g, '')
    .replace(ZERO_WIDTH_RE, '')
    .toLowerCase();

  let out = '';
  for (let i = 0; i < folded.length; i++) {
    const ch = folded[i];
    out += HOMOGLYPH_MAP[ch] ?? ch;
  }
  return out;
}

function applyLeet(folded: string, map: Record<string, string>): string {
  const boundaryCleaned = folded.replace(/(^|[\s.,?;:])!+|!+(?=[\s.,?;:]|$)/g, '$1 ');
  let out = '';
  for (let i = 0; i < boundaryCleaned.length; i++) {
    const ch = boundaryCleaned[i];
    out += map[ch] ?? ch;
  }
  return out;
}

const TRIPLE_REPEAT_RE = /(.)\1{2,}/;

// Stretched-repeat matchers for double-letter WORD_BANS entries (e.g. "gooooookkkk" -> /^g+o{2,}k+$/),
// only invoked when a token contains 3+ repeated characters so normal words like "con"/"bobs" never collide.
const STRETCHED_DOUBLE_WORD_REGEXES: readonly RegExp[] = Array.from(WORD_BANS)
  .filter((w) => /(.)\1/.test(w))
  .map((w) => {
    const pattern = w.replace(/(.)\1*/g, (run) =>
      run.length > 1 ? `${run[0]}{${run.length},}` : `${run[0]}+`
    );
    return new RegExp(`^${pattern}$`);
  });

function isWordBanned(word: string): boolean {
  if (!word) return false;
  if (
    WORD_BANS.has(word) ||
    WORD_BANS.has(collapseRepeats(word)) ||
    WORD_BANS.has(collapseAllRepeats(word))
  ) {
    return true;
  }
  if (TRIPLE_REPEAT_RE.test(word)) {
    for (const re of STRETCHED_DOUBLE_WORD_REGEXES) {
      if (re.test(word)) return true;
    }
  }
  return false;
}

function checkRun(run: string): boolean {
  if (run.length < 2) return false;
  if (isWordBanned(run)) return true;

  const runCollapsed = collapseRepeats(run);
  const runSingle = collapseAllRepeats(run);
  for (const bad of STRICT_SUBSTRING_BANS) {
    if (run.includes(bad) || runCollapsed.includes(bad)) return true;
  }
  for (const badSingle of STRICT_COLLAPSED_SAFE) {
    if (runSingle.includes(badSingle)) return true;
  }

  if (run.length >= 3) {
    const maxLen = Math.min(run.length, 16);
    for (let i = 0; i < run.length; i++) {
      for (let len = 3; len <= maxLen && i + len <= run.length; len++) {
        const sub = run.slice(i, i + len);
        if (isWordBanned(sub)) return true;
      }
    }
  }
  return false;
}

function checkNormalizedVariant(norm: string, strictOnly = false): boolean {
  if (!norm.trim()) return false;

  if (!strictOnly) {
    // 1. Token-level checks (punctuation split)
    const tokens = norm.split(/[^a-z0-9]+/).filter(Boolean);
    for (const tok of tokens) {
      if (isWordBanned(tok)) return true;
    }

    // 2. Punctuation-stripped single whitespace words (e.g. "f.a.g", "ch.ink", "k.i.k.e", "s_p_i_c")
    const wsWords = norm.split(/\s+/).filter(Boolean);
    for (const w of wsWords) {
      const stripped = w.replace(/[^a-z]+/g, '');
      if (stripped && isWordBanned(stripped)) return true;
    }

    // 3. Spaced-letter bypass detection (e.g. "f a g", "n i g g e r", "u r a f a g")
    let run = '';
    for (const tok of tokens) {
      if (tok.length === 1) {
        run += tok;
      } else {
        if (run && checkRun(run)) return true;
        run = '';
      }
    }
    if (run && checkRun(run)) return true;

    // 4. Multi-word phrase bans with word boundaries
    const spacedNorm = norm.replace(/\s+/g, ' ');
    for (const re of PHRASE_BAN_REGEXES) {
      if (re.test(spacedNorm)) return true;
    }
  }

  // 5. Compacted string substring check for unambiguous slurs / hate speech / NSFW / local vulgarities
  const compact = norm.replace(/[^a-z]+/g, '');
  if (!compact) return false;
  const compactCollapsed = collapseRepeats(compact);
  const compactSingle = collapseAllRepeats(compact);

  for (const bad of STRICT_SUBSTRING_BANS) {
    if (compact.includes(bad) || compactCollapsed.includes(bad)) {
      return true;
    }
  }
  for (const badSingle of STRICT_COLLAPSED_SAFE) {
    if (compactSingle.includes(badSingle)) {
      return true;
    }
  }

  return false;
}

/**
 * Checks if a message or name violates the campus moderation policy.
 * Returns { ok: true } or { ok: false, reason: string }.
 */
export function checkModeration(input: string): ModerationResult {
  const folded = baseFold(input);
  if (!folded.trim()) return { ok: true };

  // Pass 1: Plain folded text (homoglyphs + diacritics + zero-width stripped, punctuation intact)
  if (checkNormalizedVariant(folded, false)) {
    return { ok: false, reason: MODERATION_REASON };
  }

  // Pass 2: Primary leetspeak (1/!/| -> i)
  const leetI = applyLeet(folded, LEET_MAP_I);
  if (leetI !== folded && checkNormalizedVariant(leetI, false)) {
    return { ok: false, reason: MODERATION_REASON };
  }

  // Pass 3: Alternate leetspeak (1/| -> l, catches e.g. "ke1ing", "s1ut")
  const leetL = applyLeet(folded, LEET_MAP_L);
  if (leetL !== leetI && leetL !== folded && checkNormalizedVariant(leetL, false)) {
    return { ok: false, reason: MODERATION_REASON };
  }

  // Pass 4: 6/9 -> g leetspeak checked against strict unambiguous slurs only (avoids "600k"/"900k" -> "gook")
  const leetG = applyLeet(folded, LEET_MAP_G);
  if (leetG !== leetI && checkNormalizedVariant(leetG, true)) {
    return { ok: false, reason: MODERATION_REASON };
  }

  return { ok: true };
}

/**
 * Sanitizes a display name; if inappropriate, replaces with a friendly default.
 */
export function moderateDisplayName(raw: string, fallback = 'NUS Student'): string {
  const clean = String(raw ?? '')
    .replace(ZERO_WIDTH_RE, '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, 24);
  if (!clean) return fallback;
  const res = checkModeration(clean);
  return res.ok ? clean : fallback;
}
