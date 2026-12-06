const ZERO_WIDTH_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;

const LEET_MAP: Record<string, string> = {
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

const STRICT_SUBSTRING_BANS = [
  'nigger', 'nigga', 'faggot', 'faggit', 'chink', 'kike', 'spic', 'wetback',
  'tranny', 'retard', 'rape', 'rapist', 'pedo', 'paedo', 'pedophile', 'kys',
  'kill yourself', 'kill urself', 'neck yourself', 'suicide', 'motherfucker',
  'mofo', 'cocksucker', 'blowjob', 'handjob', 'deepthroat', 'pornhub',
  'xvideos', 'onlyfans', 'hentai', 'jav',
  'knnbccb', 'knnb', 'cheebye', 'chibai', 'cheebai', 'lanjiao', 'lanjio',
  'pukima', 'pukimak', 'kanina', 'kaninabu', 'sohai', 'hamkachan', 'diuniam',
  'diulei', 'niama', 'nbcb', 'similan', 'kaopei',
];

const WORD_BANS = new Set([
  'fuck', 'fucker', 'fucking', 'fucked', 'fucks', 'fuk', 'fck', 'fock', 'phuck', 'fking', 'fk',
  'shit', 'shyt', 'shitty', 'bullshit', 'bitch', 'biatch', 'bitches', 'bitching', 'bastard',
  'asshole', 'arsehole', 'dumbass', 'jackass', 'cunt', 'cunts', 'dick', 'dicks',
  'dickhead', 'cock', 'cocks', 'pussy', 'pussies', 'whore', 'slut', 'sluts',
  'twat', 'wanker', 'prick', 'bollocks', 'cum', 'jizz', 'dildo', 'vagina',
  'penis', 'boobs', 'tits', 'titties', 'nude', 'nudes', 'porn', 'porno', 'nsfw',
  'jav', 'milf', 'fag', 'fags', 'dyke', 'coon', 'nazi', 'hitler', 'stfu', 'gtfo',
  'cb', 'ccb', 'knn', 'lj', 'pkm', 'cml', 'kpkb', 'diu', 'ljs', 'babi',
  'pantat', 'lancau', 'kimak', 'bodoh', 'anjing',
]);

function normalizeText(input: string): string {
  const s = input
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

function collapseRepeats(str: string): string {
  return str.replace(/(.)\1{2,}/g, '$1$1');
}

function collapseAllRepeats(str: string): string {
  return str.replace(/(.)\1+/g, '$1');
}

export function checkModeration(rawText: string): { ok: boolean; reason?: string } {
  const norm = normalizeText(rawText);
  if (!norm.trim()) return { ok: true };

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

  let run = '';
  const flushRun = (): boolean => {
    if (run.length >= 2) {
      if (WORD_BANS.has(run) || WORD_BANS.has(collapseAllRepeats(run))) return true;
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
    } else if (flushRun()) {
      return { ok: false, reason: 'Inappropriate language is not allowed on campus.' };
    }
  }
  if (flushRun()) {
    return { ok: false, reason: 'Inappropriate language is not allowed on campus.' };
  }

  const compact = norm.replace(/[^a-z]+/g, '');
  const compactCollapsed = collapseRepeats(compact);
  const compactSingle = collapseAllRepeats(compact);
  const spacedNorm = norm.replace(/\s+/g, ' ');

  for (const bad of STRICT_SUBSTRING_BANS) {
    if (bad.includes(' ')) {
      if (spacedNorm.includes(bad)) {
        return { ok: false, reason: 'Inappropriate language is not allowed on campus.' };
      }
    } else if (bad.length <= 3) {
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

  return { ok: true };
}
