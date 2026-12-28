// Player-approved PWA update flow for Lucknow Run.
const versionElement = document.getElementById('appVersion');
const banner = document.getElementById('updateBanner');
const message = document.getElementById('updateMessage');
const applyButton = document.getElementById('applyUpdateBtn');
const dismissButton = document.getElementById('dismissUpdateBtn');
const checkButton = document.getElementById('checkUpdatesBtn');

let registration = null;
let versionLabel = 'v1.0.1';
let reloadAfterUpdate = false;
let reloadStarted = false;

function hideUpdateNotice() {
  banner?.classList.add('hidden');
}

function showUpdateNotice() {
  if (!banner) return;
  if (message) message.textContent = 'नया version डाउनलोड और तैयार है। अपडेट लगाने पर गेम एक बार reload होगा।';
  banner.classList.remove('hidden');
}

function handleInstalledWorker(worker) {
  if (worker.state !== 'installed') return;
  if (navigator.serviceWorker.controller) {
    showUpdateNotice();
  } else {
    // First install: activate silently because there is no previous game session to protect.
    worker.postMessage({ type: 'SKIP_WAITING' });
  }
}

function observeInstallingWorker(worker) {
  if (!worker) return;
  worker.addEventListener('statechange', () => handleInstalledWorker(worker));
  handleInstalledWorker(worker);
}

function watchRegistration(currentRegistration) {
  registration = currentRegistration;
  if (registration.waiting) {
    if (navigator.serviceWorker.controller) showUpdateNotice();
    else registration.waiting.postMessage({ type: 'SKIP_WAITING' });
  }
  observeInstallingWorker(registration.installing);
  registration.addEventListener('updatefound', () => {
    observeInstallingWorker(registration.installing);
  });
}

async function loadVersion() {
  if (!versionElement) return;
  try {
    const response = await fetch('./app-version.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('Version endpoint returned HTTP ' + response.status);
    const details = await response.json();
    if (typeof details.version === 'string' && /^\d+\.\d+\.\d+$/.test(details.version)) {
      versionLabel = 'v' + details.version;
      versionElement.textContent = versionLabel;
      versionElement.dataset.loaded = 'true';
      versionElement.setAttribute('aria-label', 'Game version ' + versionLabel);
    }
  } catch (error) {
    versionElement.dataset.loaded = 'offline';
    versionElement.title = 'Version details unavailable offline';
  }
}

async function checkForUpdates() {
  if (!checkButton || checkButton.disabled) return;
  const previousLabel = 'अपडेट जाँचें · ' + versionLabel;
  checkButton.disabled = true;
  checkButton.textContent = 'अपडेट जाँच रहे हैं…';
  try {
    if (!registration) registration = await navigator.serviceWorker.getRegistration();
    if (!registration) {
      registration = await navigator.serviceWorker.register('./sw.js');
      watchRegistration(registration);
    } else {
      await registration.update();
    }
    if (registration.waiting && navigator.serviceWorker.controller) {
      showUpdateNotice();
      checkButton.textContent = 'नया अपडेट तैयार है';
    } else if (registration.installing) {
      checkButton.textContent = 'अपडेट डाउनलोड हो रहा है…';
    } else {
      checkButton.textContent = '✓ गेम नवीनतम है · ' + versionLabel;
    }
  } catch (error) {
    checkButton.textContent = 'इंटरनेट से जुड़ें और फिर जाँचें';
  } finally {
    checkButton.disabled = false;
    window.setTimeout(() => {
      if (checkButton?.isConnected && !checkButton.textContent.includes('नया अपडेट तैयार है') && !checkButton.textContent.includes('डाउनलोड हो रहा है')) {
        checkButton.textContent = previousLabel;
      }
    }, 4500);
  }
}

applyButton?.addEventListener('click', () => {
  const waitingWorker = registration?.waiting;
  if (!waitingWorker) {
    hideUpdateNotice();
    return;
  }
  reloadAfterUpdate = true;
  applyButton.disabled = true;
  applyButton.textContent = 'अपडेट लागू हो रहा है…';
  waitingWorker.postMessage({ type: 'SKIP_WAITING' });
});

dismissButton?.addEventListener('click', hideUpdateNotice);
checkButton?.addEventListener('click', checkForUpdates);

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!reloadAfterUpdate || reloadStarted) return;
    reloadStarted = true;
    window.location.reload();
  });

  window.addEventListener('online', () => registration?.update().catch(() => {}));
  window.addEventListener('focus', () => registration?.update().catch(() => {}));
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) registration?.update().catch(() => {});
  });

  window.addEventListener('load', async () => {
    await loadVersion();
    try {
      const currentRegistration = await navigator.serviceWorker.register('./sw.js');
      watchRegistration(currentRegistration);
      await currentRegistration.update().catch(() => {});
      if (currentRegistration.waiting && navigator.serviceWorker.controller) showUpdateNotice();
    } catch (error) {
      if (checkButton) checkButton.title = 'Update checks need an HTTPS connection or localhost.';
    }
    window.setInterval(() => {
      if (!document.hidden) registration?.update().catch(() => {});
    }, 30 * 60 * 1000);
  }, { once: true });
}
