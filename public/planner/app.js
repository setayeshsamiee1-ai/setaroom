(() => {
  const $ = (id) => document.getElementById(id);
  const engine = globalThis.RoomLayout;
  const messages = globalThis.roomTranslations;
  const icons = {
    room: '<path d="M3 11 12 4l9 7v9H3zM10 20v-6h4v6"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/>',
    reset: '<path d="M4 13a8 8 0 1 0 2-6L3 10m0-5v5h5"/>',
    camera: '<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M8 6l1-2h6l1 2"/><circle cx="12" cy="13" r="3"/>',
    ruler: '<path d="M3 15 15 3l6 6L9 21zM12 6l2 2m-5 1 2 2m-5 1 2 2m-3 1 2 2"/>',
    bed: '<path d="M3 5v15m18 0v-7H3m0 4h18M7 13V9h5v4m0-4h5a3 3 0 0 1 3 3"/>',
    desk: '<path d="M3 8h18v4H3zm2 4v7m14-7v7m-6-5h6"/>',
    wardrobe: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 4v16m-3-9v2m6-2v2"/>',
    other: '<path d="m4 8 8-4 8 4v8l-8 4-8-4Zm0 0 8 4 8-4m-8 4v8"/>',
    door: '<path d="M4 20h15M6 20V4h10v16M12 12h1"/>',
    shield: '<path d="M12 3 4 6v5c0 5 4 8 8 10 4-2 8-5 8-10V6zM9 12l2 2 4-4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1"/>',
    spark: '<path d="M13 3c1 5 3 7 8 8-5 1-7 3-8 8-1-5-3-7-8-8 5-1 7-3 8-8ZM5 16v5m-2.5-2.5h5"/>',
    arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
    chevron: '<path d="m9 5 7 7-7 7"/>',
    layers: '<path d="m3 8 9-5 9 5-9 5zm0 4 9 5 9-5m-18 4 9 5 9-5"/>',
    grid: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 4v16m-8-8h8"/>',
    image: '<rect x="4" y="4" width="16" height="16" rx="2"/><circle cx="9" cy="9" r="1.5"/><path d="m4 17 5-5 3 3 3-4 5 6"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4m-4 4v2"/>',
    unlock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2m-3.5 10v2"/>',
    check: '<path d="m4 12 5 5L20 6"/>'
  };
  const colors = {
    bed: ['#e9d8bd', '#8e6d47', '#503a21'],
    desk: ['#bee0d0', '#4b856c', '#214c3d'],
    wardrobe: ['#dfdaf0', '#8274a1', '#423664'],
    other: ['#d4e4ef', '#608699', '#284a60']
  };
  const types = Object.keys(colors);
  const letters = ['A', 'B', 'C', 'D'];
  const imageTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
  const imageTypesByExtension = new Map([
    ['jpg', 'image/jpeg'], ['jpeg', 'image/jpeg'], ['png', 'image/png'], ['webp', 'image/webp'], ['avif', 'image/avif']
  ]);
  const safe = (value) => String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
  const icon = (name) => `<span data-icon="${name}">${svgIcon(name)}</span>`;
  const svgIcon = (name) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${icons[name]}</svg>`;
  const savedLanguage = (() => {
    try { return localStorage.getItem('keep-shift-language'); } catch { return null; }
  })();
  const requestedLanguage = new URLSearchParams(location.search).get('lang');
  let language = ['fa', 'en'].includes(requestedLanguage) ? requestedLanguage
    : ['fa', 'en'].includes(savedLanguage) ? savedLanguage
    : /^fa\b/i.test(navigator.language) ? 'fa' : 'en';
  let room;
  let photos = [];
  let activeAngle = 0;
  let source = 'sample';
  let result;
  let dirty = false;
  let view = 'plan';
  let notice = null;
  let edit;
  let calibration;
  let renderRevision = 0;
  let calculation;
  let selectedPlan = null;
  let database;
  let personal;
  let saveTimer;
  let saveRevision = 0;
  let storageState = '';
  let storageUnavailable = false;
  let storageGeneration = 0;
  let savedProjectExists = false;
  let deleting = false;
  let deletionAngle;
  const history = [];
  let previousSettings;
  const uploadVersion = [0, 0];

  function t(key, args = {}) {
    return messages[language][key].replace(/\{(\w+)\}/g, (_, name) => args[name] ?? '');
  }

  function number(value, decimals = 0) {
    return new Intl.NumberFormat(language, { maximumFractionDigits: decimals }).format(value);
  }

  function nameOf(item) {
    return item.name || t(item.type);
  }

  function parseDimension(value) {
    const digits = value.trim().replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) - (digit >= '۰' ? 0x06F0 : 0x0660)));
    return /^\d+$/.test(digits) ? Number(digits) : NaN;
  }

  function validRoomDimension(value) {
    return Number.isInteger(value) && value >= 150 && value <= 900;
  }

  function settingsRoom() {
    return { ...room, width: parseDimension($('room-width').value), depth: parseDimension($('room-depth').value) };
  }

  function settingsSnapshot() {
    return structuredClone({
      room: settingsRoom(),
      light: $('goal-light').checked,
      space: $('goal-space').checked
    });
  }

  function applySettings(settings) {
    room = structuredClone(settings.room);
    $('room-width').value = Number.isFinite(room.width) ? room.width : '';
    $('room-depth').value = Number.isFinite(room.depth) ? room.depth : '';
    $('goal-light').checked = settings.light;
    $('goal-space').checked = settings.space;
    previousSettings = settingsSnapshot();
  }

  function renderProject() {
    $('project-label').textContent = t(source === 'sample' ? 'sampleLabel' : 'ownLabel');
    $('personal-button').hidden = source === 'own';
    $('sample-button').setAttribute('aria-pressed', source === 'sample');
    $('undo').hidden = source !== 'own';
    $('undo').disabled = history.length === 0;
    $('delete-project').hidden = !(source === 'own' || personal || savedProjectExists);
    $('project-status').textContent = storageState && (source === 'own' || ['saveError', 'projectDeleted', 'sessionCleared'].includes(storageState))
      ? t(storageState) : '';
    const opening = (key, entry) => `${t(key)}: ${t(entry.wall)}, ${number(entry.size)} ${t('cm')}`;
    $('opening-summary').textContent = [opening('door', room.door), room.window ? opening('window', room.window) : t('noWindow')].join(' · ');
  }

  function flushProject() {
    clearTimeout(saveTimer);
    if (!database || !personal || storageUnavailable || deleting) return;
    const revision = saveRevision;
    writeRoomProject(database, personal, storageGeneration).then(() => {
      savedProjectExists = true;
      if (revision !== saveRevision) return;
      storageState = 'saved';
      renderProject();
    }, () => {
      if (revision !== saveRevision) return;
      storageState = 'saveError';
      renderProject();
    });
  }

  function projectSnapshot() {
    return {
      ...settingsSnapshot(),
      photos: photos.map(photo => photo && { file: photo.file, ratio: photo.ratio, corners: photo.corners }),
      activeAngle,
      selectedPlan,
      result: dirty ? null : result,
      designs: photoDesigner.snapshot()
    };
  }

  function saveProject(immediate = false) {
    if (source !== 'own' || deleting) return;
    saveRevision++;
    personal = projectSnapshot();
    storageState = storageUnavailable ? 'saveError' : 'saving';
    renderProject();
    clearTimeout(saveTimer);
    if (immediate) flushProject();
    else saveTimer = setTimeout(flushProject, 220);
  }

  function askToDelete(angle) {
    deletionAngle = angle;
    $('delete-title').textContent = t(angle === null ? 'deleteProject' : 'removePhoto');
    $('delete-description').textContent = t(angle === null ? 'deleteProjectDetails' : 'removePhotoDetails', {
      n: angle === null ? '' : number(angle + 1)
    });
    $('delete-error').textContent = '';
    $('delete-dialog').showModal();
  }

  async function deleteLocalData() {
    const all = deletionAngle === null;
    const angle = deletionAngle;
    const replacementAngle = activeAngle === angle && photos[1 - angle] ? 1 - angle : activeAngle;
    deleting = true;
    const controls = $('delete-dialog').querySelectorAll('button');
    controls.forEach(button => { button.disabled = true; });
    clearTimeout(saveTimer);
    saveRevision++;
    for (let i = 0; i < uploadVersion.length; i++) uploadVersion[i]++;
    photoDesigner.cancel();
    try {
      const next = all ? null : projectSnapshot();
      if (next) {
        next.photos[angle] = null;
        next.activeAngle = replacementAngle;
        next.designs = next.designs.filter(([key]) => !key.startsWith(angle + '/'));
      }
      const canWrite = database && (!storageUnavailable || (all && savedProjectExists));
      if (canWrite) {
        await writeRoomProject(database, next, storageGeneration, true);
        storageGeneration++;
        savedProjectExists = Boolean(next);
      }
      personal = next;
      if (all) {
        if (canWrite) storageUnavailable = false;
        source = 'sample';
        history.length = 0;
        storageState = canWrite ? 'projectDeleted' : 'sessionCleared';
        loadSample();
      } else {
        photoDesigner.reset(angle);
        URL.revokeObjectURL(photos[angle].url);
        photos[angle] = null;
        activeAngle = replacementAngle;
        renderPhotos();
        renderResults();
        $('photo-message').textContent = t(canWrite ? 'photoRemoved' : 'sessionCleared');
      }
      $('delete-dialog').close();
      const focus = all ? $('personal-button') : view === 'design'
        ? $('design-content').querySelector('[data-pick]') : $('photo-pickers').querySelector(`[data-upload="${angle}"]`);
      focus?.focus({ preventScroll: true });
    } catch {
      storageState = 'saveError';
      renderProject();
      $('delete-error').textContent = t('deleteError');
    } finally {
      deleting = false;
      controls.forEach(button => { button.disabled = false; });
      if ($('delete-dialog').open) $('cancel-delete').focus();
      if (source === 'own' && !$('delete-dialog').open) saveProject(true);
    }
  }

  function rememberSettings() {
    const current = settingsSnapshot();
    const changed = JSON.stringify(current) !== JSON.stringify(previousSettings);
    if (source === 'own' && changed) {
      history.push(previousSettings);
      if (history.length > 30) history.shift();
    }
    previousSettings = current;
    renderProject();
    return changed;
  }

  function setNotice(key, args, kind = 'error') {
    notice = key ? { key, args, kind } : null;
    renderNotice();
  }

  function renderNotice() {
    const node = $('form-message');
    const dimensionsMessage = $('dimensions-message');
    const current = notice || (dirty && result && room.furniture.length ? { key: 'dirty', kind: 'info' } : null);
    const nearDimensions = current?.key === 'badRoom' || current?.key === 'badOpenings';
    const message = current ? t(current.key, current.args) : '';
    node.dataset.kind = current?.kind ?? '';
    node.textContent = nearDimensions ? '' : message;
    dimensionsMessage.textContent = nearDimensions ? message : '';
    for (const id of ['room-width', 'room-depth']) {
      const input = $(id);
      if (current?.key === 'badRoom' && !validRoomDimension(parseDimension(input.value))) {
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', 'dimensions-message');
      } else {
        input.removeAttribute('aria-invalid');
        input.removeAttribute('aria-describedby');
      }
    }
    if (current?.key === 'badOpenings') $('openings-button').setAttribute('aria-describedby', 'dimensions-message');
    else $('openings-button').removeAttribute('aria-describedby');
  }

  function markDirty() {
    photoDesigner.cancel();
    calculation?.abort();
    calculation = null;
    renderRevision++;
    dirty = true;
    selectedPlan = null;
    setNotice();
    renderResults();
    saveProject();
  }

  function setLanguage(next) {
    language = next;
    document.documentElement.lang = next;
    const split = Number($('hero-comparison').querySelector('input')?.value ?? 50);
    $('hero-comparison').innerHTML = roomComparison({
      language: next, before: 'assets/original.webp', after: 'assets/rearranged.webp', sample: true, split
    });
    document.documentElement.dir = next === 'fa' ? 'rtl' : 'ltr';
    document.title = `setaroom — ${t('planner')}`;
    for (const option of $('language-options').children) {
      const selected = option.dataset.language === next;
      option.setAttribute('aria-pressed', selected);
      if (selected) $('language-name').textContent = option.textContent.trim();
    }
    updateGalleryDescription();
    document.querySelector('.gallery-angles').setAttribute('aria-label', t('photos'));
    for (const button of document.querySelectorAll('[data-gallery-angle]')) {
      const n = number(Number(button.dataset.galleryAngle) + 1);
      button.textContent = n;
      button.setAttribute('aria-label', t('angle', { n }));
    }
    $('language').setAttribute('aria-label', `${t('language')} (${$('language-name').textContent})`);
    $('close-editor').setAttribute('aria-label', t('close'));
    $('close-photo-editor').setAttribute('aria-label', t('close'));
    document.querySelector('.settings').setAttribute('aria-label', t('settings'));
    document.querySelector('.view-switch').setAttribute('aria-label', t('resultView'));
    for (const node of document.querySelectorAll('[data-t]')) {
      if (node.dataset.t === 'headline') node.innerHTML = t('headline');
      else node.textContent = t(node.dataset.t);
    }
    renderPhotos();
    renderInventory();
    renderResults();
    renderNotice();
    renderProject();
  }

  function releasePhotos() {
    for (const photo of photos) {
      if (photo && !photo.sample) URL.revokeObjectURL(photo.url);
    }
    for (let i = 0; i < uploadVersion.length; i++) uploadVersion[i]++;
  }

  function switchProject(next) {
    calculation?.abort();
    calculation = null;
    renderRevision++;
    photoDesigner.reset();
    releasePhotos();
    source = next;
    view = 'plan';
    dirty = false;
    setNotice();
    $('photo-message').textContent = '';
  }

  function loadSample(focus = false) {
    if (source === 'own') saveProject(true);
    switchProject('sample');
    applySettings({ room: engine.sample, light: true, space: true });
    photos = [0, 1].map(angle => ({
      url: 'assets/sample-bedroom.jpg', sample: true, angle, ratio: 2,
      corners: angle === 0 ? [[0.10, 0.63], [0.60, 0.48], [0.95, 0.79], [0.35, 0.94]]
        : [[0.86, 0.93], [0.32, 0.96], [0.15, 0.64], [0.64, 0.61]]
    }));
    activeAngle = 0;
    selectedPlan = null;
    result = null;
    renderPhotos();
    renderInventory();
    renderProject();
    renderResults();
    generate();
    if (focus) $('project-label').focus();
  }

  function loadPersonal(focus = false) {
    const existing = Boolean(personal);
    switchProject('own');
    applySettings(personal || { room: { ...engine.sample, furniture: [], window: null }, light: true, space: true });
    photos = [0, 1].map(angle => {
      const photo = personal?.photos?.[angle];
      if (!(photo?.file instanceof Blob)) return null;
      const points = photo.corners;
      const valid = Array.isArray(points) && points.length === 4 && points.every(point =>
        Array.isArray(point) && point.length === 2 && point.every(n => Number.isFinite(n) && n >= 0 && n <= 1));
      return { file: photo.file, angle, url: URL.createObjectURL(photo.file),
        ratio: Number.isFinite(photo.ratio) && photo.ratio > 0 ? photo.ratio : 1,
        corners: valid && engine.perspective(points) ? points : [] };
    });
    activeAngle = personal?.activeAngle === 1 ? 1 : 0;
    result = personal?.result?.layouts?.length && Array.isArray(personal.result.layouts) ? personal.result : null;
    selectedPlan = result?.layouts[personal?.selectedPlan] ? personal.selectedPlan : null;
    photoDesigner.restore(personal?.designs);
    renderProject();
    renderPhotos();
    renderInventory();
    try {
      renderResults();
    } catch (error) {
      // A broken cached plan can be regenerated from the user's measurements.
      if (!result) throw error;
      selectedPlan = result = null;
      renderResults();
    }
    if (!existing) saveProject(true);
    if (focus) $('room-width').focus();
  }

  function photoFrame(photo, picture = '') {
    const angle = t('angle', { n: number(photo.angle + 1) });
    return `<span class="photo-frame${photo.sample ? ' sample' : ''}" style="--photo-ratio:${photo.ratio};--angle:${photo.angle}">
      <img src="${photo.url}"${photo.sample ? ' loading="lazy"' : ''} alt="${safe(angle)}" draggable="false">${picture}</span>`;
  }

  function renderPhotos() {
    $('photo-pickers').innerHTML = [0, 1].map(i => {
      const photo = photos[i];
      const label = t('angle', { n: number(i + 1) });
      return `<div class="photo-picker">
        <button class="photo-trigger" type="button" data-upload="${i}" aria-label="${safe(t(photo ? 'replace' : 'upload') + ' · ' + label)}">
          ${photo ? photoFrame(photo) : `<span class="placeholder">${icon('plus')}<span>${safe(t('upload'))} · ${safe(label)}</span></span>`}
          ${photo ? `<span class="photo-badge">${icon('camera')}${safe(label)}</span>` : ''}
        </button>
        ${photo?.file ? `<button class="button button-quiet remove-local" type="button" data-remove-photo="${i}" aria-label="${safe(t('removePhoto') + ' · ' + label)}">${t('removePhoto')}</button>` : ''}
        <input hidden type="file" id="photo-${i}" accept="${imageTypes.join(',')}">
      </div>`;
    }).join('');
  }

  async function uploadPhoto(i, file) {
    if (!file) return;
    const revision = ++uploadVersion[i];
    const showError = key => {
      $('photo-message').textContent = t(key);
      $('photo-settings').open = true;
      if (view === 'design') {
        photoDesigner.showUploadError(key);
        $('design-content').querySelector('[data-pick]')?.focus({ preventScroll: true });
      }
    };
    const extension = file.name.match(/\.([^.]+)$/)?.[1].toLowerCase();
    const type = !file.type || file.type === 'application/octet-stream' ? imageTypesByExtension.get(extension) : file.type;
    if (!imageTypes.includes(type) || file.size > 20 * 1024 * 1024) {
      showError('jpeg');
      return;
    }
    if (file.type !== type) file = new File([file], file.name, { type, lastModified: file.lastModified });
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      URL.revokeObjectURL(url);
      if (revision === uploadVersion[i]) showError('badImage');
      return;
    }
    if (revision !== uploadVersion[i]) {
      URL.revokeObjectURL(url);
      return;
    }
    if (source === 'sample') {
      const nextView = view;
      loadPersonal();
      view = nextView;
    }
    photoDesigner.reset(i);
    if (photos[i]) URL.revokeObjectURL(photos[i].url);
    photos[i] = { url, file, angle: i, ratio: image.naturalWidth / image.naturalHeight, corners: [] };
    activeAngle = i;
    $('photo-message').textContent = '';
    renderPhotos();
    renderResults();
    saveProject(true);
    const trigger = view === 'design' ? $('design-content').querySelector('[data-pick]')
      : view === 'photo' ? $('results-content').querySelector('[data-align], [data-pick-angle]')
      : $('photo-pickers').querySelector(`[data-upload="${i}"]`);
    trigger?.focus({ preventScroll: true });
  }

  function renderInventory() {
    if (!room) return;
    const add = $('add-item');
    const empty = room.furniture.length === 0;
    add.classList.toggle('button-primary', empty);
    add.classList.toggle('button-quiet', !empty);
    add.querySelector('[data-t]').textContent = t(empty ? 'firstPiece' : 'add');
    $('furniture-help').hidden = !empty;
    $('inventory').innerHTML = room.furniture.map(item => {
      const [fill, , ink] = colors[item.type];
      return `<div class="item" style="--piece-fill:${fill};--piece-ink:${ink}">
        <button class="item-edit" data-edit="${item.id}" type="button" aria-label="${safe(t('editItem', { name: nameOf(item) }))}">
          <span class="item-swatch">${icon(item.type)}</span><span class="item-name">${safe(nameOf(item))}</span>
          <span class="item-size"><bdi>${number(item.w)} × ${number(item.d)}</bdi></span>
        </button>
        <button class="icon-button" data-lock="${item.id}" type="button" aria-pressed="${item.fixed}"
          aria-label="${safe(t('lockItem') + ' · ' + nameOf(item))}" title="${safe(t(item.fixed ? 'unlockItem' : 'lockItem'))}">${icon(item.fixed ? 'lock' : 'unlock')}</button>
      </div>`;
    }).join('');
  }

  function field(key, label, value, min, max) {
    return `<label class="full-field"><span>${t(label)}</span><span class="field">
      <input type="text" name="${key}" required data-min="${min}" data-max="${max}" value="${value}" inputmode="numeric">
      <span>${t('cm')}</span></span></label>`;
  }

  function select(key, label, choices, value) {
    return `<label class="full-field"><span>${t(label)}</span><span class="field"><select name="${key}">
      ${choices.map(choice => `<option value="${choice}"${choice === value ? ' selected' : ''}>${t(choice)}</option>`).join('')}
      </select></span></label>`;
  }

  function showEditor(kind, id) {
    edit = { kind, id };
    $('editor-error').hidden = true;
    $('remove-furniture').hidden = !id;
    $('save-editor').textContent = t(kind === 'furniture' && !id ? 'savePiece' : 'save');
    if (kind === 'furniture') {
      const item = room.furniture.find(piece => piece.id === id) ||
        { name: '', type: 'other', w: '', d: '', x: 0, y: 0, clearance: 0, front: 'bottom', fixed: false };
      $('editor-title').textContent = id ? t('editItem', { name: nameOf(item) }) : t('add');
      $('editor-fields').innerHTML = `
        ${select('type', 'type', types, item.type)}
        <div class="form-pair">${field('w', 'width', item.w, 10, 900)}${field('d', 'depth', item.d, 10, 900)}</div>
        <label class="full-field"><span>${t('furnitureName')} <small>(${t('optional')})</small></span>
          <span class="field"><input type="text" name="name" maxlength="30" value="${safe(item.name)}"></span></label>
        <label class="check-field"><input type="checkbox" name="fixed"${item.fixed ? ' checked' : ''}>${t('lockItem')}</label>
        <details class="opening-details" id="furniture-placement"${item.fixed ? ' open' : ''}>
          <summary>${t('placementDetails')}</summary>
          <div class="editor-group"><p>${t('locationHelp')}</p>
            <div class="form-pair">${field('x', 'x', item.x, 0, 900)}${field('y', 'y', item.y, 0, 900)}</div>
            <div class="form-pair">${field('clearance', 'clear', item.clearance, 0, 250)}${select('front', 'front', engine.walls, item.front)}</div>
          </div>
        </details>`;
    } else {
      const window = room.window || { wall: 'top', offset: 0, size: 100 };
      const group = (name, data) => `<fieldset><legend>${t(name)}</legend>
        ${select(name + 'Wall', 'wall', engine.walls, data.wall)}
        <div class="form-pair">${field(name + 'Offset', 'offset', data.offset, 0, 899)}${field(name + 'Size', 'span', data.size, 30, 900)}</div></fieldset>`;
      $('editor-title').textContent = t('openings');
      $('editor-fields').innerHTML = `<div class="editor-group"><p>${t('openingHelp')}</p>${group('door', room.door)}
        <label class="check-field"><input type="checkbox" name="noWindow"${room.window ? '' : ' checked'}>${t('noWindow')}</label>
        <div id="window-fields"${room.window ? '' : ' hidden'}>${group('window', window)}</div></div>`;
      $('window-fields').firstElementChild.disabled = !room.window;
    }
    $('editor').showModal();
    $('editor-fields').querySelector('select')?.focus();
  }

  function saveEditor(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const numeric = key => parseDimension(data.get(key) || '');
    for (const input of form.querySelectorAll('input[data-min]:not(:disabled)')) {
      const value = numeric(input.name);
      if (!Number.isInteger(value) || value < Number(input.dataset.min) || value > Number(input.dataset.max)) {
        $('editor-error').textContent = t('editorDimension', { min: number(Number(input.dataset.min)), max: number(Number(input.dataset.max)) });
        $('editor-error').hidden = false;
        const details = input.closest('details');
        if (details) details.open = true;
        input.focus();
        return;
      }
    }
    if (edit.kind === 'furniture') {
      const item = { id: edit.id || crypto.randomUUID?.() || `piece-${Date.now()}`, name: data.get('name').trim(),
        type: data.get('type'), fixed: data.has('fixed'), w: numeric('w'), d: numeric('d'), x: numeric('x'),
        y: numeric('y'), clearance: numeric('clearance'), front: data.get('front') };
      const index = room.furniture.findIndex(piece => piece.id === item.id);
      if (index >= 0) room.furniture[index] = { ...room.furniture[index], ...item };
      else room.furniture.push(item);
      renderInventory();
    } else {
      const opening = (key) => ({ wall: data.get(key + 'Wall'), offset: numeric(key + 'Offset'), size: numeric(key + 'Size') });
      const door = opening('door');
      const window = data.has('noWindow') ? null : opening('window');
      if (!validOpenings({ ...settingsRoom(), door, window })) {
        $('editor-error').textContent = t('badOpenings');
        $('editor-error').hidden = false;
        return;
      }
      room.door = door;
      room.window = window;
    }
    $('editor').close();
    if (rememberSettings()) {
      markDirty();
      saveProject(true);
    }
    focusAfterEditor();
  }

  function focusAfterEditor() {
    const target = edit.kind === 'openings' ? $('openings-button')
      : [...$('inventory').querySelectorAll('[data-edit]')].find(button => button.dataset.edit === edit.id) || $('add-item');
    target.focus({ preventScroll: true });
  }

  function validOpenings(candidate) {
    const { door, window } = candidate;
    if (door.wall === window?.wall && door.offset < window.offset + window.size &&
        window.offset < door.offset + door.size) return false;
    return [candidate.door, candidate.window].filter(Boolean).every(opening =>
      opening.offset >= 0 && opening.offset + opening.size <= engine.wallLength(candidate, opening.wall) &&
      (opening !== candidate.door || opening.size <= (opening.wall === 'top' || opening.wall === 'bottom' ? candidate.depth : candidate.width)));
  }

  async function generate(scroll = false) {
    const candidate = settingsRoom();
    const invalidDimension = ['width', 'depth'].find(key => !validRoomDimension(candidate[key]));
    if (invalidDimension) {
      setNotice('badRoom');
      $('room-' + invalidDimension).focus();
      return;
    }
    if (!candidate.furniture.length) return;
    if (!validOpenings(candidate)) {
      setNotice('badOpenings');
      $('openings-button').closest('details').open = true;
      $('openings-button').focus();
      return;
    }
    calculation?.abort();
    const job = new AbortController();
    calculation = job;
    const revision = ++renderRevision;
    setNotice();
    renderResults();
    const goals = { light: Boolean(candidate.window) && candidate.furniture.some(item => item.type === 'desk') && $('goal-light').checked,
      space: $('goal-space').checked };
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    if (revision !== renderRevision) return;
    let calculated;
    try {
      calculated = await calculateRoomLayouts(candidate, goals, job.signal);
    } catch {
      if (revision !== renderRevision) return;
      calculated = { error: 'planError' };
    }
    if (revision !== renderRevision) return;
    calculation = null;
    if (calculated.error) {
      dirty = true;
      const item = candidate.furniture.find(piece => piece.id === calculated.id);
      setNotice(calculated.error, item ? { name: nameOf(item) } : {});
      renderResults();
      return;
    }
    result = { room: candidate, layouts: calculated.layouts };
    dirty = false;
    if (scroll) view = 'plan';
    renderResults();
    saveProject(true);
    if (scroll) $('results-heading').focus();
  }

  function planGraphic(layout, candidate, index, title, numbered = false) {
    const { width, depth } = candidate;
    const scale = Math.max(width, depth) / 420;
    const margin = 31 * scale;
    const font = 12 * scale;
    const rect = ({ x, y, w, d }, attributes) => `<rect x="${x}" y="${y}" width="${w}" height="${d}" ${attributes}/>`;
    const line = ([x, y], [x2, y2], attributes) => `<line x1="${x}" y1="${y}" x2="${x2}" y2="${y2}" ${attributes}/>`;
    const point = ([x, y]) => `${x} ${y}`;
    const text = (x, y, value, attributes = '') => `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle" ${attributes}>${safe(value)}</text>`;
    const { door, window } = candidate;
    const hinge = engine.wallPoint(candidate, door.wall, door.offset);
    const closed = engine.wallPoint(candidate, door.wall, door.offset + door.size);
    const open = engine.wallPoint(candidate, door.wall, door.offset, door.size);
    const positive = Number(['top', 'right'].includes(door.wall));
    const bedShape = (piece, stroke) => {
      const { x, y, w, d } = piece;
      const pad = 7 * scale;
      if (Math.min(w, d) < 30 * scale) return '';
      const pillow = piece.turn % 2
        ? { x: piece.turn === 1 ? x + w - 24 * scale : x + pad, y: y + pad, w: 17 * scale, d: d - 2 * pad }
        : { x: x + pad, y: piece.turn === 2 ? y + d - 24 * scale : y + pad, w: w - 2 * pad, d: 17 * scale };
      return rect(pillow, `rx="3" fill="#fffaee" stroke="${stroke}" stroke-opacity=".35"`);
    };
    const pieces = layout.pieces.map(piece => {
      const [fill, stroke, ink] = colors[piece.type];
      const pieceNumber = number(candidate.furniture.findIndex(item => item.id === piece.id) + 1);
      const title = nameOf(piece);
      const label = `${pieceNumber} · ${title.length > 12 ? title.slice(0, 11) + '…' : title}`;
      const short = Math.min(piece.w, piece.d) >= 30 * scale;
      const labelSize = Math.min(font, Math.max(font * 0.62, (piece.w - 6 * scale) / (label.length * 0.58)));
      return `<g><title>${safe(title + ' · ' + (piece.fixed ? t('fixed') : t('movable')))}</title>
        ${rect(piece, `rx="${4 * scale}" fill="${fill}" stroke="${stroke}" stroke-width="${1.5 * scale}"`)}
        ${piece.type === 'bed' ? bedShape(piece, stroke) : ''}
        ${numbered || !short ? text(piece.x + piece.w / 2, piece.y + piece.d / 2, pieceNumber, `fill="${ink}" font-size="${font}" font-weight="700" stroke="#fffefa" stroke-width="${scale * 2}" paint-order="stroke"`)
          : text(piece.x + piece.w / 2, piece.y + piece.d / 2, label, `fill="${ink}" font-size="${labelSize}" font-weight="700" direction="${language === 'fa' ? 'rtl' : 'ltr'}"`)}
        </g>`;
    }).join('');
    const zones = layout.pieces.map(engine.accessZone).filter(Boolean).map(zone =>
      rect(zone, `fill="#eeeaf6" stroke="#9589a9" stroke-dasharray="${4 * scale} ${3 * scale}" stroke-width="${scale}"`)).join('');
    const clear = layout.open.w > 0 && layout.open.d > 0 ? rect(layout.open,
      `fill="#dceade" fill-opacity=".92" stroke="#698e75" stroke-dasharray="${5 * scale} ${4 * scale}" stroke-width="${1.3 * scale}" rx="${3 * scale}"`) : '';
    const dimensionLine = `stroke="#91a295" stroke-width="${scale}"`;
    return `<svg class="floor-plan" viewBox="${-margin} ${-margin} ${width + 2 * margin} ${depth + 2 * margin}"
        role="img" aria-label="${safe(t('viewPlan', { name: title }))}" xmlns="http://www.w3.org/2000/svg">
      <defs><pattern id="grid-${index}" width="${20 * scale}" height="${20 * scale}" patternUnits="userSpaceOnUse">
        <path d="M ${20 * scale} 0 H 0 V ${20 * scale}" fill="none" stroke="#e5e9db" stroke-width="${scale}"/></pattern></defs>
      ${rect({ x: 0, y: 0, w: width, d: depth }, 'fill="#fcfbf4"')}
      ${rect({ x: 0, y: 0, w: width, d: depth }, `fill="url(#grid-${index})" stroke="#526b5a" stroke-width="${3 * scale}"`)}
      ${line([0, -17 * scale], [width, -17 * scale], dimensionLine)}
      ${line([0, -21 * scale], [0, -13 * scale], dimensionLine)}
      ${line([width, -21 * scale], [width, -13 * scale], dimensionLine)}
      ${line([-17 * scale, 0], [-17 * scale, depth], dimensionLine)}
      ${line([-21 * scale, 0], [-13 * scale, 0], dimensionLine)}
      ${line([-21 * scale, depth], [-13 * scale, depth], dimensionLine)}
      ${text(width / 2, -17 * scale, `${number(width)} ${t('cm')}`, `font-size="${font}" fill="#405648" stroke="#f2f4eb" stroke-width="${6 * scale}" paint-order="stroke"`)}
      ${text(-17 * scale, depth / 2, `${number(depth)} ${t('cm')}`, `font-size="${font}" fill="#405648" stroke="#f2f4eb" stroke-width="${6 * scale}" paint-order="stroke" transform="rotate(-90 ${-17 * scale} ${depth / 2})"`)}
      ${clear}${zones}
      <path d="M${point(hinge)} L${point(closed)} A${door.size} ${door.size} 0 0 ${positive} ${point(open)} Z" fill="#f3e7d0"/>
      ${line(hinge, closed, `stroke="#fcfbf4" stroke-width="${5 * scale}"`)}
      <path d="M${point(closed)} A${door.size} ${door.size} 0 0 ${positive} ${point(open)}" fill="none" stroke="#998260" stroke-dasharray="${4 * scale} ${3 * scale}" stroke-width="${scale}"/>
      ${line(hinge, open, `stroke="#886a41" stroke-width="${2 * scale}"`)}
      ${window ? line(engine.wallPoint(candidate, window.wall, window.offset), engine.wallPoint(candidate, window.wall, window.offset + window.size),
        `stroke="#6da4a4" stroke-width="${6 * scale}" stroke-linecap="round"`) : ''}
      ${pieces}
    </svg>`;
  }

  function projection(photo, layout, candidate) {
    const project = engine.perspective(photo.corners);
    if (!project) return '';
    const width = 800;
    const height = width / photo.ratio;
    const place = (x, y) => {
      const [u, v] = project(x / candidate.width, y / candidate.depth);
      return [u * width, v * height];
    };
    const overlay = layout.pieces.map(piece => {
      const points = [place(piece.x, piece.y), place(piece.x + piece.w, piece.y),
        place(piece.x + piece.w, piece.y + piece.d), place(piece.x, piece.y + piece.d)];
      const [cx, cy] = place(piece.x + piece.w / 2, piece.y + piece.d / 2);
      const [fill, stroke, ink] = colors[piece.type];
      return `<g>
        <polygon points="${points.map(p => p.join(',')).join(' ')}" fill="${fill}" fill-opacity=".64" stroke="${stroke}" stroke-width="3"/>
        <text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="middle" font-size="24" font-weight="750"
          fill="${ink}" stroke="#fffefa" stroke-width="5" paint-order="stroke">${safe(nameOf(piece))}</text></g>`;
    }).join('');
    return `<svg class="projection" viewBox="0 0 ${width} ${height}" aria-hidden="true">${overlay}</svg>`;
  }

  function metrics(layout) {
    const wardrobe = layout.pieces.some(piece => piece.type === 'wardrobe' && piece.clearance > 0);
    return `<div class="metrics">
      <div class="metric"><span>${t('centre')}</span><strong>${number(layout.area, 1)} ${t('m2')}</strong></div>
      ${layout.daylight === null ? '' : `<div class="metric"><span>${t('deskWindow')}</span><strong>${number(layout.daylight)} ${t('cm')}</strong></div>`}
      </div>
      <div class="verified"><span>${icon('check')}${t('doorsClear')}</span>
      ${wardrobe ? `<span>${icon('check')}${t('cabinetClear')}</span>` : ''}</div>`;
  }

  function comparison(layout, reference) {
    if (!reference) return '';
    const rounded = value => Math.round(value * 10);
    const difference = (rounded(layout.area) - rounded(reference.area)) / 10;
    return t(difference > 0 ? 'spaceMore' : difference < 0 ? 'spaceLess' : 'spaceEqual',
      { amount: number(Math.abs(difference), 1) });
  }

  function exportPlan(print) {
    const layout = result?.layouts[selectedPlan];
    if (!layout || dirty) return;
    const candidate = result.room;
    const title = t('planTitle', { n: number(selectedPlan + 1), name: t(layout.focus) });
    const plan = planGraphic(layout, candidate, 'export', title, true);
    const dimensions = t('roomSize', { width: number(candidate.width), depth: number(candidate.depth) });
    const items = candidate.furniture.map((item, index) => {
      const piece = layout.pieces.find(entry => entry.id === item.id);
      return {
        name: `${number(index + 1)}. ${nameOf(piece)}`,
        size: t('roomSize', { width: number(piece.w), depth: number(piece.d) }),
        location: t('pieceLocation', { x: number(piece.x), y: number(piece.y) })
      };
    });
    if (print) {
      const sheet = $('print-plan');
      sheet.innerHTML = `<h1>${safe(title)}</h1><p>${safe(dimensions)}</p>${plan}
        <p>${t('exportReference')}</p>
        <table><thead><tr>${['furniture', 'dimensions', 'placement'].map(key => `<th scope="col">${t(key)}</th>`).join('')}</tr></thead>
        <tbody>${items.map(item => `<tr><th scope="row">${safe(item.name)}</th><td>${safe(item.size)}</td><td>${safe(item.location)}</td></tr>`).join('')}</tbody></table>`;
      sheet.hidden = false;
      window.print();
      return;
    }
    const height = 493 + 59 * items.length;
    const direction = language === 'fa' ? 'rtl' : 'ltr';
    const start = language === 'fa' ? 620 : 20;
    const line = (y, value, size, weight = 400) =>
      `<text x="${start}" y="${y}" direction="${direction}" text-anchor="start" font-size="${size}" font-weight="${weight}">${safe(value)}</text>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="${height}" viewBox="0 0 640 ${height}" xml:lang="${language}" font-family="Tahoma, Arial, sans-serif" fill="#1d3129">
      <title>${safe(title)}</title><rect width="640" height="${height}" fill="#f5f4ed"/>
      ${line(40, title, 23, 700)}${line(67, dimensions, 16)}
      ${plan.replace('<svg ', '<svg x="20" y="82" width="600" height="337" ')}
      ${line(442, t('exportReference'), 15)}
      ${items.map((item, index) => {
        const top = 458 + index * 59;
        return `<line x1="20" x2="620" y1="${top}" y2="${top}" stroke="#d9dcd0"/>
          ${line(top + 21, item.name, 16, 700)}${line(top + 43, `${item.size} · ${item.location}`, 15)}`;
      }).join('')}</svg>`;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    link.download = `setaroom-plan-${selectedPlan + 1}.svg`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  const defaultCamera = { angle: -28, tilt: 52 };
  const camera = { ...defaultCamera };
  const furnitureHeights = { bed: 50, desk: 75, wardrobe: 185, other: 65 };

  function roomModel(layout, candidate, title) {
    const { width, depth } = candidate;
    const tallest = Math.max(...layout.pieces.map(piece => furnitureHeights[piece.type]));
    const unit = 66 / Math.max(width, depth, tallest * 1.4);
    const length = cm => `${cm * unit}cqw`;
    const mark = (opening, color) => {
      if (!opening) return '';
      const [x1, y1] = engine.wallPoint(candidate, opening.wall, opening.offset);
      const [x2, y2] = engine.wallPoint(candidate, opening.wall, opening.offset + opening.size);
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="8"/>`;
    };
    const { door } = candidate;
    const hinge = engine.wallPoint(candidate, door.wall, door.offset);
    const closed = engine.wallPoint(candidate, door.wall, door.offset + door.size);
    const open = engine.wallPoint(candidate, door.wall, door.offset, door.size);
    const sweep = Number(['top', 'right'].includes(door.wall));
    const clear = layout.open;
    const pieces = layout.pieces.map(piece => {
      const [fill, shade, ink] = colors[piece.type];
      const label = number(candidate.furniture.findIndex(item => item.id === piece.id) + 1);
      const faces = ['top', 'left', 'right', 'front', 'back'];
      return `<div class="model-piece" style="--x:${length(piece.x)};--y:${length(piece.y)};
          --w:${length(piece.w)};--d:${length(piece.d)};--h:${length(furnitureHeights[piece.type])};
          --fill:${fill};--shade:${shade};--ink:${ink}">
        ${faces.map(face => `<span class="model-${face}">${face === 'top' ? label : ''}</span>`).join('')}
        </div>`;
    }).join('');
    const description = layout.pieces.map(piece => {
      const label = number(candidate.furniture.findIndex(item => item.id === piece.id) + 1);
      return `${label}. ${nameOf(piece)}`;
    }).join(' · ');
    return `<figure class="model-figure">
      <div class="model-stage" role="img" aria-label="${safe(t('threeRoom', { name: title }) + ' · ' + description)}">
        <div class="model-floor" aria-hidden="true" style="--room-w:${length(width)};--room-d:${length(depth)};
          --angle:${camera.angle}deg;--tilt:${camera.tilt}deg">
          <svg viewBox="0 0 ${width} ${depth}">
            <rect x="${clear.x}" y="${clear.y}" width="${clear.w}" height="${clear.d}"
              fill="#c6dcc5" fill-opacity=".72" stroke="#698e75" stroke-dasharray="5 4"/>
            <path d="M${hinge.join(' ')} L${closed.join(' ')} A${door.size} ${door.size} 0 0 ${sweep} ${open.join(' ')} Z"
              fill="#f3e7d0" stroke="#998260" stroke-dasharray="4 3"/>
            ${mark(door, '#b38358')}${mark(candidate.window, '#448383')}
          </svg>
          ${pieces}
        </div>
      </div>
      <figcaption class="model-caption">${safe(description)}</figcaption>
    </figure>`;
  }

  function renderResults() {
    const hasPlan = Boolean(result && !dirty);
    const generateButton = $('generate');
    generateButton.hidden = !room.furniture.length;
    generateButton.disabled = Boolean(calculation);
    generateButton.querySelector('[data-t]').textContent = t(calculation ? 'generating' : 'generate');
    $('results-heading').textContent = t(view === 'design' || hasPlan ? 'layouts' : 'preview');
    $('three-tab').setAttribute('aria-pressed', view === 'three');
    $('plan-tab').setAttribute('aria-pressed', view === 'plan');
    $('photo-tab').setAttribute('aria-pressed', view === 'photo');
    $('design-tab').setAttribute('aria-pressed', view === 'design');
    $('design-content').hidden = view !== 'design';
    $('results-content').hidden = view === 'design';
    if (view === 'design') {
      $('result-summary').textContent = '';
      photoDesigner.render();
      return;
    }
    const output = $('results-content');
    const summary = $('result-summary');
    const photo = photos[activeAngle];
    const controls = view === 'three' && hasPlan ? `<div class="model-controls">
      <label>${t('threeAngle')} <input type="range" dir="ltr" data-camera="angle" min="-180" max="180" value="${camera.angle}"></label>
      <label>${t('threeTilt')} <input type="range" dir="ltr" data-camera="tilt" min="15" max="72" value="${camera.tilt}"></label>
      <button class="button button-quiet" type="button" data-reset-camera>${t('threeReset')}</button>
      </div>` : view === 'photo' ? `<div class="overlay-controls">
      <div class="angle-switch" role="group" aria-label="${t('photos')}">
        ${photos.map((_, i) => `<button type="button" data-angle="${i}" aria-pressed="${i === activeAngle}">${t('angle', { n: number(i + 1) })}</button>`).join('')}
      </div>
      ${photo ? `<button class="text-button" type="button" data-align>${icon('target')}${t(photo.corners.length ? 'realign' : 'alignAction')}</button>`
        : `<button class="button button-quiet" type="button" data-pick-angle>${icon('camera')}${t('upload')}</button>`}
      </div><p class="overlay-help">${!photo ? t('overlayNeedsPhoto') : photo.sample ? t('demoOverlay') : photo.corners.length ? '' : t('photoHelp')}</p>` : '';
    if (!hasPlan) {
      summary.textContent = '';
      const failed = ['noFit', 'invalidFixed', 'planError'].includes(notice?.key);
      const candidate = settingsRoom();
      const drawing = view === 'plan' && [candidate.width, candidate.depth].every(validRoomDimension) && validOpenings(candidate)
        ? planGraphic({ pieces: [], open: { w: 0, d: 0 } }, candidate, 'preview', t('previewTitle'))
        : '';
      const hasFurniture = Boolean(room.furniture.length);
      const title = failed ? 'noResult' : calculation ? 'generating' : hasFurniture ? 'readyTitle' : 'noFurniture';
      const help = failed ? safe(t(notice.key, notice.args))
        : calculation ? '' : t(hasFurniture ? 'readyHelp' : 'previewAddHelp');
      output.innerHTML = `${controls}<div class="empty room-preview">
        ${drawing || icon('room')}
        <h3>${t(title)}</h3>
        ${help ? `<p>${help}</p>` : ''}
        </div>`;
      return;
    }
    const { layouts, room: candidate } = result;
    summary.textContent = t(layouts.length === 2 ? 'countBoth' : 'countOne', {
      room: t(source === 'sample' ? 'sampleLabel' : 'ownLabel'), width: number(candidate.width), depth: number(candidate.depth)
    });
    const cards = layouts.map((layout, index) => {
      const title = t(layout.focus);
      const preview = view === 'three' ? roomModel(layout, candidate, title) : view === 'photo' && photo
        ? `<div class="photo-result">${photoFrame(photo, projection(photo, layout, candidate))}</div>`
        : `<figure class="plan-figure">${planGraphic(layout, candidate, index, title)}</figure>`;
      const chosen = selectedPlan === index;
      return `<article class="option" data-selected="${chosen}"><div class="option-top">
        <h3>${t('planTitle', { n: number(index + 1), name: title })}</h3>
        ${index ? `<p class="plan-comparison">${comparison(layout, layouts[0])}</p>` : ''}
        </div>${preview}${metrics(layout)}
        ${view === 'plan' ? `<div class="plan-action"><button type="button" class="button button-quiet" data-select-plan="${index}" aria-pressed="${chosen}"
          aria-label="${safe(t('chooseNamedPlan', { n: number(index + 1) }))}">${chosen ? icon('check') + t('selected') : t('selectPlan')}</button></div>` : ''}</article>`;
    }).join('');
    const foot = view === 'photo' ? `<p class="overlay-note">${t('overlayNote')}</p>`
      : `<div class="legend"><span><i class="legend-zone"></i>${t('legendZone')}</span>
        <span><i class="legend-swing"></i>${t('legendSwing')}</span>
        ${candidate.window ? `<span><i class="legend-window"></i>${t('legendWindow')}</span>` : ''}</div>`;
    const exportActions = view === 'plan' && selectedPlan !== null
      ? `<div class="export-actions"><button type="button" class="button button-primary" data-export>${t('exportImage')}</button><button type="button" class="button button-quiet" data-print>${t('printPlan')}</button></div>`
      : '';
    output.innerHTML = `${controls}<div class="option-grid">${cards}</div>${exportActions}${foot}`;
  }

  function alignmentDots(points, cursor, ratio) {
    const w = 800;
    const h = w / ratio;
    const marker = ([x, y], index) => `<circle cx="${x * w}" cy="${y * h}" r="13" fill="var(--accent)" stroke="#fff" stroke-width="2"/>
      <text x="${x * w}" y="${y * h}" dominant-baseline="middle" text-anchor="middle" fill="#fff" font-size="16" font-weight="750">${letters[index]}</text>`;
    const vertices = points.map(([x, y]) => `${x * w},${y * h}`).join(' ');
    const shape = points.length === 4 ? 'polygon' : 'polyline';
    const cursorShape = cursor ? `<circle cx="${cursor[0] * w}" cy="${cursor[1] * h}" r="8" fill="none" stroke="#fff" stroke-width="3"/>
      <circle cx="${cursor[0] * w}" cy="${cursor[1] * h}" r="11" fill="none" stroke="var(--accent)" stroke-width="2"/>` : '';
    return `<svg class="projection" viewBox="0 0 ${w} ${h}" aria-hidden="true">
      <${shape} points="${vertices}" fill="${points.length === 4 ? '#b7dec14d' : 'none'}" stroke="#fff" stroke-width="3" stroke-dasharray="7 5"/>
      ${points.map(marker).join('')}${cursorShape}</svg>`;
  }

  function renderAlignment(refocus = false) {
    const photo = photos[activeAngle];
    const { points, cursor } = calibration;
    const active = points.length;
    const valid = engine.perspective(points);
    const names = [[17, 17], [103, 17], [103, 73], [17, 73]].map(([x, y], i) => {
      return `<circle cx="${x}" cy="${y}" r="10" fill="${active === i ? 'var(--accent)' : 'var(--accent-soft)'}"/>
        <text x="${x}" y="${y + 4}" fill="${active === i ? 'white' : 'var(--accent)'}" text-anchor="middle" font-size="11" font-weight="750">${letters[i]}</text>`;
    }).join('');
    const frame = photoFrame(photo, alignmentDots(points, cursor, photo.ratio));
    $('alignment-photo').innerHTML = frame.replace('class="photo-frame', 'role="button" tabindex="0" aria-describedby="alignment-status keyboard-alignment" class="photo-aim photo-frame');
    $('alignment-map').innerHTML = `<svg class="align-map" viewBox="0 0 120 90" aria-hidden="true">
      <rect x="17" y="17" width="86" height="56" fill="var(--paper)" stroke="var(--muted)"/>${names}</svg>`;
    $('alignment-status').textContent = active < 4 ? t('selectCorner', { letter: letters[active] }) : t(valid ? 'validPoints' : 'invalidPoints');
    $('alignment-photo').firstElementChild.setAttribute('aria-label', $('alignment-status').textContent);
    $('save-alignment').disabled = !valid;
    if (refocus) $('alignment-photo').firstElementChild.focus({ preventScroll: true });
  }

  function addCorner(point) {
    if (calibration.points.length === 4) return;
    calibration.points.push(point);
    renderAlignment(true);
  }

  document.querySelectorAll('[data-icon]').forEach(node => { node.innerHTML = svgIcon(node.dataset.icon); });
  const locale = $('language').closest('.locale');
  const languageOptions = $('language-options');
  function showLanguages(open) {
    languageOptions.hidden = !open;
    $('language').setAttribute('aria-expanded', open);
  }
  $('language').addEventListener('click', () => showLanguages(languageOptions.hidden));
  languageOptions.addEventListener('click', event => {
    const option = event.target.closest('[data-language]');
    if (!option) return;
    setLanguage(option.dataset.language);
    showLanguages(false);
    $('language').focus();
    try { localStorage.setItem('keep-shift-language', language); } catch { /* Storage is optional. */ }
    if (requestedLanguage && location.protocol !== 'file:') {
      const url = new URL(location.href);
      url.searchParams.delete('lang');
      window.history.replaceState(window.history.state, '', url);
    }
  });
  locale.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !languageOptions.hidden) {
      showLanguages(false);
      $('language').focus();
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const options = Array.from(languageOptions.children);
      const current = options.indexOf(document.activeElement);
      showLanguages(true);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const target = current < 0 ? languageOptions.querySelector('[aria-pressed="true"]')
        : options[(current + step + options.length) % options.length];
      target.focus();
    }
  });
  locale.addEventListener('focusout', event => {
    if (!locale.contains(event.relatedTarget)) showLanguages(false);
  });
  document.addEventListener('pointerdown', event => {
    if (!languageOptions.hidden && !locale.contains(event.target)) showLanguages(false);
  });
  function showGallery(enabled) {
    document.querySelector('.room-gallery').hidden = !enabled;
    $('hero-comparison').hidden = enabled;
    $('show-gallery').setAttribute('aria-pressed', enabled);
    $('show-comparison').setAttribute('aria-pressed', !enabled);
  }
  $('show-gallery').onclick = () => showGallery(true);
  $('show-comparison').onclick = () => showGallery(false);
  function updateGalleryDescription() {
    const gallery = document.querySelector('.room-gallery');
    gallery.querySelector('img').alt = t('roomAngle' + gallery.dataset.angle);
  }

  document.querySelector('.gallery-angles').addEventListener('click', event => {
    const selected = event.target.closest('[data-gallery-angle]');
    if (!selected) return;
    document.querySelector('.room-gallery').dataset.angle = selected.dataset.galleryAngle;
    updateGalleryDescription();
    for (const button of selected.parentElement.children) {
      button.setAttribute('aria-pressed', String(button === selected));
    }
  });
  $('sample-button').addEventListener('click', () => loadSample(true));
  $('start-photo-design').addEventListener('click', () => {
    if (source === 'sample') loadPersonal();
    view = 'design';
    renderResults();
    $('design-tab').focus();
    $('design-tab').scrollIntoView({ block: 'start' });
    if (!photos[activeAngle]?.file) $('photo-' + activeAngle).click();
  });
  $('start-planning').addEventListener('click', event => {
    if ($('personal-button').disabled) return;
    event.preventDefault();
    if (source === 'sample') loadPersonal();
    showPlan();
    $('room-width').focus({ preventScroll: true });
    $('workspace').scrollIntoView();
  });
  $('see-layouts').addEventListener('click', showPlan);
  $('personal-button').addEventListener('click', () => loadPersonal(true));
  $('undo').addEventListener('click', () => {
    if (!history.length || source !== 'own') return;
    applySettings(history.pop());
    renderInventory();
    markDirty();
    saveProject(true);
    if ($('undo').disabled) $('project-label').focus({ preventScroll: true });
  });
  $('generate').addEventListener('click', () => generate(true));
  for (const id of ['room-width', 'room-depth', 'goal-light', 'goal-space']) {
    $(id).addEventListener('input', markDirty);
    $(id).addEventListener('change', () => {
      rememberSettings();
      saveProject(true);
    });
  }

  $('photo-pickers').addEventListener('click', event => {
    const button = event.target.closest('[data-upload]');
    if (button) $(`photo-${button.dataset.upload}`).click();
  });
  $('photo-pickers').addEventListener('change', event => {
    const input = event.target;
    uploadPhoto(Number(input.id.split('-')[1]), input.files[0]);
    input.value = '';
  });
  $('delete-project').addEventListener('click', () => askToDelete(null));
  document.addEventListener('click', event => {
    const remove = event.target.closest('[data-remove-photo]');
    if (remove) askToDelete(Number(remove.dataset.removePhoto));
  });
  $('cancel-delete').addEventListener('click', () => $('delete-dialog').close());
  $('confirm-delete').addEventListener('click', deleteLocalData);
  $('delete-dialog').addEventListener('cancel', event => {
    if (deleting) event.preventDefault();
  });
  $('inventory').addEventListener('click', event => {
    const editButton = event.target.closest('[data-edit]');
    if (editButton) return showEditor('furniture', editButton.dataset.edit);
    const lockButton = event.target.closest('[data-lock]');
    if (!lockButton) return;
    const item = room.furniture.find(piece => piece.id === lockButton.dataset.lock);
    item.fixed = !item.fixed;
    renderInventory();
    $('inventory').querySelector(`[data-lock="${item.id}"]`).focus({ preventScroll: true });
    rememberSettings();
    markDirty();
    saveProject(true);
  });
  $('add-item').addEventListener('click', () => {
    if (room.furniture.length >= 6) return setNotice('maxFurniture');
    showEditor('furniture');
  });
  $('openings-button').addEventListener('click', () => showEditor('openings'));
  $('close-editor').addEventListener('click', () => $('editor').close());
  $('editor-form').addEventListener('submit', saveEditor);
  $('editor-form').addEventListener('change', event => {
    if (event.target.name === 'noWindow') {
      $('window-fields').hidden = event.target.checked;
      $('window-fields').firstElementChild.disabled = event.target.checked;
    }
    if (event.target.name === 'fixed' && event.target.checked) $('furniture-placement').open = true;
  });
  $('remove-furniture').addEventListener('click', () => {
    room.furniture = room.furniture.filter(piece => piece.id !== edit.id);
    $('editor').close();
    renderInventory();
    rememberSettings();
    markDirty();
    saveProject(true);
    focusAfterEditor();
  });

  $('three-tab').addEventListener('click', () => { view = 'three'; renderResults(); });

  function updateCamera() {
    for (const floor of $('results-content').querySelectorAll('.model-floor')) {
      floor.style.setProperty('--angle', camera.angle + 'deg');
      floor.style.setProperty('--tilt', camera.tilt + 'deg');
    }
  }

  $('results-content').addEventListener('input', event => {
    const axis = event.target.dataset.camera;
    if (axis !== 'angle' && axis !== 'tilt') return;
    camera[axis] = event.target.valueAsNumber;
    updateCamera();
  });

  function showPlan() { view = 'plan'; renderResults(); }
  $('plan-tab').addEventListener('click', showPlan);
  $('design-tab').addEventListener('click', () => {
    const firstOwnPhoto = photos.findIndex(photo => photo?.file);
    if (!photos[activeAngle]?.file && firstOwnPhoto !== -1) {
      activeAngle = firstOwnPhoto;
      saveProject(true);
    }
    view = 'design';
    renderResults();
  });
  $('photo-tab').addEventListener('click', () => { view = 'photo'; renderResults(); });
  $('results-content').addEventListener('click', event => {
    if (event.target.closest('[data-reset-camera]')) {
      Object.assign(camera, defaultCamera);
      for (const input of $('results-content').querySelectorAll('[data-camera]')) {
        input.value = camera[input.dataset.camera];
      }
      updateCamera();
      return;
    }
    const angle = event.target.closest('[data-angle]');
    if (angle) {
      activeAngle = Number(angle.dataset.angle);
      renderResults();
      saveProject(true);
      $('results-content').querySelector(`[data-angle="${activeAngle}"]`).focus({ preventScroll: true });
    }
    if (event.target.closest('[data-pick-angle]')) $('photo-' + activeAngle).click();
    const choice = event.target.closest('[data-select-plan]');
    if (choice) {
      selectedPlan = Number(choice.dataset.selectPlan);
      renderResults();
      saveProject(true);
      $('results-content').querySelector(`[data-select-plan="${selectedPlan}"]`).focus({ preventScroll: true });
    }
    if (event.target.closest('[data-export]')) exportPlan(false);
    if (event.target.closest('[data-print]')) exportPlan(true);
    if (event.target.closest('[data-align]')) {
      calibration = { points: structuredClone(photos[activeAngle].corners), cursor: null };
      renderAlignment();
      $('photo-editor').showModal();
      $('alignment-photo').firstElementChild.focus({ preventScroll: true });
    }
  });
  $('close-photo-editor').addEventListener('click', () => $('photo-editor').close());
  $('reset-alignment').addEventListener('click', () => {
    calibration = { points: [], cursor: null };
    renderAlignment(true);
  });
  $('save-alignment').addEventListener('click', () => {
    if (!engine.perspective(calibration.points)) return;
    photos[activeAngle].corners = calibration.points;
    $('photo-editor').close();
    renderResults();
    saveProject(true);
    $('results-content').querySelector('[data-align]').focus({ preventScroll: true });
  });
  $('alignment-photo').addEventListener('click', event => {
    const frame = event.target.closest('.photo-frame');
    if (!frame) return;
    const bounds = frame.getBoundingClientRect();
    const point = [(event.clientX - bounds.left) / bounds.width, (event.clientY - bounds.top) / bounds.height];
    addCorner(point);
  });
  $('alignment-photo').addEventListener('keydown', event => {
    if (calibration.points.length === 4) return;
    const moves = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (moves[event.key]) {
      event.preventDefault();
      const cursor = calibration.cursor || [0.5, 0.5];
      const step = event.shiftKey ? 0.05 : 0.013;
      calibration.cursor = cursor.map((coordinate, i) => Math.min(1, Math.max(0, coordinate + moves[event.key][i] * step)));
      renderAlignment(true);
    } else if (['Enter', ' '].includes(event.key)) {
      event.preventDefault();
      addCorner(calibration.cursor || [0.5, 0.5]);
    }
  });

  const photoDesigner = createPhotoDesigner($('design-content'), () => {
    const measured = settingsRoom();
    const validSize = [measured.width, measured.depth].every(n => Number.isInteger(n) && n >= 150 && n <= 900);
    const goals = { daylight: $('goal-light').checked, openCentre: $('goal-space').checked };
    const starterRoom = { ...engine.sample, furniture: [], window: null };
    const customized = JSON.stringify(measured) !== JSON.stringify(starterRoom) || !goals.daylight || !goals.openCentre;
    const settings = source === 'own' && customized && validSize ? { room: measured, goals } : null;
    return { language, photos, activeAngle, settings };
  }, index => $('photo-' + index).click(), index => {
    activeAngle = index;
    saveProject(true);
  }, () => saveProject(true));

  window.addEventListener('afterprint', () => {
    $('print-plan').hidden = true;
    $('print-plan').replaceChildren();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && storageState === 'saving') flushProject();
  });
  window.addEventListener('pagehide', () => { if (storageState === 'saving') flushProject(); });

  async function initialize() {
    $('workspace').inert = true;
    $('language').disabled = true;
    try {
      const opened = await openRoomProject();
      const saved = await readRoomProject(opened);
      database = opened;
      personal = saved.project;
      storageGeneration = saved.generation;
      savedProjectExists = Boolean(personal);
      if (personal) {
        const savedRoom = personal.room;
        const validOpening = o => o && engine.walls.includes(o.wall) && Number.isFinite(o.offset) && Number.isFinite(o.size);
        if (!Array.isArray(savedRoom?.furniture) || !validOpening(savedRoom.door) ||
            (savedRoom.window && !validOpening(savedRoom.window)) ||
            !savedRoom.furniture.every(item => item && types.includes(item.type) && typeof item.id === 'string')) {
          throw new Error('Invalid saved project');
        }
        storageState = 'saved';
        loadPersonal();
      }
    } catch {
      // Preserve the unreadable record and keep the planner usable in memory.
      personal = null;
      source = 'sample';
      storageUnavailable = true;
      storageState = 'saveError';
    }
    if (!personal) loadSample();
    setLanguage(language);
    $('workspace').inert = false;
    $('language').disabled = false;
    $('sample-button').disabled = false;
    $('personal-button').disabled = false;
    $('start-photo-design').disabled = false;
    $('sample-tour').disabled = false;
    $('sample-tour').onclick = () => RoomTour.openSample(language, () => $('sample-tour'));
    if (location.hash === '#sample-tour') $('sample-tour').click();
  }
  initialize();
})();
