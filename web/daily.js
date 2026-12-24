// The daily game and the player's stats, saved in this browser (localStorage).
//
// Everyone choosing the same mode gets the same team on the same calendar
// day (in their own time zone, like Wordle). Each browser/device gets up to
// DAILY_LIVES (3) lives per day to beat RED, shared across all modes.

const STORAGE_KEY = 'dailyred-stats';
export const DAILY_LIVES = 3;

// One-time reopenings after major releases. Existing results remain in
// all-time stats; only listed dates get a fresh daily slot. Other days use 0.
const DAILY_REVISIONS = {
  '2026-10-17': 1,
  '2026-12-23': 1,
  '2026-12-24': 1,
};
export const dailyRevision = (date) => DAILY_REVISIONS[date] ?? 0;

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

// The day's team seed: a hash (FNV-1a) of the date, never 0.
export function dailySeed(date) {
  let hash = 0x811c9dc5;
  for (const ch of `dailyred:${date}`) {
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

let memoryCopy = null; // used when localStorage is blocked

export function loadStats() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return { ...EMPTY, ...saved };
  } catch {
    return { ...EMPTY, ...memoryCopy };
  }
}

function save(stats) {
  memoryCopy = { ...stats };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Storage blocked (e.g. some private modes): stats last until the page closes.
  }
}

// Today's final result ('won' / 'lost'), or null if the player still has lives today.
export function resultFor(stats, date, revision = dailyRevision(date)) {
  const recordedRevision = dailyRevision(date) === 0 ? 0 : (stats.lastRevision ?? 0);
  return stats.lastPlayed === date && recordedRevision === revision ? stats.lastResult : null;
}

function attemptsFor(stats, date, revision = dailyRevision(date)) {
  if (stats.attemptsDate !== date) return 0;
  const expected = dailyRevision(date) === 0 ? 0 : revision;
  const recorded = dailyRevision(date) === 0 ? 0 : (stats.attemptsRevision ?? 0);
  if (recorded !== expected) return 0;
  return Math.max(0, Math.min(DAILY_LIVES, Number(stats.attemptsUsed) || 0));
}

// Remaining daily lives (0..DAILY_LIVES) for `date`. Winning or spending all
// lives closes the day (0 remaining).
export function livesRemaining(stats, date, revision = dailyRevision(date)) {
  if (resultFor(stats, date, revision)) return 0;
  return Math.max(0, DAILY_LIVES - attemptsFor(stats, date, revision));
}

// Streaks as they stand on `date`: missing a day breaks them.
export function currentStreaks(stats, date) {
  const alive = stats.lastPlayed === date || stats.lastPlayed === addDays(date, -1);
  return { winStreak: alive ? stats.winStreak : 0, dayStreak: alive ? stats.dayStreak : 0 };
}

// From the moment RED's battle starts this life is committed, so leaving
// mid-battle costs that life (see settleAbandonedGame).
export function markBattleStarted(stats, date, mode = null) {
  const revision = dailyRevision(date);
  if ((stats.pending === date && (stats.pendingRevision ?? 0) === revision) || resultFor(stats, date)) return;
  stats.pending = date;
  stats.pendingMode = mode;
  stats.pendingRevision = revision;
  save(stats);
}

export function recordResult(stats, date, won, revision = dailyRevision(date), mode = null) {
  // Older cached clients may carry unknown revision fields to the next date.
  // Revision metadata never alters normal rules on other days.
  if (dailyRevision(date) === 0) revision = 0;
  const sameDay = stats.lastPlayed === date;
  // Ignore duplicate results and an older attempt finishing after its replacement.
  if (sameDay && (dailyRevision(date) === 0 || (stats.lastRevision ?? 0) >= revision)) return;
  if (dailyRevision(date) > 0 && stats.attemptsDate === date && revision < (stats.attemptsRevision ?? 0)) return;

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
    const pendingDate = stats.pending;
    const pendingMode = stats.pendingMode ?? null;
    const pendingRevision = stats.pendingRevision ?? 0;
    // A pre-reset abandoned battle settles against revision 0, not the reopened slot.
    if (dailyRevision(pendingDate) > 0 && pendingRevision < dailyRevision(pendingDate)) {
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
