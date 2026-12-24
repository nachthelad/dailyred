// Writes the run settings into the Daily Red ROM image before it is booted.
//
// The game keeps a small struct in ROM (gDailyRedRomConfig in
// pokefirered/src/dailyred.c): the 16-byte magic "DAILYRED-CONF-V5", then
// little-endian u32 seed, u16 wins, u16 battles, u8 daily, u8 teamMode,
// u8 livesLeft and u8 bossId. Finding it by its magic means no addresses are
// hard-coded here. A non-zero seed makes the game skip the title screen and
// generate its team from that seed.

const MAGIC = new TextEncoder().encode('DAILYRED-CONF-V5');
export const RANDOM_MODES = Object.freeze(['random', 'fire', 'water', 'grass', 'fighting', 'electric', 'rock']);
export const TRAINER_MODES = Object.freeze(['blue', 'blaine', 'giovanni', 'lance', 'steven', 'wallace', 'sidney', 'drake']);
export const TEAM_MODES = Object.freeze([...RANDOM_MODES, ...TRAINER_MODES]);
export const BOSS_IDS = Object.freeze(['red', 'blue', 'lance', 'lorelei', 'bruno', 'agatha', 'giovanni']);

export function findConfigOffset(rom) {
  const first = MAGIC[0];
  outer: for (let i = rom.indexOf(first); i !== -1; i = rom.indexOf(first, i + 1)) {
    for (let j = 1; j < MAGIC.length; j++) {
      if (rom[i + j] !== MAGIC[j]) continue outer;
    }
    return i + MAGIC.length;
  }
  return -1;
}

// Returns a patched copy of `rom` (a Uint8Array); the original is untouched.
//   seed       non-zero team seed
//   wins       the player's record before this game (shown in the game's
//   battles    record message)
//   daily      true for the daily game: one battle per run, then the game ends
//   teamMode   random, type mode (fire..rock), or canonical trainer (blue..drake)
//   livesLeft  remaining daily lives for this run (1-3)
//   bossId     opponent boss (red, blue, lance, lorelei, bruno, agatha, giovanni)
export function injectConfig(rom, { seed, wins = 0, battles = 0, daily = false, teamMode = 'random', livesLeft = 1, bossId = 'red' }) {
  const mode = TEAM_MODES.indexOf(teamMode);
  if (mode < 0) throw new Error(`Unknown team mode: ${teamMode}`);
  const boss = BOSS_IDS.indexOf(bossId);
  if (boss < 0) throw new Error(`Unknown boss: ${bossId}`);
  const offset = findConfigOffset(rom);
  if (offset < 0) throw new Error('This ROM has no Daily Red config. Rebuild it with scripts/build-rom.sh.');
  const patched = rom.slice();
  const view = new DataView(patched.buffer);
  view.setUint32(offset, seed >>> 0, true);
  view.setUint16(offset + 4, Math.min(wins, 0xFFFF), true);
  view.setUint16(offset + 6, Math.min(battles, 0xFFFF), true);
  view.setUint8(offset + 8, daily ? 1 : 0);
  view.setUint8(offset + 9, mode);
  view.setUint8(offset + 10, Math.max(0, Math.min(255, livesLeft | 0)));
  view.setUint8(offset + 11, boss);
  return patched;
}

// Parses a seed typed by a person, e.g. from ?seed=1234. Returns null if invalid.
export function parseSeed(text) {
  if (text == null || !/^\d{1,10}$/.test(String(text).trim())) return null;
  const seed = Number(text);
  return seed >= 1 && seed <= 0xFFFFFFFF ? seed : null;
}

// Development practice is available only on local loopback hosts.
export function practiceSeedFor(url) {
  return ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    ? parseSeed(url.searchParams.get('seed')) : null;
}
