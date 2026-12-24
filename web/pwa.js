import { t } from './i18n.js';

export function setupPwa() {
  const button = document.getElementById('install');
  const panel = document.getElementById('install-panel');
  const backdrop = document.getElementById('install-backdrop');
  const callout = document.getElementById('install-callout');
  const action = document.getElementById('install-action');
  const help = document.getElementById('install-help');
  const standalone = matchMedia('(display-mode: standalone)');
  let installed = navigator.standalone === true || standalone.matches;
  let opportunity = null;
  let timer;
  const close = () => {
    clearTimeout(timer);
    if (panel.contains(document.activeElement)) button.focus();
    panel.hidden = true;
    delete panel.dataset.mode;
    if (backdrop) backdrop.hidden = true;
    button.classList.remove('is-spotlight');
    button.setAttribute('aria-expanded', 'false');
  };
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function refresh() {
    button.hidden = installed;
    button.title = t('install');
    button.setAttribute('aria-label', t('install'));
    if (callout) callout.textContent = t('installCallout');
    action.textContent = t('install');
    action.hidden = !opportunity;
    help.textContent = t(opportunity ? 'installHint' : ios ? 'installIos' : 'installMenu');
    if (installed) close();
  }
  function open(auto = false) {
    if (installed) return;
    clearTimeout(timer);
    refresh();
    panel.dataset.mode = auto ? 'callout' : 'panel';
    panel.hidden = false;
    if (backdrop) backdrop.hidden = !auto;
    button.classList.toggle('is-spotlight', auto);
    button.setAttribute('aria-expanded', 'true');
    if (auto) timer = setTimeout(close, 3000);
  }
  button.addEventListener('click', () => (panel.hidden || panel.dataset.mode === 'callout') ? open(false) : close());
  document.addEventListener('pointerdown', event => {
    if (panel.dataset.mode === 'callout' && !panel.contains(event.target) && !button.contains(event.target)) {
      close();
    }
  });
  document.getElementById('install-close').addEventListener('click', close);
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape') close();
  });
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && panel.dataset.mode === 'callout') close();
  });
  // Allow time to read when interacting with the automatic invitation.
  panel.addEventListener('focusin', () => clearTimeout(timer));
  panel.addEventListener('pointerdown', () => clearTimeout(timer));
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    opportunity = event;
    refresh();
  });
  action.addEventListener('click', async () => {
    const event = opportunity;
    if (!event) return;
    opportunity = null; // each native opportunity can only be consumed once
    close();
    try { await event.prompt(); await event.userChoice; }
    catch { open(); }
    refresh();
  });
  const markInstalled = () => { installed = true; opportunity = null; refresh(); };
  window.addEventListener('appinstalled', markInstalled);
  standalone.addEventListener('change', event => {
    installed = event.matches || navigator.standalone === true;
    refresh();
  });
  refresh();
  let shown = false;
  try {
    shown = sessionStorage.getItem('dailyred-install-shown') === '1';
    sessionStorage.setItem('dailyred-install-shown', '1');
  } catch { /* one invitation per document if storage is blocked */ }
  if (!shown && !installed) open(true);
  let pendingWorker = null;
  let updateReady = false;
  let reloading = false;
  const isSafeToReload = () => {
    const state = document.querySelector('.app')?.dataset.state;
    return state === 'title' || state === 'error';
  };
  function applyPendingUpdate() {
    if (!isSafeToReload()) return;
    if (updateReady && !reloading) {
      reloading = true;
      location.reload();
      return;
    }
    if (pendingWorker) {
      pendingWorker.postMessage({ type: 'SKIP_WAITING' });
      pendingWorker = null;
    }
  }
  if ('serviceWorker' in navigator && window.isSecureContext) {
    let hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController) {
        hadController = true;
        return;
      }
      if (reloading) return;
      updateReady = true;
      applyPendingUpdate();
    });
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(registration => {
      const queue = worker => {
        if (!worker) return;
        if (worker.state === 'installed' && navigator.serviceWorker.controller) {
          pendingWorker = worker;
          applyPendingUpdate();
        }
      };
      if (registration.waiting) queue(registration.waiting);
      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => queue(installing));
      });
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && isSafeToReload()) registration.update().catch(() => {});
      });
      registration.update().catch(() => {});
    }).catch(error => console.warn('Offline cache unavailable', error));
  }
  return { refresh, applyPendingUpdate };
}
