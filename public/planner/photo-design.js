function roomComparison({language, before, after, sample = false, split = 48, ratio = 1.7}) {
  const fa = language === 'fa';
  const original = fa ? 'قبل' : 'Before';
  const edited = fa ? 'بعد' : 'After';
  const badge = sample ? (fa ? 'اتاق نمونه' : 'Sample room') : (fa ? 'اتاق تو' : 'Your room');
  const label = fa ? 'مقایسهٔ قبل و بعد؛ برای دیدن چیدمان دیگر دستگیره را بکش' : 'Before and after. Drag to compare layouts.';
  const responsive = src => sample
    ? ' srcset="' + src.replace('.webp', '-768.webp') + ' 768w, ' + src.replace('.webp', '-1152.webp') + ' 1152w, ' + src + ' 1536w" sizes="(max-width: 740px) calc(100vw - 52px), min(53vw, 630px)"'
    : '';
  return '<div class="design-mount"><div class="design-compare' + (sample ? ' sample' : '') + '" style="--split:' + split + '%;aspect-ratio:' + ratio + '">' +
    '<img' + responsive(after) + ' src="' + after + '" alt="' + edited + '"><img class="before"' + responsive(before) + ' src="' + before + '" alt="' + original + '">' +
    '<span class="room-badge">' + badge + '</span><span class="before-label">' + original + '</span><span class="after-label">' + edited + '</span>' +
    '<span class="handle"></span><input type="range" min="0" max="100" value="' + split + '" dir="ltr" aria-label="' + label + '"></div></div>';
}

async function imageRequestIssue(response, body) {
  if (response.status !== 502 && response.status !== 429) return '';
  if (body === undefined) body = await response.json().catch(() => null);
  if (body?.code === 'credit_balance_exhausted') return 'credits';
  if (body?.code === 'daily_quota_exhausted') return 'quota';
  return response.status === 429 ? 'rateLimit' : '';
}

async function encodeRoomPhoto(src, maxDimension) {
  const image = new Image();
  image.src = src;
  await image.decode();
  const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92));
  if (!blob) throw new Error('failed');
  return blob;
}

document.addEventListener('input', event => {
  if (event.target.matches('.design-compare input[type=range]')) {
    event.target.parentElement.style.setProperty('--split', event.target.value + '%');
  }
});

