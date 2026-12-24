// Website controller: the daily title card (RED, your stats, Play), the
// emulator, and the toolbar and touch controls. All game behaviour lives in the
// ROM; this file starts it with the day's seed, watches for the result, and
// keeps the stats (see daily.js).
import { Nostalgist } from './vendor/nostalgist.js';
import { loadGameFiles } from './game-files.js';
import { injectConfig, practiceSeedFor } from './rom-config.js';
import { createGameLink, PHASE, RESULT } from './game-link.js';
import { t, getLanguage, setLanguage, applyLanguage } from './i18n.js';
import { setupPwa } from './pwa.js';
import {
  DAILY_LIVES, today, dailySeed, msUntilTomorrow, loadStats, resultFor, livesRemaining,
  currentStreaks, markBattleStarted, recordResult, settleAbandonedGame,
} from './daily.js';

const $ = (id) => document.getElementById(id);
const app = document.querySelector('.app');
const screen = $('screen');
const ui = {
  language: $('language'),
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
  choiceNote: $('choice-note'),
  played: $('played'),
  playedResult: $('played-result'),
  playedNext: $('played-next'),
  practiceNote: $('practice-note'),
  loadingText: $('loading-text'),
  loadingDetail: $('loading-detail'),
  meter: $('meter'),
  errorText: $('error-text'),
};

// sessionStorage can throw when storage is blocked; the site works without it.
const session = {
  get(key) { try { return sessionStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { sessionStorage.setItem(key, value); } catch { /* not remembered */ } },
};

// Custom practice seeds are restricted to local development, never public hosts.
const pageUrl = new URL(location.href);
const practiceSeed = practiceSeedFor(pageUrl);
if (!['localhost', '127.0.0.1', '[::1]'].includes(pageUrl.hostname) && pageUrl.searchParams.has('seed')) {
  pageUrl.searchParams.delete('seed');
  history.replaceState(null, '', pageUrl);
}

let stats = settleAbandonedGame(loadStats());
let emu = null;
let readGame = null;
let pollTimer = null;
let runDate = null;
let battleSeen = false;
let resultRecorded = false;
let muted = session.get('dailyred-muted') === '1';
let starting = false;
let titleDate = null;
let teamMode = 'random';
const pwa = setupPwa();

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
  const playing = state === 'playing';
  showFullscreen();
  for (const button of ui.language.querySelectorAll('button')) button.disabled = state === 'loading' || playing;
  if (state === 'title' || state === 'error') pwa.applyPendingUpdate();
}

// --- Title card ------------------------------------------------------------------

function renderTitle() {
  titleDate = today();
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
  ui.choiceNote.textContent = !practiceSeed && lives < DAILY_LIVES
    ? t('choiceNoteLeft', { lives, total: DAILY_LIVES })
    : t('choiceNote');
  if (result) ui.playedResult.textContent = t(result === 'won' ? 'won' : 'lost');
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
    stats = loadStats(); // another tab may have played meanwhile
    if (!practiceSeed && resultFor(stats, runDate)) {
      renderTitle();
      setState('title');
      return;
    }
    const seed = practiceSeed ?? dailySeed(runDate);
    const livesLeft = practiceSeed ? 1 : livesRemaining(stats, runDate);
    const rom = practiceSeed
      ? injectConfig(files.rom, { seed, teamMode })
      : injectConfig(files.rom, { seed, teamMode, wins: stats.wins, battles: stats.wins + stats.losses, daily: true, livesLeft });

    ui.loadingText.textContent = t('starting');
    ui.loadingDetail.textContent = '';
    ui.meter.style.width = '100%';

    const canvas = document.createElement('canvas');
    canvas.className = 'game-canvas';
    screen.prepend(canvas);
    emu = await Nostalgist.launch({
      core: 'mgba',
      element: canvas,
      size: { width: 720, height: 480 }, // render at 3x; CSS scales it to fit
      rom: { fileName: 'dailyred.gba', fileContent: new Blob([rom]) },
      resolveCoreJs: () => files.coreJs,
      resolveCoreWasm: () => files.coreWasm,
      retroarchConfig: {
        audio_mute_enable: muted,
        // The site never makes save states itself; uncompressed ones let the
        // debugging tools in tests/ read the game's RAM.
        savestate_file_compression: false,
        savestate_thumbnail_enable: false,
      },
    });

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
    if (!resultRecorded) markBattleStarted(stats, runDate);
  } else if (battleSeen && status.result === RESULT.NONE && !resultRecorded) {
    // The game restarted mid-battle: that costs a life, like leaving the page.
    resultRecorded = true;
    recordResult(stats, runDate, false);
    endDailyGame(0);
    return;
  }
  if (status.result !== RESULT.NONE && !resultRecorded) {
    resultRecorded = true;
    recordResult(stats, runDate, status.result === RESULT.WON);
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
  stats = loadStats();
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
  stats = loadStats();
  renderTitle();
  setState('title');
  if (!ui.play.hidden) ui.play.focus();
});
$('team-choice').addEventListener('keydown', event => {
  if (event.key === 'Escape') { event.preventDefault(); $('choice-back').click(); }
});
onClick(ui.retry, startRun);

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
document.addEventListener('fullscreenchange', showFullscreen);

// Don't let arrow keys and space scroll the page while playing.
window.addEventListener('keydown', (event) => {
  if (app.dataset.state === 'playing' && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
    event.preventDefault();
  }
});

// Pause when the tab is hidden.
document.addEventListener('visibilitychange', () => {
  if (!emu) return;
  if (document.hidden) emu.pause();
  else emu.resume();
});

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

for (const button of document.querySelectorAll('[data-button]')) {
  const release = () => {
    if (!button.classList.contains('is-down')) return;
    button.classList.remove('is-down');
    emu?.pressUp(button.dataset.button);
  };
  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    button.classList.add('is-down');
    emu?.pressDown(button.dataset.button);
  });
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('lostpointercapture', release);
}

// The d-pad follows the finger, so sliding from one direction to another works.
const dpad = document.querySelector('.dpad');
let heldDirection = null;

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
  dpad.setPointerCapture(event.pointerId);
  setDirection(directionAt(event));
});
dpad.addEventListener('pointermove', (event) => {
  if (dpad.hasPointerCapture(event.pointerId)) setDirection(directionAt(event));
});
dpad.addEventListener('pointerup', () => setDirection(null));
dpad.addEventListener('pointercancel', () => setDirection(null));

// For debugging from the console and for the automated tests.
window.dailyRed = {
  get emulator() { return emu; },
  get stats() { return { ...stats }; },
};

applyLanguage();
ui.language.addEventListener('click', (event) => {
  const button = event.target.closest('[data-language]');
  if (!button || starting || emu) return;
  setLanguage(button.dataset.language);
  button.blur();
  renderTitle();
  showMuted();
  showFullscreen();
  pwa.refresh();
});
renderTitle();
setState('title');
showMuted();
ui.fullscreen.hidden = !document.fullscreenEnabled; // e.g. iPhone Safari
