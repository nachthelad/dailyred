// End-to-end ROM verification for all 7 Kanto bosses in their authentic FireRed rooms.
import assert from 'node:assert/strict';
import {
  startServer, launchBrowser, bootGame, waitFor, getStatus, startBossBattle,
  forceWin, press, sleep, symbol, readGameStatus,
} from './lib.mjs';
import { readParty, ITEMS } from './party.mjs';

// Gen 3 FireRed character decode (uppercase A-Z + terminator 0xFF) for checking rivalName.
function decodeGen3Upper(bytes) {
  let out = '';
  for (const b of bytes) {
    if (b === 0xFF) break;
    if (b >= 0xBB && b <= 0xD4) out += String.fromCharCode(65 + (b - 0xBB));
    else out += `?(${b.toString(16)})`;
  }
  return out;
}

const EXPECTED_BOSSES = [
  {
    id: 'red', trainerId: 743, spawn: [9, 18], talk: [9, 12], rivalName: 'RED', mugshotTask: null,
    species: ['PIKACHU', 'ESPEON', 'SNORLAX', 'VENUSAUR', 'CHARIZARD', 'BLASTOISE'],
    items: ['LIGHT_BALL', 'TWISTED_SPOON', 'LEFTOVERS', 'MIRACLE_SEED', 'CHARCOAL', 'MYSTIC_WATER'],
  },
  {
    id: 'blue', trainerId: 744, spawn: [6, 13], talk: [6, 9], rivalName: 'BLUE', mugshotTask: 'Task_Blue',
    species: ['HERACROSS', 'ALAKAZAM', 'TYRANITAR', 'EXEGGUTOR', 'GYARADOS', 'CHARIZARD'],
    items: ['FOCUS_BAND', 'TWISTED_SPOON', 'HARD_STONE', 'MIRACLE_SEED', 'MYSTIC_WATER', 'SITRUS_BERRY'],
  },
  {
    id: 'lance', trainerId: 745, spawn: [6, 13], talk: [6, 9], rivalName: 'RED', mugshotTask: 'Task_Lance',
    species: ['GYARADOS', 'KINGDRA', 'CHARIZARD', 'AERODACTYL', 'DRAGONITE', 'DRAGONITE'],
    items: ['LEFTOVERS', 'MYSTIC_WATER', 'CHARCOAL', 'HARD_STONE', 'DRAGON_FANG', 'PERSIM_BERRY'],
  },
  {
    id: 'lorelei', trainerId: 746, spawn: [6, 10], talk: [6, 6], rivalName: 'RED', mugshotTask: 'Task_Lorelei',
    species: ['DEWGONG', 'CLOYSTER', 'SLOWBRO', 'PILOSWINE', 'JYNX', 'LAPRAS'],
    items: ['LEFTOVERS', 'NEVER_MELT_ICE', 'QUICK_CLAW', 'SOFT_SAND', 'TWISTED_SPOON', 'CHERI_BERRY'],
  },
  {
    id: 'bruno', trainerId: 747, spawn: [6, 10], talk: [6, 6], rivalName: 'RED', mugshotTask: 'Task_Bruno',
    species: ['STEELIX', 'HITMONCHAN', 'HITMONLEE', 'HITMONTOP', 'POLIWRATH', 'MACHAMP'],
    items: ['LEFTOVERS', 'BLACK_BELT', 'SCOPE_LENS', 'QUICK_CLAW', 'MYSTIC_WATER', 'PERSIM_BERRY'],
  },
  {
    id: 'agatha', trainerId: 748, spawn: [6, 10], talk: [6, 6], rivalName: 'RED', mugshotTask: 'Task_Agatha',
    species: ['GENGAR', 'CROBAT', 'MISDREAVUS', 'ARBOK', 'MUK', 'GENGAR'],
    items: ['SPELL_TAG', 'POISON_BARB', 'LEFTOVERS', 'QUICK_CLAW', 'LUM_BERRY', 'CHESTO_BERRY'],
  },
  {
    id: 'giovanni', trainerId: 749, spawn: [2, 7], talk: [2, 3], rivalName: 'RED', mugshotTask: null,
    species: ['DUGTRIO', 'PERSIAN', 'NIDOQUEEN', 'NIDOKING', 'KANGASKHAN', 'RHYDON'],
    items: ['SOFT_SAND', 'SILK_SCARF', 'POISON_BARB', 'SCOPE_LENS', 'LEFTOVERS', 'SITRUS_BERRY'],
  },
];

