// Headless browser UI verification for the 7-boss rival tabs, themes, deep links,
// independent per-boss daily status badges, abandoned non-Red settlement, and midnight rollover.
import assert from 'node:assert/strict';
import { startServer, launchBrowser } from './lib.mjs';

const BOSSES = ['red', 'blue', 'lance', 'lorelei', 'bruno', 'agatha', 'giovanni'];

const server = await startServer();
const browser = await launchBrowser();

try {
  // 1. Desktop & mobile overflow + tab switching + sprite loading + URL sync
  for (const vp of [{ width: 1280, height: 800 }, { width: 390, height: 844 }, { width: 320, height: 568 }]) {
    const context = await browser.newContext({ viewport: vp });
    const page = await context.newPage();
    await page.goto(`${server.url}/?lang=es`);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    assert.equal(overflow, false, `horizontal overflow at ${vp.width}x${vp.height}`);

    const tabCount = await page.locator('#boss-tabs .boss-tab').count();
    assert.equal(tabCount, 7, 'expected 7 boss tabs');
    assert.equal(await page.textContent('#rivals-heading'), 'Rivales', 'Rivals heading visible');

    // Controls (.guide) must appear before the Kanto challenge brief (.brief).
    const controlsBeforeBrief = await page.evaluate(() => {
      const guide = document.querySelector('.guide');
      const brief = document.querySelector('.brief');
      return Boolean(guide && brief && (guide.compareDocumentPosition(brief) & Node.DOCUMENT_POSITION_FOLLOWING));
    });
    assert.equal(controlsBeforeBrief, true, 'controls section must appear before Kanto challenge brief');

    // On narrow mobile screens, scroll arrows appear and scroll the rival tabs smoothly.
    if (vp.width <= 390) {
      const initialRow = await page.evaluate(() => ({
        overflow: document.getElementById('boss-tabs-row').dataset.overflow,
        nextVisible: getComputedStyle(document.getElementById('boss-next')).display !== 'none',
        nextDisabled: document.getElementById('boss-next').disabled,
        prevDisabled: document.getElementById('boss-prev').disabled,
      }));
      assert.deepEqual(initialRow, { overflow: 'true', nextVisible: true, nextDisabled: false, prevDisabled: true });
      await page.click('#boss-next');
      await page.waitForFunction(() => document.getElementById('boss-tabs').scrollLeft > 0);
      await page.click('#boss-prev');
      await page.waitForFunction(() => document.getElementById('boss-tabs').scrollLeft === 0);
    }

    for (const boss of BOSSES) {
      await page.click(`.boss-tab[data-boss="${boss}"]`);
      const state = await page.evaluate(async () => {
        const img = document.getElementById('boss-sprite');
        if (!img.complete) await new Promise((r) => { img.onload = r; img.onerror = r; });
        return {
          boss: document.getElementById('title-card').dataset.boss,
          src: img.getAttribute('src'),
          naturalWidth: img.naturalWidth,
          badge: document.getElementById('boss-badge').textContent,
          url: location.search,
          selected: document.querySelector('.boss-tab[aria-selected="true"]')?.dataset.boss,
        };
      });
      assert.equal(state.boss, boss);
      assert.equal(state.selected, boss);
      assert.equal(state.src, `game/${boss}.png`);
      assert.equal(state.naturalWidth, 64, `${boss} sprite failed to load`);
      assert.ok(state.badge.toUpperCase().includes(boss.toUpperCase()), `badge missing ${boss}: ${state.badge}`);
      if (boss === 'red') assert.equal(state.url.includes('boss='), false);
      else assert.equal(new URLSearchParams(state.url).get('boss'), boss);
    }

    // Verify Play opens team choice mentioning active boss (Giovanni)
    await page.click('#play');
    const heading = await page.textContent('#choice-heading');
    assert.ok(heading.includes('Giovanni'), `expected Giovanni in choice heading, got: ${heading}`);
    await page.click('#choice-back');
    await context.close();
  }

  // 2. Deep link (?boss=giovanni), mixed case (?boss=LANCE), invalid (?boss=mewtwo)
  {
    const page = await browser.newPage();
    await page.goto(`${server.url}/?boss=giovanni&lang=en`);
    assert.equal(await page.evaluate(() => document.getElementById('title-card').dataset.boss), 'giovanni');

    await page.goto(`${server.url}/?boss=LANCE&lang=en`);
    assert.equal(await page.evaluate(() => document.getElementById('title-card').dataset.boss), 'lance');
    assert.equal(new URL(page.url()).searchParams.get('boss'), 'lance');

    await page.goto(`${server.url}/?boss=mewtwo&lang=en`);
    assert.equal(await page.evaluate(() => document.getElementById('title-card').dataset.boss), 'red');
    assert.equal(new URL(page.url()).searchParams.has('boss'), false);
    await page.close();
  }

  // 3. Independent daily badges, abandoned non-Red settlement on /, and midnight rollover
  {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.clock.install({ time: new Date('2026-12-25T23:59:58') });
    await page.addInitScript(() => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('dailyred-stats-bosses', JSON.stringify({
        lance: {
          wins: 1, losses: 0, winStreak: 1, dayStreak: 1,
          lastPlayed: '2026-12-25', lastResult: 'won', lastMode: 'random', lastRevision: 0,
          pending: null, pendingMode: null, pendingRevision: 0,
          attemptsDate: '2026-12-25', attemptsUsed: 1, attemptsRevision: 0,
        },
        blue: {
          wins: 0, losses: 0, winStreak: 0, dayStreak: 0,
          lastPlayed: null, lastResult: null, lastMode: null, lastRevision: 0,
          pending: '2026-12-25', pendingMode: 'water', pendingRevision: 0,
          attemptsDate: '2026-12-25', attemptsUsed: 0, attemptsRevision: 0,
        },
        bruno: {
          wins: 0, losses: 1, winStreak: 0, dayStreak: 1,
          lastPlayed: '2026-12-25', lastResult: 'lost', lastMode: 'fire', lastRevision: 0,
          pending: null, pendingMode: null, pendingRevision: 0,
          attemptsDate: '2026-12-25', attemptsUsed: 3, attemptsRevision: 0,
        },
      }));
    });

    await page.goto(`${server.url}/?lang=en`);

    // On Red tab: Red untouched (open, 3 lives), Lance marked won, Bruno marked lost,
    // and Blue's pending battle settled to 2/3 lives!
    const snapshot = await page.evaluate(() => ({
      redDaily: document.querySelector('.boss-tab[data-boss="red"]').dataset.daily,
      lanceDaily: document.querySelector('.boss-tab[data-boss="lance"]').dataset.daily,
      brunoDaily: document.querySelector('.boss-tab[data-boss="bruno"]').dataset.daily,
      blueDaily: document.querySelector('.boss-tab[data-boss="blue"]').dataset.daily,
      redLives: document.getElementById('lives-label').textContent,
    }));
    assert.equal(snapshot.redDaily, 'open');
    assert.equal(snapshot.lanceDaily, 'won');
    assert.equal(snapshot.brunoDaily, 'lost');
    assert.equal(snapshot.blueDaily, 'open');
    assert.equal(snapshot.redLives, '3/3 lives today');

    await page.click('.boss-tab[data-boss="blue"]');
    assert.equal(await page.textContent('#lives-label'), '2/3 lives today');

    await page.click('.boss-tab[data-boss="lance"]');
    assert.equal(await page.textContent('#played-result'), 'You beat LANCE today!');

    // Advance past midnight: all badges reset to open and Lance reopens with 3/3 lives!
    await page.clock.fastForward(4000);
    const afterMidnight = await page.evaluate(() => ({
      lanceDaily: document.querySelector('.boss-tab[data-boss="lance"]').dataset.daily,
      brunoDaily: document.querySelector('.boss-tab[data-boss="bruno"]').dataset.daily,
      lanceLives: document.getElementById('lives-label').textContent,
      playVisible: !document.getElementById('play').hidden,
    }));
    assert.equal(afterMidnight.lanceDaily, 'open');
    assert.equal(afterMidnight.brunoDaily, 'open');
    assert.equal(afterMidnight.lanceLives, '3/3 lives today');
    assert.equal(afterMidnight.playVisible, true);

    await context.close();
  }

  console.log('PASS multi-boss UI checks (tabs, sprites, deep links, settlement, midnight rollover, mobile)');
} finally {
  await browser.close();
  server.close();
}
