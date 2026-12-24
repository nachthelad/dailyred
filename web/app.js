// Website controller: the daily title card (RED, your stats, Play), the
// emulator, and the toolbar and touch controls. All game behaviour lives in the
// ROM; this file starts it with the day's seed, watches for the result, and
// keeps the stats (see daily.js).
import { Nostalgist } from './vendor/nostalgist.js';
import { loadGameFiles } from './game-files.js';
import { BOSS_IDS, injectConfig, practiceSeedFor } from './rom-config.js';
import { createGameLink, PHASE, RESULT } from './game-link.js';
import { t, getLanguage, setLanguage, applyLanguage } from './i18n.js';
import { setupPwa } from './pwa.js';
import {
  DAILY_LIVES, DEFAULT_BOSS, today, dailySeed, msUntilTomorrow, loadStats, loadAllStats,
  resultFor, livesRemaining, currentStreaks, markBattleStarted, recordResult,
  settleAllAbandonedGames,
} from './daily.js';

const $ = (id) => document.getElementById(id);
const app = document.querySelector('.app');
const screen = $('screen');
const ui = {
  language: $('language'),
  bossTabsRow: $('boss-tabs-row'),
  bossTabs: $('boss-tabs'),
  bossPrev: $('boss-prev'),
  bossNext: $('boss-next'),
  titleCard: $('title-card'),
  bossSprite: $('boss-sprite'),
  bossBadge: $('boss-badge'),
  play: $('play'),
  retry: $('retry'),
  sound: $('sound'),
  fullscreen: $('fullscreen'),
  wins: $('stat-wins'),
  losses: $('stat-losses'),
  winStreak: $('stat-win-streak'),
  dayStreak: $('stat-day-streak'),
  lives: $('lives'),
  livesHearts: $('lives-hearts'),
  livesLabel: $('lives-label'),
  choiceHeading: $('choice-heading'),
  choiceNote: $('choice-note'),
  played: $('played'),
  playedResult: $('played-result'),
  playedNext: $('played-next'),
  share: $('share'),
  copyLink: $('copy-link'),
  footerShare: $('footer-share'),
  toast: $('toast'),
  practiceNote: $('practice-note'),
  loadingText: $('loading-text'),
  loadingDetail: $('loading-detail'),
  meter: $('meter'),
  errorText: $('error-text'),
};

const BOSS_META = {
  red:      { nameKey: 'bossRed',      roleKey: 'roleRed',      sprite: 'game/red.png' },
  blue:     { nameKey: 'bossBlue',     roleKey: 'roleBlue',     sprite: 'game/blue.png' },
  lance:    { nameKey: 'bossLance',    roleKey: 'roleLance',    sprite: 'game/lance.png' },
  lorelei:  { nameKey: 'bossLorelei',  roleKey: 'roleLorelei',  sprite: 'game/lorelei.png' },
  bruno:    { nameKey: 'bossBruno',    roleKey: 'roleBruno',    sprite: 'game/bruno.png' },
  agatha:   { nameKey: 'bossAgatha',   roleKey: 'roleAgatha',   sprite: 'game/agatha.png' },
  giovanni: { nameKey: 'bossGiovanni', roleKey: 'roleGiovanni', sprite: 'game/giovanni.png' },
};

