import assert from 'node:assert/strict';
import { test, beforeEach } from 'node:test';
import { BOSS_IDS, injectConfig, findConfigOffset } from '../web/rom-config.js';
import {
  DAILY_LIVES, DEFAULT_BOSS, dailyRevision, dailySeed, loadStats, loadAllStats,
  resultFor, livesRemaining, currentStreaks, markBattleStarted, recordResult,
  settleAbandonedGame, settleAllAbandonedGames,
} from '../web/daily.js';

let store;
globalThis.localStorage = {
  getItem: (key) => (Object.hasOwn(store, key) ? store[key] : null),
  setItem: (key, value) => { store[key] = String(value); },
  removeItem: (key) => { delete store[key]; },
};

beforeEach(() => { store = {}; });

function fakeRomWithMagic(magic = 'DAILYRED-CONF-V5') {
  const bytes = new Uint8Array(64);
  bytes.set(new TextEncoder().encode(magic), 16);
  return bytes;
}

test('BOSS_IDS defines all 7 Kanto bosses in fixed order', () => {
  assert.deepEqual(BOSS_IDS, ['red', 'blue', 'lance', 'lorelei', 'bruno', 'agatha', 'giovanni']);
  assert.equal(DEFAULT_BOSS, 'red');
});

test('injectConfig writes DAILYRED-CONF-V5 including bossId at offset + 11', () => {
  const rom = fakeRomWithMagic('DAILYRED-CONF-V5');
  const offset = findConfigOffset(rom);
  assert.equal(offset, 32);

  BOSS_IDS.forEach((bossId, idx) => {
    const patched = injectConfig(rom, {
      seed: 123456,
      wins: 7,
      battles: 10,
      daily: true,
      teamMode: 'fire',
      livesLeft: 2,
      bossId,
    });
    const view = new DataView(patched.buffer);
    assert.equal(view.getUint32(offset, true), 123456);
    assert.equal(view.getUint16(offset + 4, true), 7);
    assert.equal(view.getUint16(offset + 6, true), 10);
    assert.equal(view.getUint8(offset + 8), 1);
    assert.equal(view.getUint8(offset + 9), 1);
    assert.equal(view.getUint8(offset + 10), 2);
    assert.equal(view.getUint8(offset + 11), idx);
  });

  assert.throws(() => injectConfig(rom, { seed: 1, bossId: 'mewtwo' }), /Unknown boss/);
});

test('dailySeed keeps red seed identical and gives each boss a distinct non-zero seed', () => {
  const date = '2026-12-24';
  assert.equal(dailySeed(date), dailySeed(date, 'red'));
  const seeds = BOSS_IDS.map((b) => dailySeed(date, b));
  for (const s of seeds) assert.ok(s >= 1 && s <= 0xFFFFFFFF);
  assert.equal(new Set(seeds).size, BOSS_IDS.length);
});

test('dailyRevision applies historical reopenings only to red', () => {
  assert.equal(dailyRevision('2026-10-17'), 1);
  assert.equal(dailyRevision('2026-10-17', 'red'), 1);
  for (const boss of BOSS_IDS.slice(1)) {
    assert.equal(dailyRevision('2026-10-17', boss), 0);
    assert.equal(dailyRevision('2026-12-24', boss), 0);
  }
});

test('red uses dailyred-stats and other bosses use dailyred-stats-bosses independently', () => {
  store['dailyred-stats'] = JSON.stringify({
    wins: 5, losses: 2, winStreak: 3, dayStreak: 6, lastPlayed: '2026-12-23', lastResult: 'won',
  });
  const red = loadStats('red');
  const blue = loadStats('blue');
  const lance = loadStats('lance');

  assert.equal(red.wins, 5);
  assert.equal(blue.wins, 0);
  assert.equal(lance.wins, 0);

  // Beat Blue today
  markBattleStarted(blue, '2026-12-24', 'random');
  recordResult(blue, '2026-12-24', true, undefined, 'random');

  // Lose 1 life to Lance today
  markBattleStarted(lance, '2026-12-24', 'water');
  recordResult(lance, '2026-12-24', false, undefined, 'water');

  // Red is completely untouched
  const redAfter = loadStats('red');
  assert.equal(redAfter.wins, 5);
  assert.equal(livesRemaining(redAfter, '2026-12-24'), DAILY_LIVES);
  assert.equal(resultFor(redAfter, '2026-12-24'), null);

  // Blue is won and locked; Lance has 2 lives left
  const blueAfter = loadStats('blue');
  assert.equal(blueAfter.wins, 1);
  assert.equal(resultFor(blueAfter, '2026-12-24'), 'won');
  assert.equal(livesRemaining(blueAfter, '2026-12-24'), 0);
  assert.deepEqual(currentStreaks(blueAfter, '2026-12-24'), { winStreak: 1, dayStreak: 1 });

  const lanceAfter = loadStats('lance');
  assert.equal(lanceAfter.losses, 0);
  assert.equal(resultFor(lanceAfter, '2026-12-24'), null);
  assert.equal(livesRemaining(lanceAfter, '2026-12-24'), 2);
});

test('corrupted dailyred-stats-bosses JSON does not throw or touch red stats', () => {
  store['dailyred-stats'] = JSON.stringify({ wins: 9, losses: 1, winStreak: 2, dayStreak: 4 });
  store['dailyred-stats-bosses'] = '{broken-json';

  const all = loadAllStats(BOSS_IDS);
  assert.equal(all.red.wins, 9);
  assert.equal(all.giovanni.wins, 0);

  recordResult(all.giovanni, '2026-12-24', true, undefined, 'grass');
  assert.equal(loadStats('red').wins, 9);
  assert.equal(loadStats('giovanni').wins, 1);
});

test('settleAllAbandonedGames settles pending non-red battle without touching red', () => {
  const lance = loadStats('lance');
  markBattleStarted(lance, '2026-12-24', 'fire');

  const settled = settleAllAbandonedGames(loadAllStats(BOSS_IDS));
  assert.equal(livesRemaining(settled.lance, '2026-12-24'), 2);
  assert.equal(settled.lance.pending, null);
  assert.equal(livesRemaining(settled.red, '2026-12-24'), 3);
  assert.equal(settled.red.pending, null);
});
