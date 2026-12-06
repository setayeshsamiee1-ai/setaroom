(() => {
  if (!window.isSecureContext || !['https:', 'http:'].includes(location.protocol)) return;

  const workerURL = new URL('service-worker.js', document.currentScript.src);
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register(workerURL, { updateViaCache: 'none' }).catch(error => {
      console.warn('setaroom could not set up offline access.', error);
    });
  }

  const button = document.querySelector('[data-install-app]');
  const standalone = matchMedia('(display-mode: standalone)');
  const apple = /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(navigator.userAgent);
  let promptEvent;
  let installed = false;

  const copy = {
    en: {
      apple: 'Open this page in Safari. Tap Share, choose Add to Home Screen, then turn on Open as Web App if shown and tap Add.',
      android: 'Open this page in Chrome. From the menu (⋮), choose Install app or Add to Home screen and follow the prompts.',
      desktop: 'Use the install option in your browser’s address bar or menu.',
      close: 'Close',
    },
    fa: {
      apple: 'این صفحه را در Safari باز کن. روی اشتراک‌گذاری بزن و Add to Home Screen را انتخاب کن. اگر گزینهٔ Open as Web App را دیدی، آن را روشن کن و روی Add بزن.',
      android: 'این صفحه را در Chrome باز کن. در منوی سه‌نقطه، گزینهٔ نصب برنامه یا افزودن به صفحهٔ اصلی را انتخاب کن و مراحل را ادامه بده.',
      desktop: 'از گزینهٔ نصب در نوار آدرس یا منوی مرورگر استفاده کن.',
      close: 'بستن',
    },
  };

  function updateButton() {
    button.hidden = installed || standalone.matches || navigator.standalone === true
      || !(promptEvent || apple || android);
  }

  function showInstructions() {
    const words = document.documentElement.lang === 'fa' ? copy.fa : copy.en;
    const dialog = document.createElement('dialog');
    dialog.className = 'install-dialog';
    dialog.setAttribute('aria-labelledby', 'install-title');
    dialog.setAttribute('aria-describedby', 'install-instructions');
    dialog.innerHTML = `
      <div class="dialog-header"><h2 id="install-title"></h2></div>
      <p id="install-instructions"></p>
      <form method="dialog" class="dialog-actions">
        <button type="submit" class="button button-quiet" autofocus></button>
      </form>`;
    dialog.querySelector('h2').textContent = button.textContent.trim();
    dialog.querySelector('p').textContent = apple ? words.apple : android ? words.android : words.desktop;
    dialog.querySelector('button').textContent = words.close;
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    document.body.append(dialog);
    dialog.showModal();
  }

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    promptEvent = event;
    updateButton();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    promptEvent = undefined;
    updateButton();
  });
  standalone.addEventListener('change', updateButton);

  button.addEventListener('click', async () => {
    if (!promptEvent) return showInstructions();
    const event = promptEvent;
    promptEvent = undefined;
    button.disabled = true;
    try {
      await event.prompt();
    } catch {
      showInstructions();
    } finally {
      button.disabled = false;
      updateButton();
    }
  });
  updateButton();
})();