function createPhotoDesigner(container, current, pickPhoto, setAngle, save) {
  const designRevision = 2;
  const panel = document.createElement('div');
  const statusLine = document.createElement('p');
  statusLine.className = 'design-note';
  statusLine.setAttribute('role', 'status');
  container.append(panel, statusLine);
  const local = location.protocol === 'file:' || ['localhost', '127.0.0.1'].includes(location.hostname);
  const copy = {
    en: {
      sample: 'Example · before and after', original: 'Your room', slider: 'Compare the original and the design', drag: 'Drag to compare',
      upload: 'Choose a room photo', replace: 'Change photo', angle: 'Angle', open: 'Open floor space', gather: 'Shared space', quiet: 'Quiet corner',
      send: 'Generate selected designs', disclosure: 'Generate to send this photo to the image editing service and rearrange the furniture shown.', withPlan: 'Your room settings will also be sent.',
      download: 'Download', working: 'Generating', done: 'Designs are ready.', needPhoto: 'Choose a photo of your own room first.',
      key: 'Set OPENAI_API_KEY on the local server and restart it to generate designs.',
      offline: local ? 'Start the local design server and try again.' : 'Check your internet connection and try again.',
      credits: 'The OpenAI API balance is empty. Add API credits in OpenAI Billing and try again.',
      quota: 'Today’s free image quota has been used. Try again tomorrow.', rateLimit: 'Too many requests. Wait a minute and try again.',
      failed: 'Some designs could not be finished. Try again for the remaining designs.',
      regenerate: 'Regenerate this design', layoutIdeas: 'Furniture moves', decorIdea: 'Using your existing decor',
      ideasOnly: 'The ideas are ready. A reliable image preview could not be generated.',
      oldDesign: 'Regenerate this saved design to apply the check that keeps your existing objects.',
      noMove: 'A different arrangement with the visible objects could not be confirmed for one of the selected options.',
      tour: 'Enter 360° tour', sampleTour: 'Tour the sample in 360°', panoramaNote: 'Opening this tour for the first time sends the selected design to the image editing service to create its panorama.',
      count: n => `${n} to generate`
    },
    fa: {
      sample: 'نمونهٔ مقایسهٔ قبل و بعد', original: 'عکس اتاق تو', slider: 'مقایسهٔ عکس اصلی و طرح', drag: 'برای مقایسه بکش',
      upload: 'انتخاب عکس اتاق', replace: 'تغییر عکس', angle: 'زاویه', open: 'فضای بازتر', gather: 'دورهمی', quiet: 'گوشهٔ دنج',
      send: 'ساخت طرح‌های انتخابی', disclosure: 'با زدن دکمهٔ ساخت، عکس برای تغییر چیدمان وسایل به سرویس ویرایش تصویر فرستاده می‌شود.', withPlan: 'تنظیمات نقشهٔ اتاقت هم فرستاده می‌شود.',
      download: 'دانلود', working: 'در حال ساخت', done: 'طرح‌ها آماده‌اند.', needPhoto: 'اول یک عکس از اتاق خودت انتخاب کن.',
      key: 'برای ساخت طرح، کلید OPENAI_API_KEY را در تنظیمات سرور محلی وارد کن و سرور را دوباره اجرا کن.',
      offline: local ? 'سرور محلی طراحی را اجرا کن و دوباره تلاش کن.' : 'اتصال اینترنت را بررسی کن و دوباره تلاش کن.',
      credits: 'اعتبار API حساب OpenAI تمام شده. پس از شارژ حساب، دوباره امتحان کن.',
      quota: 'سهمیهٔ رایگان ساخت تصویر امروز تمام شده. فردا دوباره امتحان کن.', rateLimit: 'تعداد درخواست‌ها زیاده. یک دقیقه دیگه امتحان کن.',
      failed: 'بعضی طرح‌ها آماده نشدند. برای طرح‌های باقی‌مانده دوباره تلاش کن.',
      regenerate: 'ساخت دوبارهٔ این طرح', layoutIdeas: 'جابه‌جایی وسایل', decorIdea: 'چیدمان دکور موجود',
      ideasOnly: 'پیشنهادها آماده‌ان. پیش‌نمایش تصویری قابل‌اعتماد آماده نشد.',
      oldDesign: 'این طرح قدیمی رو دوباره بساز تا حفظ وسایل موجود بررسی بشه.',
      noMove: 'برای یکی از گزینه‌های انتخابی، چیدمان متفاوتی با وسایل موجود پیدا نشد.',
      tour: 'ورود به تور ۳۶۰ درجه', sampleTour: 'تور ۳۶۰ درجهٔ اتاق نمونه', panoramaNote: 'بار اول که تور را باز می‌کنی، تصویر همین طرح برای ساخت پانوراما به سرویس ویرایش تصویر فرستاده می‌شود.',
      count: n => `${n} طرح برای ساخت`
    }
  };
  const styles = ['open', 'gather', 'quiet'];
  const imageExtensions = new Map([['image/webp', 'webp'], ['image/jpeg', 'jpg'], ['image/png', 'png']]);
  const chosen = new Set([styles[0]]);
  const outputs = new Map();
  let activeStyle = '';
  let job = null;
  let message = '';
  let closeTour;
  const isCurrent = output => output?.revision === designRevision;
  function cancel() {
    job?.abort();
    job = null;
    message = '';
  }
  function reset(angle) {
    closeTour?.();
    cancel();
    for (const [key, output] of outputs) {
      if (angle !== undefined && !key.startsWith(angle + '/')) continue;
      if (output.url) URL.revokeObjectURL(output.url);
      outputs.delete(key);
    }
    activeStyle = '';
  }
  function snapshot() {
    return [...outputs].map(([key, output]) => [key, output.blob, output.atlas, output.ideas, output.revision]);
  }
  function restore(entries = []) {
    if (!Array.isArray(entries)) return;
    for (const entry of entries) {
      if (!Array.isArray(entry)) continue;
      const [key, blob, atlas, ideas, revision] = entry;
      const hasPhoto = blob instanceof Blob;
      if (typeof key === 'string' && /^[01]\/(open|gather|quiet)$/.test(key) && (hasPhoto || (blob === null && ideas))) {
        outputs.set(key, {blob, url: hasPhoto && revision === designRevision ? URL.createObjectURL(blob) : null,
          atlas: atlas instanceof Blob ? atlas : null, ideas, revision});
      }
    }
  }
  function renderCount() {
    const { language, activeAngle } = current();
    const count = styles.filter(id => chosen.has(id) && !isCurrent(outputs.get(activeAngle + '/' + id))).length;
    panel.querySelector('[data-count]').textContent = copy[language].count(new Intl.NumberFormat(language).format(count));
    panel.querySelector('[data-start]').disabled = Boolean(job) || count === 0;
  }
  function render() {
    const { language, photos, activeAngle, settings } = current();
    const words = copy[language];
    const photo = photos[activeAngle];
    const own = Boolean(photo?.file);
    const key = id => activeAngle + '/' + id;
    const available = styles.filter(id => outputs.has(key(id)));
    const selected = available.includes(activeStyle) ? activeStyle : available[0];
    const result = outputs.get(key(selected));
    const after = result?.url;
    const ideas = isCurrent(result) ? result.ideas?.[language] : null;
    const hasLayoutIdeas = Array.isArray(ideas?.layout) && ideas.layout.length > 0;
    const hasDecorIdea = typeof ideas?.decor === 'string' && ideas.decor.length > 0;
    const comparing = !own || Boolean(after);
    const original = own ? photo.url : 'assets/original.webp';
    const caption = !own ? words.sample : after ? words[selected] : words.original;
    const choices = styles.map(id => '<label><input type="checkbox" data-choice="' + id + '" ' + (chosen.has(id) ? 'checked' : '') + '>' + words[id] + '</label>').join('');
    const options = photos.map((p, i) => p?.file ? '<option value="' + i + '" ' + (i === activeAngle ? 'selected' : '') + '>' + words.angle + ' ' + new Intl.NumberFormat(language).format(i + 1) + '</option>' : '').join('');
    const buttons = available.map(id => {
      const preview = outputs.get(key(id)).url;
      const thumbnail = preview ? '<img src="' + preview + '" alt="">' : '';
      return '<button class="button button-quiet" data-result="' + id + '" aria-pressed="' + (selected === id) + '">' + thumbnail + words[id] + '</button>';
    }).join('');
    panel.innerHTML =
      '<div class="design-tools"><button class="button button-quiet" data-pick>' + words[own ? 'replace' : 'upload'] + '</button>' +
      (own ? '<button type="button" class="button button-quiet remove-local" data-remove-photo="' + activeAngle + '">' + globalThis.roomTranslations[language].removePhoto + '</button>' : '') +
      (photos.filter(p => p?.file).length > 1 ? '<label>' + words.angle + '<select data-angle>' + options + '</select></label>' : '') + '</div>' +
      '<figure>' + (comparing ? roomComparison({language, before: original, after: after || 'assets/rearranged.webp', sample: !own, ratio: own ? Math.max(.85, Math.min(2, photo.ratio)) : 1.7}) :
        '<img class="design-original" src="' + original + '" alt="' + words.original + '">') +
      '<figcaption class="design-caption"><strong>' + caption + '</strong>' + (comparing ? '<span>' + words.drag + '</span>' : '') + '</figcaption></figure>' +
      (result ? '<div class="design-outputs">' + buttons +
        (after ? '<a class="text-button" download="setaroom-' + selected + '.' + (imageExtensions.get(result.blob.type) || 'webp') + '" href="' + after + '">' + words.download + '</a>' : '') +
        '<button type="button" class="button button-quiet" data-regenerate="' + selected + '">' + words.regenerate + '</button></div>' : '') +
      (result && !after ? '<p class="design-note">' + (isCurrent(result) ? words.ideasOnly : words.oldDesign) + '</p>' : '') +
      (hasLayoutIdeas || hasDecorIdea ? '<section class="design-ideas">' +
        (hasLayoutIdeas ? '<h3>' + words.layoutIdeas + '</h3><ul></ul>' : '') +
        (hasDecorIdea ? '<h3>' + words.decorIdea + '</h3><p></p>' : '') + '</section>' : '') +
      (comparing ? '<div class="design-tour"><button type="button" class="button button-primary" data-tour="' + (selected || '') + '">' + (own ? words.tour : words.sampleTour) + '</button>' +
        (own && !outputs.get(key(selected))?.atlas ? '<small>' + words.panoramaNote + '</small>' : '') + '</div>' : '') +
      '<div class="design-choices">' + choices + '</div><p class="design-note">' + words.disclosure + (settings ? ' ' + words.withPlan : '') + '</p>' +
      '<div class="design-actions"><button class="button button-primary design-start" data-start>' + words.send + '</button><span data-count></span></div>';
    statusLine.textContent = words[message] || globalThis.roomTranslations[language][message] || (styles.includes(job?.style) ? words.working + ' · ' + words[job.style] : '');
    const notes = panel.querySelector('.design-ideas');
    if (hasLayoutIdeas) {
      for (const move of ideas.layout) {
        const item = document.createElement('li');
        item.textContent = move;
        notes.querySelector('ul').append(item);
      }
    }
    if (hasDecorIdea) notes.querySelector('p').textContent = ideas.decor;
    renderCount();
    panel.querySelectorAll('[data-choice], [data-pick], [data-angle], [data-regenerate]').forEach(node => { node.disabled = Boolean(job); });
  }
  // A local file uses a per-run credential written beside index.html by the server.
  async function connection() {
    if (location.protocol !== 'file:') return { base: '', headers: {} };
    const script = document.createElement('script');
    script.src = 'local-connection.js?t=' + Date.now();
    try {
      await new Promise((resolve, reject) => {
        script.onload = resolve;
        script.onerror = reject;
        document.head.append(script);
      });
    } finally { script.remove(); }
    return { base: window.keepShiftLocal.base, headers: { 'X-Room-Session': window.keepShiftLocal.token } };
  }
  async function start(regenerateStyle) {
    if (job) return;
    const { photos, activeAngle, settings } = current();
    const photo = photos[activeAngle];
    if (!photo?.file) {
      message = 'needPhoto';
      render();
      pickPhoto(activeAngle);
      return;
    }
    const batch = new AbortController();
    job = batch;
    message = '';
    render();
    try {
      const { base, headers } = await connection();
      const status = await fetch(base + '/api/status', { headers, signal: batch.signal, cache: 'no-store' });
      if (!status.ok) throw new Error('offline');
      const { ready, maxImageDimension } = await status.json();
      if (!ready) throw new Error('key');
      // Re-encode supported planner photos (including AVIF) to an API-supported format.
      const blob = await encodeRoomPhoto(photo.url, maxImageDimension || 2048);
      const requestHeaders = { ...headers, 'Content-Type': 'image/jpeg' };
      if (settings) requestHeaders['X-Room-Settings'] = encodeURIComponent(JSON.stringify(settings));
      const ratio = maxImageDimension && photo.ratio ? '&ratio=' + encodeURIComponent(photo.ratio) : '';
      let failed = false;
      let noMove = false;
      let networkFailure = false;
      const pendingStyles = regenerateStyle ? [regenerateStyle] : styles.filter(id => chosen.has(id) && !isCurrent(outputs.get(activeAngle + '/' + id)));
      for (const style of pendingStyles) {
        batch.signal.throwIfAborted();
        batch.style = style;
        render();
        let response;
        try {
          const styleHeaders = { ...requestHeaders };
          const previousMoves = styles.filter(id => id !== style).map(id => outputs.get(activeAngle + '/' + id))
            .filter(isCurrent).map(output => output.ideas?.move).filter(Boolean);
          if (maxImageDimension && previousMoves.length) styleHeaders['X-Room-Previous-Moves'] = encodeURIComponent(JSON.stringify(previousMoves));
          response = await fetch(base + '/api/design?layout=' + style + ratio, {
            method: 'POST', headers: styleHeaders,
            body: blob, signal: batch.signal
          });
        } catch {
          batch.signal.throwIfAborted();
          networkFailure = true;
          continue;
        }
        if (response.status === 503) throw new Error('key');
        if (response.status === 422) {
          noMove = true;
          continue;
        }
        const jsonResponse = (response.ok || response.status === 429) && response.headers.get('Content-Type')?.startsWith('application/json')
          ? await response.json().catch(() => null) : undefined;
        const quotaWithIdeas = response.status === 429 && jsonResponse?.code === 'daily_quota_exhausted'
          && jsonResponse.ideas?.en && jsonResponse.ideas?.fa;
        if (!response.ok && !quotaWithIdeas) {
          const issue = await imageRequestIssue(response, jsonResponse);
          if (issue) throw new Error(issue);
          failed = true;
          continue;
        }
        let edited = null, url = null, ideas = null;
        try {
          if (jsonResponse !== undefined) {
            ideas = jsonResponse?.ideas;
            if (!ideas?.en || !ideas?.fa) throw new Error('Missing layout ideas');
          } else {
            edited = await response.blob();
            if (!imageExtensions.has(edited.type)) throw new Error('Unexpected image format');
            url = URL.createObjectURL(edited);
            const preview = new Image();
            preview.src = url;
            await preview.decode();
            try { ideas = JSON.parse(decodeURIComponent(response.headers.get('X-Room-Ideas') || 'null')); }
            catch { ideas = null; }
          }
          batch.signal.throwIfAborted();
        } catch {
          if (url) URL.revokeObjectURL(url);
          batch.signal.throwIfAborted();
          failed = true;
          continue;
        }
        const outputKey = activeAngle + '/' + style;
        const previous = outputs.get(outputKey);
        if (quotaWithIdeas && previous?.blob) throw new Error('quota');
        if (previous?.url) URL.revokeObjectURL(previous.url);
        outputs.set(outputKey, { blob: edited, url, ideas, revision: designRevision });
        if (!activeStyle || regenerateStyle) activeStyle = style;
        save();
        render();
        if (quotaWithIdeas) throw new Error('quota');
      }
      message = networkFailure && !styles.some(id => outputs.has(activeAngle + '/' + id)) ? 'offline'
        : failed || networkFailure ? 'failed' : noMove ? 'noMove' : 'done';
    } catch (error) {
      if (!batch.signal.aborted) message = ['key', 'credits', 'quota', 'rateLimit', 'failed'].includes(error?.message) ? error.message : 'offline';
    } finally {
      if (job === batch) { job = null; render(); }
    }
  }
  panel.addEventListener('change', event => {
    if (event.target.hasAttribute('data-angle')) { setAngle(Number(event.target.value)); message = ''; }
    else if (event.target.dataset.choice) {
      const id = event.target.dataset.choice;
      if (event.target.checked) chosen.add(id); else chosen.delete(id);
      renderCount();
      return;
    } else return;
    render();
  });
  panel.addEventListener('click', event => {
    const tourButton = event.target.closest('[data-tour]');
    if (tourButton) {
      const {language, activeAngle} = current();
      const style = tourButton.dataset.tour;
      const output = outputs.get(activeAngle + '/' + style);
      if (!output) {
        closeTour = RoomTour.openSample(language, () => panel.querySelector('[data-tour]'));
        return;
      }
      closeTour = RoomTour.open({
        language, title: copy[language][style], image: output.url, original: current().photos[activeAngle].url, needsGeneration: !output.atlas,
        returnFocus: () => panel.querySelector('[data-tour]'),
        async loadAtlas(signal) {
          if (output.atlas) return output.atlas;
          const {base, headers} = await connection();
          const status = await fetch(base + '/api/status', { headers, signal, cache: 'no-store' });
          if (!status.ok) throw new Error('Tour unavailable');
          const { maxImageDimension } = await status.json();
          const photo = maxImageDimension ? await encodeRoomPhoto(output.url, maxImageDimension) : output.blob;
          const requestHeaders = {...headers, 'Content-Type': photo.type};
          const response = await fetch(base + '/api/panorama', {method:'POST', headers:requestHeaders, body:photo, signal});
          if (!response.ok) throw new Error(await imageRequestIssue(response) || 'Tour unavailable');
          const url = URL.createObjectURL(await response.blob());
          try {
            const atlas = await TourPanorama.project(url, signal);
            signal.throwIfAborted();
            output.atlas = atlas;
            save();
            render();
            return atlas;
          } finally { URL.revokeObjectURL(url); }
        }
      });
      return;
    }
    if (event.target.closest('[data-pick]')) pickPhoto(current().activeAngle);
    if (event.target.closest('[data-start]')) start();
    const regenerate = event.target.closest('[data-regenerate]');
    if (regenerate) start(regenerate.dataset.regenerate);
    const resultButton = event.target.closest('[data-result]');
    if (resultButton) {
      activeStyle = resultButton.dataset.result;
      render();
      panel.querySelector(`[data-result="${activeStyle}"]`).focus({ preventScroll: true });
    }
  });
  return { render, cancel, reset, snapshot, restore, showUploadError(key) { message = key; render(); } };
}
