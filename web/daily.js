// The daily game and the player's stats, saved in this browser (localStorage).
//
// Everyone choosing the same boss and mode gets the same team on the same
// calendar day (in their own time zone, like Wordle). Each browser/device gets
// up to DAILY_LIVES (3) lives per day per boss, shared across all team modes.

const STORAGE_KEY = 'dailyred-stats';
const BOSS_STORAGE_KEY = 'dailyred-stats-bosses';
const BOSS_KEY = Symbol('bossId');
export const DEFAULT_BOSS = 'red';
export const DAILY_LIVES = 3;

// One-time reopenings after major releases (RED only). Existing results remain
// in all-time stats; only listed dates get a fresh daily slot. Other days use 0.
const DAILY_REVISIONS = {
  '2026-10-17': 1,
  '2026-12-23': 1,
  '2026-12-24': 1,
};
export const dailyRevision = (date, bossId = DEFAULT_BOSS) => (
  bossId === DEFAULT_BOSS ? (DAILY_REVISIONS[date] ?? 0) : 0
);

// A date in the player's time zone, e.g. "2026-10-11".
export function today(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function addDays(date, days) {
  const d = new Date(`${date}T12:00:00`); // midday, so DST changes can't skip a day
  d.setDate(d.getDate() + days);
  return today(d);
}

// The day's team seed: a hash (FNV-1a) of the date (and boss for non-Red), never 0.
export function dailySeed(date, bossId = DEFAULT_BOSS) {
  let hash = 0x811c9dc5;
  const key = bossId === DEFAULT_BOSS ? `dailyred:${date}` : `dailyred:${bossId}:${date}`;
  for (const ch of key) {
    hash ^= ch.charCodeAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash || 1;
}

export function msUntilTomorrow(now = new Date()) {
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  return midnight - now;
}

// --- Stats ------------------------------------------------------------------
//   wins, losses     all-time daily outcomes
//   winStreak        daily wins in a row
//   dayStreak        days completed in a row
//   lastPlayed       date of the last completed day, lastResult 'won'/'lost'
//   pending          date of a battle that started but hasn't finished
//   attemptsDate     date of in-progress daily lives counter
//   attemptsUsed     lives already spent on attemptsDate (0..DAILY_LIVES)

const EMPTY = {
  wins: 0,
  losses: 0,
  winStreak: 0,
  dayStreak: 0,
  lastPlayed: null,
  lastResult: null,
  lastMode: null,
  lastRevision: 0,
  pending: null,
  pendingMode: null,
  pendingRevision: 0,
  attemptsDate: null,
  attemptsUsed: 0,
  attemptsRevision: 0,
};

let memoryCopy = null; // used when localStorage is blocked (RED)
const bossMemoryCopy = Object.create(null); // used when localStorage is blocked (other bosses)

function attachBoss(stats, bossId) {
  Object.defineProperty(stats, BOSS_KEY, { value: bossId, enumerable: false, configurable: true });
  return stats;
}

function bossOf(stats) {
  return stats?.[BOSS_KEY] ?? DEFAULT_BOSS;
}

function readBossMap() {
  let raw;
  try {
    raw = localStorage.getItem(BOSS_STORAGE_KEY);
  } catch {
    return null; // storage blocked
  }
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function loadStats(bossId = DEFAULT_BOSS) {
  if (bossId === DEFAULT_BOSS) {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      return attachBoss({ ...EMPTY, ...saved }, DEFAULT_BOSS);
    } catch {
      return attachBoss({ ...EMPTY, ...memoryCopy }, DEFAULT_BOSS);
    }
  }
  const map = readBossMap();
  if (map === null) {
    return attachBoss({ ...EMPTY, ...bossMemoryCopy[bossId] }, bossId);
  }
  const saved = map[bossId] && typeof map[bossId] === 'object' ? map[bossId] : null;
  return attachBoss({ ...EMPTY, ...saved }, bossId);
}

export function loadAllStats(bossIds) {
  const all = {};
  for (const bossId of bossIds) all[bossId] = loadStats(bossId);
  return all;
}

function save(stats) {
  const bossId = bossOf(stats);
  const plain = { ...stats };
  if (bossId === DEFAULT_BOSS) {
    memoryCopy = plain;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(plain));
    } catch {
      // Storage blocked (e.g. some private modes): stats last until the page closes.
    }
    return;
  }
  bossMemoryCopy[bossId] = plain;
  try {
    const map = readBossMap() ?? {};
    map[bossId] = plain;
    localStorage.setItem(BOSS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Storage blocked: stats stay in bossMemoryCopy until the page closes.
  }
}

// Today's final result ('won' / 'lost'), or null if the player still has lives today.
export function resultFor(stats, date, revision = dailyRevision(date, bossOf(stats))) {
  const bossRev = dailyRevision(date, bossOf(stats));
  const recordedRevision = bossRev === 0 ? 0 : (stats.lastRevision ?? 0);
  return stats.lastPlayed === date && recordedRevision === revision ? stats.lastResult : null;
}

function attemptsFor(stats, date, revision = dailyRevision(date, bossOf(stats))) {
  if (stats.attemptsDate !== date) return 0;
  const bossRev = dailyRevision(date, bossOf(stats));
  const expected = bossRev === 0 ? 0 : revision;
  const recorded = bossRev === 0 ? 0 : (stats.attemptsRevision ?? 0);
  if (recorded !== expected) return 0;
  return Math.max(0, Math.min(DAILY_LIVES, Number(stats.attemptsUsed) || 0));
}

// Remaining daily lives (0..DAILY_LIVES) for `date`. Winning or spending all
// lives closes the day (0 remaining).
export function livesRemaining(stats, date, revision = dailyRevision(date, bossOf(stats))) {
  if (resultFor(stats, date, revision)) return 0;
  return Math.max(0, DAILY_LIVES - attemptsFor(stats, date, revision));
}

// Streaks as they stand on `date`: missing a day breaks them.
export function currentStreaks(stats, date) {
  const alive = stats.lastPlayed === date || stats.lastPlayed === addDays(date, -1);
  return { winStreak: alive ? stats.winStreak : 0, dayStreak: alive ? stats.dayStreak : 0 };
}

// From the moment the boss battle starts this life is committed, so leaving
// mid-battle costs that life (see settleAbandonedGame).
export function markBattleStarted(stats, date, mode = null) {
  const revision = dailyRevision(date, bossOf(stats));
  if ((stats.pending === date && (stats.pendingRevision ?? 0) === revision) || resultFor(stats, date)) return;
  stats.pending = date;
  stats.pendingMode = mode;
  stats.pendingRevision = revision;
  save(stats);
}

export function recordResult(stats, date, won, revision = dailyRevision(date, bossOf(stats)), mode = null) {
  const bossRev = dailyRevision(date, bossOf(stats));
  // Older cached clients may carry unknown revision fields to the next date.
  // Revision metadata never alters normal rules on other days.
  if (bossRev === 0) revision = 0;
  const sameDay = stats.lastPlayed === date;
  // Ignore duplicate results and an older attempt finishing after its replacement.
  if (sameDay && (bossRev === 0 || (stats.lastRevision ?? 0) >= revision)) return;
  if (bossRev > 0 && stats.attemptsDate === date && revision < (stats.attemptsRevision ?? 0)) return;

  const resolvedMode = mode ?? stats.pendingMode ?? null;
  const used = attemptsFor(stats, date, revision);
  const nextUsed = Math.min(DAILY_LIVES, used + 1);
  stats.attemptsDate = date;
  stats.attemptsUsed = nextUsed;
  stats.attemptsRevision = revision;
  stats.pending = null;
  stats.pendingMode = null;
  stats.pendingRevision = 0;

  const dayFinished = won || nextUsed >= DAILY_LIVES;
  if (dayFinished) {
    const consecutive = stats.lastPlayed === addDays(date, -1);
    if (!sameDay) stats.dayStreak = consecutive ? stats.dayStreak + 1 : 1;
    if (won) {
      stats.wins++;
      stats.winStreak = sameDay
        ? (stats.lastResult === 'won' ? Math.max(1, stats.winStreak) : 1)
        : (consecutive && stats.lastResult === 'won' ? stats.winStreak + 1 : 1);
    } else {
      stats.losses++;
      stats.winStreak = 0;
    }
    stats.lastPlayed = date;
    stats.lastResult = won ? 'won' : 'lost';
    stats.lastMode = resolvedMode;
    stats.lastRevision = revision;
  }
  save(stats);
}

// A battle that started but never finished (tab closed, page reloaded) costs a life.
export function settleAbandonedGame(stats) {
  if (stats.pending) {
    const bossId = bossOf(stats);
    const pendingDate = stats.pending;
    const pendingMode = stats.pendingMode ?? null;
    const pendingRevision = stats.pendingRevision ?? 0;
    const bossRev = dailyRevision(pendingDate, bossId);
    // A pre-reset abandoned battle settles against revision 0, not the reopened slot.
    if (bossRev > 0 && pendingRevision < bossRev) {
      stats.attemptsDate = pendingDate;
      stats.attemptsUsed = DAILY_LIVES - 1;
      stats.attemptsRevision = pendingRevision;
    }
    recordResult(stats, pendingDate, false, pendingRevision, pendingMode);
    stats.pending = null;
    stats.pendingMode = null;
    stats.pendingRevision = 0;
    save(stats);
  }
  return stats;
}

export function settleAllAbandonedGames(allStats) {
  for (const bossId of Object.keys(allStats)) {
    settleAbandonedGame(allStats[bossId]);
  }
  return allStats;
}
