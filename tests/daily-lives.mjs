import assert from 'node:assert/strict';
import { test, beforeEach } from 'node:test';
import {
  DAILY_LIVES, loadStats, resultFor, livesRemaining, currentStreaks,
  markBattleStarted, recordResult, settleAbandonedGame,
} from '../web/daily.js';

let saved;
globalThis.localStorage = {
  getItem: () => saved ? JSON.stringify(saved) : null,
  setItem: (_, value) => { saved = JSON.parse(value); },
};

beforeEach(() => { saved = undefined; });

test('fresh day starts with 3 lives', () => {
  const stats = loadStats();
  assert.equal(DAILY_LIVES, 3);
  assert.equal(livesRemaining(stats, '2026-10-20'), 3);
  assert.equal(resultFor(stats, '2026-10-20'), null);
});

test('losing 1 or 2 lives keeps the day open without recording a loss or breaking streaks', () => {
  saved = { wins: 3, losses: 1, winStreak: 2, dayStreak: 4, lastPlayed: '2026-10-19', lastResult: 'won', pending: null };
  const stats = loadStats();

  markBattleStarted(stats, '2026-10-20');
  recordResult(stats, '2026-10-20', false);
  assert.equal(livesRemaining(stats, '2026-10-20'), 2);
  assert.equal(resultFor(stats, '2026-10-20'), null);
  assert.deepEqual([stats.wins, stats.losses], [3, 1]);
  assert.deepEqual(currentStreaks(stats, '2026-10-20'), { winStreak: 2, dayStreak: 4 });

  markBattleStarted(stats, '2026-10-20');
  recordResult(stats, '2026-10-20', false);
  assert.equal(livesRemaining(stats, '2026-10-20'), 1);
  assert.equal(resultFor(stats, '2026-10-20'), null);
  assert.deepEqual([stats.wins, stats.losses], [3, 1]);
});

test('winning on the third life completes the day and extends streaks', () => {
  saved = { wins: 3, losses: 1, winStreak: 2, dayStreak: 4, lastPlayed: '2026-10-19', lastResult: 'won', pending: null };
  const stats = loadStats();

  recordResult(stats, '2026-10-20', false);
  recordResult(stats, '2026-10-20', false);
  recordResult(stats, '2026-10-20', true);

  assert.equal(resultFor(stats, '2026-10-20'), 'won');
  assert.equal(livesRemaining(stats, '2026-10-20'), 0);
  assert.deepEqual([stats.wins, stats.losses, stats.winStreak, stats.dayStreak], [4, 1, 3, 5]);
});

test('winning on the first life locks the day immediately', () => {
  const stats = loadStats();
  recordResult(stats, '2026-10-20', true);
  assert.equal(resultFor(stats, '2026-10-20'), 'won');
  assert.equal(livesRemaining(stats, '2026-10-20'), 0);
  recordResult(stats, '2026-10-20', false);
  assert.deepEqual([stats.wins, stats.losses], [1, 0]);
});

test('losing all 3 lives records a loss, resets win streak and locks the day', () => {
  saved = { wins: 2, losses: 0, winStreak: 2, dayStreak: 2, lastPlayed: '2026-10-19', lastResult: 'won', pending: null };
  const stats = loadStats();

  recordResult(stats, '2026-10-20', false);
  recordResult(stats, '2026-10-20', false);
  recordResult(stats, '2026-10-20', false);

  assert.equal(resultFor(stats, '2026-10-20'), 'lost');
  assert.equal(livesRemaining(stats, '2026-10-20'), 0);
  assert.deepEqual([stats.wins, stats.losses, stats.winStreak, stats.dayStreak], [2, 1, 0, 3]);
  // Extra call ignored once locked
  recordResult(stats, '2026-10-20', false);
  assert.equal(stats.losses, 1);
});

test('abandoning mid-battle costs one life, closing the day only on the third', () => {
  const stats = loadStats();
  markBattleStarted(stats, '2026-10-20');
  settleAbandonedGame(stats);
  assert.equal(livesRemaining(stats, '2026-10-20'), 2);
  assert.equal(resultFor(stats, '2026-10-20'), null);
  assert.equal(stats.losses, 0);

  markBattleStarted(stats, '2026-10-20');
  settleAbandonedGame(stats);
  assert.equal(livesRemaining(stats, '2026-10-20'), 1);
  assert.equal(stats.losses, 0);

  markBattleStarted(stats, '2026-10-20');
  settleAbandonedGame(stats);
  assert.equal(livesRemaining(stats, '2026-10-20'), 0);
  assert.equal(resultFor(stats, '2026-10-20'), 'lost');
  assert.equal(stats.losses, 1);
});

test('next calendar day restores 3 lives even after spending partial or all lives', () => {
  const stats = loadStats();
  recordResult(stats, '2026-10-20', false);
  recordResult(stats, '2026-10-20', false);
  assert.equal(livesRemaining(stats, '2026-10-20'), 1);
  assert.equal(livesRemaining(stats, '2026-10-21'), 3);
});

test('legacy completed records remain locked with 0 lives', () => {
  saved = { wins: 5, losses: 2, winStreak: 1, dayStreak: 3, lastPlayed: '2026-10-20', lastResult: 'lost', pending: null };
  const stats = loadStats();
  assert.equal(resultFor(stats, '2026-10-20'), 'lost');
  assert.equal(livesRemaining(stats, '2026-10-20'), 0);
});

test('reopening on 2026-12-23 resets today to 3 fresh lives while keeping all-time stats', () => {
  saved = { wins: 6, losses: 2, winStreak: 3, dayStreak: 5, lastPlayed: '2026-12-23', lastResult: 'lost', lastRevision: 0, pending: null };
  const stats = loadStats();
  assert.equal(resultFor(stats, '2026-12-23'), null);
  assert.equal(livesRemaining(stats, '2026-12-23'), 3);
  assert.deepEqual([stats.wins, stats.losses, stats.winStreak, stats.dayStreak], [6, 2, 3, 5]);

  recordResult(stats, '2026-12-23', true, undefined, 'blue');
  assert.equal(resultFor(loadStats(), '2026-12-23'), 'won');
  assert.equal(livesRemaining(loadStats(), '2026-12-23'), 0);
  assert.equal(saved.lastMode, 'blue');
  assert.deepEqual([saved.wins, saved.losses, saved.winStreak, saved.dayStreak], [7, 2, 1, 5]);
});

test('winning with a trainer team saves lastMode and does not bleed into the next day', () => {
  const stats = loadStats();
  markBattleStarted(stats, '2026-12-25', 'steven');
  recordResult(stats, '2026-12-25', true, undefined, 'steven');
  assert.equal(saved.lastMode, 'steven');

  recordResult(stats, '2026-12-26', true);
  assert.equal(saved.lastMode, null);
});