// sessionStorage can throw when storage is blocked; the site works without it.
const session = {
  get(key) { try { return sessionStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { sessionStorage.setItem(key, value); } catch { /* not remembered */ } },
};

// Custom practice seeds are restricted to local development, never public hosts.
const pageUrl = new URL(location.href);
const practiceSeed = practiceSeedFor(pageUrl);
let urlChanged = false;
if (!['localhost', '127.0.0.1', '[::1]'].includes(pageUrl.hostname) && pageUrl.searchParams.has('seed')) {
  pageUrl.searchParams.delete('seed');
  urlChanged = true;
}
const rawBossParam = pageUrl.searchParams.get('boss');
const normalizedBoss = rawBossParam ? rawBossParam.trim().toLowerCase() : DEFAULT_BOSS;
let activeBoss = BOSS_IDS.includes(normalizedBoss) ? normalizedBoss : DEFAULT_BOSS;
if (rawBossParam !== null && (!BOSS_IDS.includes(normalizedBoss) || activeBoss === DEFAULT_BOSS)) {
  pageUrl.searchParams.delete('boss');
  urlChanged = true;
} else if (rawBossParam !== null && rawBossParam !== activeBoss) {
  pageUrl.searchParams.set('boss', activeBoss);
  urlChanged = true;
}
if (urlChanged) history.replaceState(null, '', pageUrl);

let allStats = settleAllAbandonedGames(loadAllStats(BOSS_IDS));
let stats = allStats[activeBoss];
let emu = null;
let readGame = null;
let pollTimer = null;
let runDate = null;
let runBoss = activeBoss;
let runMode = 'random';
let battleSeen = false;
let resultRecorded = false;
let muted = session.get('dailyred-muted') === '1';
let starting = false;
let titleDate = null;
let teamMode = 'random';
const pwa = setupPwa();

const GBA_WIDTH = 240;
const GBA_HEIGHT = 160;
const MODE_I18N = {
  random: 'modeRandom', fire: 'modeFire', water: 'modeWater', grass: 'modeGrass',
  fighting: 'modeFighting', electric: 'modeElectric', rock: 'modeRock',
  blue: 'trainerBlue', blaine: 'trainerBlaine', giovanni: 'trainerGiovanni', lance: 'trainerLance',
  steven: 'trainerSteven', wallace: 'trainerWallace', sidney: 'trainerSidney', drake: 'trainerDrake',
};

function syncCanvasScale() {
  const canvas = screen.querySelector('.game-canvas');
  if (!canvas) return;
  const { width, height } = screen.getBoundingClientRect();
  if (!width || !height) return;
  canvas.style.transform = `scale(${width / GBA_WIDTH}, ${height / GBA_HEIGHT})`;
}
function syncBossScrollControls() {
  const tabs = ui.bossTabs;
  const maxScroll = Math.max(0, tabs.scrollWidth - tabs.clientWidth);
  const overflow = maxScroll > 2;
  const canLeft = overflow && tabs.scrollLeft > 2;
  const canRight = overflow && tabs.scrollLeft < maxScroll - 2;
  const locked = app.dataset.state === 'loading' || app.dataset.state === 'playing';
  ui.bossTabsRow.dataset.overflow = String(overflow);
  ui.bossTabsRow.dataset.canLeft = String(canLeft);
  ui.bossTabsRow.dataset.canRight = String(canRight);
  ui.bossPrev.disabled = locked || !canLeft;
  ui.bossNext.disabled = locked || !canRight;
}

if (typeof ResizeObserver === 'function') {
  new ResizeObserver(syncCanvasScale).observe(screen);
  new ResizeObserver(syncBossScrollControls).observe(ui.bossTabs);
}

// RetroArch opens a Web Audio context for each emulator and never closes it,
// so a restart would leave one running (and browsers cap how many a page can
// have). Track the contexts the emulator creates and close them on exit.
const audioContexts = [];
const NativeAudioContext = window.AudioContext;
if (NativeAudioContext) {
  window.AudioContext = class extends NativeAudioContext {
    constructor(...args) {
      super(...args);
      audioContexts.push(this);
    }
  };
}

function setState(state) {
  app.dataset.state = state;
  const locked = state === 'loading' || state === 'playing';
  showFullscreen();
  for (const button of ui.language.querySelectorAll('button')) button.disabled = locked;
  for (const tab of ui.bossTabs.querySelectorAll('.boss-tab')) tab.disabled = locked;
  syncBossScrollControls();
  if (state === 'title' || state === 'error') pwa.applyPendingUpdate();
}

// --- Title card & rival tabs -----------------------------------------------------

function syncBossUrl(bossId) {
  const url = new URL(location.href);
  if (bossId === DEFAULT_BOSS) url.searchParams.delete('boss');
  else url.searchParams.set('boss', bossId);
  history.replaceState(null, '', url);
}

function renderBossTabs(date) {
  for (const tab of ui.bossTabs.querySelectorAll('.boss-tab')) {
    const bossId = tab.dataset.boss;
    const bossStats = allStats[bossId];
    const bossName = t(BOSS_META[bossId].nameKey);
    const result = practiceSeed ? null : resultFor(bossStats, date);
    const status = result || 'open';
    tab.setAttribute('aria-selected', String(bossId === activeBoss));
    tab.dataset.daily = status;
    const glyph = tab.querySelector('.boss-tab-status');
    glyph.textContent = status === 'won' ? '✓' : status === 'lost' ? '×' : '';
    if (status === 'won') tab.setAttribute('aria-label', t('tabStatusWon', { boss: bossName }));
    else if (status === 'lost') tab.setAttribute('aria-label', t('tabStatusLost', { boss: bossName }));
    else tab.removeAttribute('aria-label');
  }
  syncBossScrollControls();
}

function renderTitle() {
  titleDate = today();
  allStats = loadAllStats(BOSS_IDS);
  stats = allStats[activeBoss];
  const meta = BOSS_META[activeBoss];
  const bossName = t(meta.nameKey);
  const bossUpper = bossName.toUpperCase();

  ui.titleCard.dataset.boss = activeBoss;
  if (ui.bossSprite.getAttribute('src') !== meta.sprite) ui.bossSprite.src = meta.sprite;
  ui.bossSprite.alt = bossUpper;
  ui.bossBadge.textContent = t(meta.roleKey);

  const { winStreak, dayStreak } = currentStreaks(stats, titleDate);
  ui.wins.textContent = stats.wins;
  ui.losses.textContent = stats.losses;
  ui.winStreak.textContent = winStreak;
  ui.dayStreak.textContent = dayStreak;

  const result = practiceSeed ? null : resultFor(stats, titleDate);
  const lives = practiceSeed ? DAILY_LIVES : livesRemaining(stats, titleDate);
  ui.play.hidden = Boolean(result);
  ui.played.hidden = !result;
  ui.lives.hidden = Boolean(practiceSeed || result);
  ui.practiceNote.hidden = !practiceSeed;
  if (!ui.lives.hidden) {
    ui.livesHearts.replaceChildren(...Array.from({ length: DAILY_LIVES }, (_, i) => {
      const heart = document.createElement('span');
      heart.className = 'lives-heart';
      heart.dataset.filled = String(i < lives);
      heart.textContent = '♥';
      return heart;
    }));
    ui.livesLabel.textContent = t(lives === 1 ? 'lifeLabel' : 'livesLabel', { lives, total: DAILY_LIVES });
  }
  ui.choiceHeading.textContent = activeBoss === DEFAULT_BOSS
    ? t('chooseTeam')
    : t('chooseTeamBoss', { boss: bossName });
  ui.choiceNote.textContent = !practiceSeed && lives < DAILY_LIVES
    ? t('choiceNoteLeft', { lives, total: DAILY_LIVES, boss: bossName })
    : t('choiceNote');
  if (result) {
    ui.playedResult.textContent = activeBoss === DEFAULT_BOSS
      ? t(result === 'won' ? 'won' : 'lost')
      : t(result === 'won' ? 'wonBoss' : 'lostBoss', { boss: bossName, bossUpper });
    ui.share.textContent = t('share');
  }
  renderBossTabs(titleDate);
  updateCountdown();
}

function formatTime(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`;
}

function updateCountdown() {
  // At midnight a new battle unlocks: redraw the card.
  if (titleDate !== today()) {
    renderTitle();
    return;
  }
  if (!ui.played.hidden) ui.playedNext.textContent = t('next', { time: formatTime(msUntilTomorrow()) });
}
setInterval(() => {
  if (app.dataset.state === 'title') updateCountdown();
}, 1000);

// --- Running the game --------------------------------------------------------------

const megabytes = (n) => (n / 1048576).toFixed(1);

function checkBrowser() {
  if (typeof WebAssembly !== 'object' || typeof DecompressionStream !== 'function') {
    throw new Error(t('browser'));
  }
}

function stopEmulator() {
  clearInterval(pollTimer);
  pollTimer = null;
  readGame = null;
  if (emu) {
    try {
      emu.exit();
    } catch (err) {
      console.warn('Emulator exit failed', err);
    }
    emu = null;
  }
  for (const ctx of audioContexts.splice(0)) ctx.close().catch(() => {});
}

async function startRun() {
  if (starting) return;
  starting = true;
  try {
    checkBrowser();
    stopEmulator();
    setState('loading');
    ui.loadingText.textContent = t('downloading');
    ui.loadingDetail.textContent = '';
    const files = await loadGameFiles((loaded, total) => {
      ui.meter.style.width = total ? `${Math.min(100, (loaded / total) * 100)}%` : '50%';
      ui.loadingDetail.textContent = total ? t('progress', { loaded: megabytes(loaded), total: megabytes(total) }) : `${megabytes(loaded)} MB`;
    }, getLanguage());

    runDate = today();
    runBoss = activeBoss;
    runMode = teamMode;
    stats = loadStats(runBoss); // another tab may have played meanwhile
    allStats[runBoss] = stats;
    if (!practiceSeed && resultFor(stats, runDate)) {
      renderTitle();
      setState('title');
      return;
    }
    const seed = practiceSeed ?? dailySeed(runDate, runBoss);
    const livesLeft = practiceSeed ? 1 : livesRemaining(stats, runDate);
    const rom = practiceSeed
      ? injectConfig(files.rom, { seed, teamMode: runMode, bossId: runBoss })
      : injectConfig(files.rom, { seed, teamMode: runMode, wins: stats.wins, battles: stats.wins + stats.losses, daily: true, livesLeft, bossId: runBoss });

    ui.loadingText.textContent = t('starting');
    ui.loadingDetail.textContent = '';
    ui.meter.style.width = '100%';

    const canvas = document.createElement('canvas');
    canvas.className = 'game-canvas';
    screen.prepend(canvas);
    syncCanvasScale();
    emu = await Nostalgist.launch({
      core: 'mgba',
      element: canvas,
      size: { width: GBA_WIDTH, height: GBA_HEIGHT }, // native GBA size; GPU scales via CSS transform
      rom: { fileName: 'dailyred.gba', fileContent: new Blob([rom]) },
      resolveCoreJs: () => files.coreJs,
      resolveCoreWasm: () => files.coreWasm,
      retroarchConfig: {
        audio_mute_enable: muted,
        audio_latency: 96,
        video_smooth: false,
        video_vsync: true,
        // The site never makes save states itself; uncompressed ones let the
        // debugging tools in tests/ read the game's RAM.
        savestate_file_compression: false,
        savestate_thumbnail_enable: false,
      },
    });
    syncCanvasScale();

    readGame = createGameLink(emu, seed);
    battleSeen = false;
    resultRecorded = false;
    pollTimer = setInterval(watchGame, 500);
    setState('playing');
  } catch (err) {
    console.error(err);
    stopEmulator();
    // fetch() rejects with a TypeError when the network itself fails.
    const hint = err instanceof TypeError ? t('connection') : '';
    ui.errorText.textContent = `${err?.localized || (getLanguage() === 'en' ? err?.message : t('startupError')) || t('startupError')}${hint}`;
    setState('error');
  } finally {
    starting = false;
  }
}

// Follows the daily battle: once it starts the day counts as played, the
// result goes into the stats as soon as it's known, and when the game has
// finished its closing messages we go back to the title card.
function watchGame() {
  let status;
  try {
    status = readGame?.();
  } catch {
    return;
  }
  if (!status || practiceSeed) return;
  if (status.phase >= PHASE.BATTLE) {
    battleSeen = true;
    if (!resultRecorded) markBattleStarted(stats, runDate, runMode);
  } else if (battleSeen && status.result === RESULT.NONE && !resultRecorded) {
    // The game restarted mid-battle: that costs a life, like leaving the page.
    resultRecorded = true;
    recordResult(stats, runDate, false, undefined, runMode);
    endDailyGame(0);
    return;
  }
  if (status.result !== RESULT.NONE && !resultRecorded) {
    resultRecorded = true;
    recordResult(stats, runDate, status.result === RESULT.WON, undefined, runMode);
  }
  if (status.phase === PHASE.FINISHED) endDailyGame(1000);
}

function endDailyGame(delayMs) {
  clearInterval(pollTimer);
  pollTimer = null;
  setTimeout(() => {
    stopEmulator();
    renderTitle();
    setState('title');
  }, delayMs);
}

// --- Toolbar ---------------------------------------------------------------------

// Buttons keep focus after a click, and Enter is the game's Start button, so
// hand focus back to the page to avoid triggering the button again.
function onClick(button, handler) {
  button.addEventListener('click', () => {
    button.blur();
    handler();
  });
}

onClick(ui.play, () => {
  renderTitle();
  if (!practiceSeed && resultFor(stats, today())) return;
  $('team-choice').reset();
  teamMode = 'random';
  setState('choosing');
  $('choice-heading').focus();
});
$('team-choice').addEventListener('submit', event => {
  event.preventDefault();
  if (app.dataset.state !== 'choosing' || starting) return;
  teamMode = new FormData($('team-choice')).get('teamMode');
  document.activeElement?.blur();
  startRun();
});
onClick($('choice-back'), () => {
  renderTitle();
  setState('title');
  if (!ui.play.hidden) ui.play.focus();
});
ui.bossTabs.addEventListener('click', (event) => {
  const tab = event.target.closest('.boss-tab');
  if (!tab || tab.disabled || starting || emu) return;
  const nextBoss = tab.dataset.boss;
  if (!BOSS_IDS.includes(nextBoss) || nextBoss === activeBoss) return;
  activeBoss = nextBoss;
  syncBossUrl(activeBoss);
  tab.blur();
  tab.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
  renderTitle();
  if (app.dataset.state === 'choosing') {
    if (!practiceSeed && resultFor(stats, today())) setState('title');
  } else if (app.dataset.state === 'error') {
    setState('title');
  }
});
ui.bossTabs.addEventListener('scroll', syncBossScrollControls, { passive: true });
onClick(ui.bossPrev, () => {
  const step = Math.max(140, Math.round(ui.bossTabs.clientWidth * 0.75));
  ui.bossTabs.scrollBy({ left: -step, behavior: 'smooth' });
});
onClick(ui.bossNext, () => {
  const step = Math.max(140, Math.round(ui.bossTabs.clientWidth * 0.75));
  ui.bossTabs.scrollBy({ left: step, behavior: 'smooth' });
});
$('team-choice').addEventListener('keydown', event => {
  if (event.key === 'Escape') { event.preventDefault(); $('choice-back').click(); }
});
onClick(ui.retry, startRun);

let toastTimer = null;
function showToast(message) {
  clearTimeout(toastTimer);
  ui.toast.textContent = message;
  ui.toast.hidden = false;
  toastTimer = setTimeout(() => { ui.toast.hidden = true; }, 3000);
}

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    try { await navigator.clipboard.writeText(text); return true; } catch {}
  }
  const input = document.createElement('textarea');
  input.value = text;
  input.setAttribute('readonly', '');
  input.style.position = 'fixed';
  input.style.opacity = '0';
  document.body.append(input);
  input.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch {}
  input.remove();
  return ok;
}

const shareUrl = () => (activeBoss === DEFAULT_BOSS ? `${location.origin}/` : `${location.origin}/?boss=${activeBoss}`);

onClick(ui.copyLink, async () => {
  await copyText(shareUrl());
  showToast(t('linkCopied'));
});

onClick(ui.footerShare, async () => {
  const url = shareUrl();
  await copyText(url);
  showToast(t('linkCopied'));
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    navigator.share({ title: 'Daily Red', text: t('description'), url }).catch(() => {});
  }
});

onClick(ui.share, async () => {
  stats = loadStats(activeBoss);
  allStats[activeBoss] = stats;
  const date = titleDate || today();
  const result = resultFor(stats, date);
  if (!result) return;
  const used = Math.max(1, Math.min(DAILY_LIVES, Number(stats.attemptsUsed) || (result === 'won' ? 1 : DAILY_LIVES)));
  const remaining = result === 'won' ? DAILY_LIVES - used + 1 : 0;
  const hearts = '❤️'.repeat(remaining) + '🖤'.repeat(DAILY_LIVES - remaining);
  const modeKey = MODE_I18N[stats.lastMode] || null;
  const { winStreak } = currentStreaks(stats, date);
  const bossName = t(BOSS_META[activeBoss].nameKey);
  const bossUpper = bossName.toUpperCase();
  const template = activeBoss === DEFAULT_BOSS
    ? (result === 'won' ? (modeKey ? 'shareWin' : 'shareWinNoMode') : 'shareLoss')
    : (result === 'won' ? (modeKey ? 'shareBossWin' : 'shareBossWinNoMode') : 'shareBossLoss');
  const text = t(template, {
    date,
    boss: bossName,
    bossUpper,
    hearts,
    used,
    total: DAILY_LIVES,
    mode: modeKey ? t(modeKey) : '',
    streak: winStreak,
    url: shareUrl(),
  });
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ title: 'Daily Red', text });
      return;
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
  }
  if (await copyText(text)) {
    ui.share.textContent = t('shared');
    setTimeout(() => { if (!ui.played.hidden) ui.share.textContent = t('share'); }, 2000);
  }
});

onClick(ui.sound, () => {
  emu?.sendCommand('MUTE');
  muted = !muted;
  session.set('dailyred-muted', muted ? '1' : '0');
  showMuted();
});

function showMuted() {
  const label = t(muted ? 'soundOn' : 'soundOff');
  ui.sound.setAttribute('aria-label', label);
  ui.sound.title = label;
  ui.sound.setAttribute('aria-pressed', String(muted));
}

onClick(ui.fullscreen, () => {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else $('console').requestFullscreen().catch(() => {});
});

function showFullscreen() {
  ui.fullscreen.textContent = t(document.fullscreenElement ? 'exitFullScreen' : 'fullScreen');
  ui.fullscreen.disabled = !document.fullscreenEnabled && !document.fullscreenElement;
}
document.addEventListener('fullscreenchange', () => {
  releaseAllButtons();
  showFullscreen();
  syncCanvasScale();
  // Keep RetroArch's WebGL buffer at native GBA size so fullscreen stays 60 FPS.
  requestAnimationFrame(() => {
    syncCanvasScale();
    emu?.resize({ width: GBA_WIDTH, height: GBA_HEIGHT });
  });
});

// Don't let arrow keys and space scroll the page while playing.
window.addEventListener('keydown', (event) => {
  if (app.dataset.state === 'playing' && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
    event.preventDefault();
  }
});

// Pause when the tab is hidden.
document.addEventListener('visibilitychange', () => {
  releaseAllButtons();
  if (!emu) return;
  if (document.hidden) emu.pause();
  else emu.resume();
});
window.addEventListener('blur', releaseAllButtons);

// Browsers start audio suspended unless it begins during a click; the
// emulator starts after the download, so resume it on the next interaction.
function resumeAudio() {
  for (const ctx of audioContexts) {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }
}
window.addEventListener('pointerdown', resumeAudio);
window.addEventListener('keydown', resumeAudio);

// --- Touch controls ------------------------------------------------------------

const pad = document.querySelector('.pad');
pad?.addEventListener('contextmenu', (event) => event.preventDefault());

const activeButtons = new Map(); // button element -> Set of active pointerIds

for (const button of document.querySelectorAll('[data-button]')) {
  const pointers = new Set();
  activeButtons.set(button, pointers);
  const releasePointer = (pointerId) => {
    if (!pointers.delete(pointerId)) return;
    if (pointers.size === 0 && button.classList.contains('is-down')) {
      button.classList.remove('is-down');
      emu?.pressUp(button.dataset.button);
    }
  };
  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    try { button.setPointerCapture(event.pointerId); } catch {}
    const wasEmpty = pointers.size === 0;
    pointers.add(event.pointerId);
    if (wasEmpty) {
      button.classList.add('is-down');
      emu?.pressDown(button.dataset.button);
    }
  });
  button.addEventListener('pointerup', (event) => releasePointer(event.pointerId));
  button.addEventListener('pointercancel', (event) => releasePointer(event.pointerId));
  button.addEventListener('lostpointercapture', (event) => releasePointer(event.pointerId));
}

// The d-pad follows the finger, so sliding from one direction to another works.
const dpad = document.querySelector('.dpad');
let heldDirection = null;
let dpadPointerId = null;

function setDirection(next) {
  if (next === heldDirection) return;
  if (heldDirection) emu?.pressUp(heldDirection);
  if (next) emu?.pressDown(next);
  heldDirection = next;
  dpad.dataset.dir = next ?? '';
}

function directionAt(event) {
  const box = dpad.getBoundingClientRect();
  const dx = event.clientX - (box.left + box.width / 2);
  const dy = event.clientY - (box.top + box.height / 2);
  if (Math.hypot(dx, dy) < box.width * 0.12) return null;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
}

dpad.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  dpadPointerId = event.pointerId;
  try { dpad.setPointerCapture(event.pointerId); } catch {}
  setDirection(directionAt(event));
});
dpad.addEventListener('pointermove', (event) => {
  if (event.pointerId === dpadPointerId) setDirection(directionAt(event));
});
const releaseDpad = (event) => {
  if (event.pointerId !== dpadPointerId) return;
  dpadPointerId = null;
  setDirection(null);
};
dpad.addEventListener('pointerup', releaseDpad);
dpad.addEventListener('pointercancel', releaseDpad);
dpad.addEventListener('lostpointercapture', releaseDpad);

function releaseAllButtons() {
  dpadPointerId = null;
  setDirection(null);
  for (const [button, pointers] of activeButtons) {
    pointers.clear();
    if (button.classList.contains('is-down')) {
      button.classList.remove('is-down');
      emu?.pressUp(button.dataset.button);
    }
  }
}

// For debugging from the console and for the automated tests.
window.dailyRed = {
  get emulator() { return emu; },
  get boss() { return activeBoss; },
  get stats() { return { ...stats }; },
  get allStats() { return Object.fromEntries(BOSS_IDS.map((b) => [b, { ...allStats[b] }])); },
};

applyLanguage();
ui.copyLink.title = t('copyLink');
ui.language.addEventListener('click', (event) => {
  const button = event.target.closest('[data-language]');
  if (!button || starting || emu) return;
  setLanguage(button.dataset.language);
  ui.copyLink.title = t('copyLink');
  button.blur();
  renderTitle();
  showMuted();
  showFullscreen();
  pwa.refresh();
});
renderTitle();
setState('title');
syncBossScrollControls();
ui.bossTabs.querySelector(`.boss-tab[data-boss="${activeBoss}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
showMuted();
ui.fullscreen.hidden = !document.fullscreenEnabled; // e.g. iPhone Safari