const MUGSHOT_TASKS = new Map(
  ['Task_Lorelei', 'Task_Bruno', 'Task_Agatha', 'Task_Lance', 'Task_Blue']
    .map((name) => [symbol(name) & ~1, name]),
);
const gTasksAddr = symbol('gTasks');

function activeMugshotTask(mem) {
  const tasks = mem.read(gTasksAddr, 16 * 40);
  for (let i = 0; i < 16; i++) {
    if (!tasks[i * 40 + 4]) continue;
    const name = MUGSHOT_TASKS.get(tasks.readUInt32LE(i * 40) & ~1);
    if (name) return name;
  }
  return null;
}

const filter = process.argv.slice(2);
const bossesToRun = filter.length ? EXPECTED_BOSSES.filter((b) => filter.includes(b.id)) : EXPECTED_BOSSES;

const server = await startServer();
const browser = await launchBrowser();

try {
  for (const boss of bossesToRun) {
    const page = await browser.newPage();
    const daily = boss.id === 'lance';
    await bootGame(page, server.url, { seed: 20261224, daily, wins: 2, battles: 3, bossId: boss.id });
    const start = await waitFor(page, (s) => s.inOverworld, { timeoutMs: 45000, what: `${boss.id} overworld` });
    assert.deepEqual([start.x, start.y], boss.spawn, `${boss.id}: unexpected spawn (${start.x},${start.y})`);

    // Check rivalName in SaveBlock1 (offset 0x3A4C in FireRed SaveBlock1).
    const sb1 = start.mem.read(symbol('gSaveBlock1Ptr'), 4).readUInt32LE(0);
    const rivalName = decodeGen3Upper(start.mem.read(sb1 + 0x3A4C, 8));
    assert.equal(rivalName, boss.rivalName, `${boss.id}: expected rivalName ${boss.rivalName}, got ${rivalName}`);

    const seenMugshots = new Set();
    await startBossBattle(page, boss.talk[0], boss.talk[1], {
      onWait: (status) => {
        const task = activeMugshotTask(status.mem);
        if (task) {
          seenMugshots.add(task);
          return false; // don't mash A during the mugshot animation
        }
      },
    });
    assert.deepEqual(
      [...seenMugshots],
      boss.mugshotTask ? [boss.mugshotTask] : [],
      `${boss.id}: unexpected battle transition mugshot ${JSON.stringify([...seenMugshots])}`,
    );
    const battle = await getStatus(page);
    assert.equal(battle.inBattle, true, `${boss.id}: expected battle active`);

    const opponentId = battle.mem.read(symbol('gTrainerBattleOpponent_A'), 2).readUInt16LE(0);
    assert.equal(opponentId, boss.trainerId, `${boss.id}: wrong trainer ID ${opponentId}`);

    const { party } = readParty(battle.mem, 'Enemy');
    assert.equal(party.filter(Boolean).length, 6, `${boss.id}: expected 6 enemy Pokemon`);
    assert.deepEqual(party.map((m) => m.speciesName), boss.species, `${boss.id}: wrong enemy species`);
    assert.deepEqual(party.map((m) => ITEMS.get(m.heldItem)), boss.items, `${boss.id}: wrong enemy items`);
    for (const mon of party) {
      assert.equal(mon.level, 100, `${boss.id} ${mon.speciesName}: level must be 100`);
      assert.deepEqual(mon.ivs, [31, 31, 31, 31, 31, 31], `${boss.id} ${mon.speciesName}: IVs must be 31`);
      const evSum = mon.evs.reduce((a, b) => a + b, 0);
      assert.equal(evSum, 508, `${boss.id} ${mon.speciesName}: EV sum must be 508 (got ${evSum})`);
      assert.equal(mon.moveNames.length, 4, `${boss.id} ${mon.speciesName}: must have 4 moves`);
    }

    // Verify full daily win flow on a non-Red boss (Lance).
    if (daily) {
      for (let i = 0; i < 4; i++) { await sleep(600); await press(page, 'a'); }
      await press(page, 'b');
      await sleep(400);
      await forceWin(page);
      const deadline = Date.now() + 90000;
      let endStatus = null;
      while (Date.now() < deadline) {
        for (let i = 0; i < 6; i++) { await press(page, 'a'); await sleep(250); }
        endStatus = readGameStatus((await getStatus(page)).mem);
        if (endStatus && endStatus.phase === 3) break;
      }
      assert.deepEqual(endStatus, { phase: 3, result: 1 }, 'lance daily win should reach FINISHED/WON');
    }

    console.log(`PASS boss ROM: ${boss.id} (trainer ${opponentId}, spawn ${boss.spawn.join(',')}, ${boss.species.join(', ')})`);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
