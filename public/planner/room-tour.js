const RoomTour = (() => {
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const copy = {
    fa: {title:'تور اتاق', close:'بستن', design:'عکس طرح', original:'عکس اصلی اتاق', panorama:'نمای ۳۶۰° تخمینی',
      hint:'ماوس را روی عکس حرکت بده یا با انگشت بکش. برای زوم از چرخ ماوس یا دو انگشت استفاده کن.',
      panoHint:'ماوس را به لبه‌های تصویر ببر تا بچرخی. این پانوراما از روی طرح ساخته شده و بخش‌های پنهان تخمینی‌اند.',
      disclosure:'ساخت نمای ۳۶۰°، تصویر طرح را به سرویس ویرایش تصویر می‌فرستد.', loading:'در حال آماده‌کردن نمای ۳۶۰°…',
      failed:'نمای ۳۶۰° آماده نشد. برای تلاش دوباره، همان گزینه را بزن.', reset:'نمای آغازین', zoom:'بزرگ‌نمایی', unzoom:'کوچک‌نمایی',
      credits:'اعتبار API حساب OpenAI تمام شده. پس از شارژ حساب، دوباره امتحان کن.',
      quota:'سهمیهٔ رایگان ساخت تصویر امروز تمام شده. فردا دوباره امتحان کن.', rateLimit:'تعداد درخواست‌ها زیاده. یک دقیقه دیگه امتحان کن.',
      nav:'انتخاب نما', keyboard:'کلیدهای جهت برای نگاه کردن، W A S D برای حرکت در پانوراما، و + و − برای زوم.'},
    en: {title:'Room tour', close:'Close', design:'Design photo', original:'Original room photo', panorama:'Estimated 360° view',
      hint:'Move the mouse over the photo or swipe to explore. Scroll or pinch to zoom.',
      panoHint:'Move the mouse toward an edge to turn. This panorama extends the design with estimated views of unseen areas.',
      disclosure:'Creating the 360° view sends the design to the image editing service.', loading:'Preparing the 360° view…',
      failed:'The 360° view could not be loaded. Select it again to retry.', reset:'Reset view', zoom:'Zoom in', unzoom:'Zoom out',
      credits:'The OpenAI API balance is empty. Add API credits in OpenAI Billing and try again.',
      quota:'Today’s free image quota has been used. Try again tomorrow.', rateLimit:'Too many requests. Wait a minute and try again.',
      nav:'Choose a view', keyboard:'Use arrow keys to look, W A S D to move in the panorama, and + or − to zoom.'}
  };

  function camera(stage, photo, world, signal) {
    let panorama = false, x = 0, y = 0, zoom = 1, walkX = 0, walkZ = 0;
    let vx = 0, vy = 0, frame = 0, previous = 0, lastMouse = null, photoTarget = null;
    let width = stage.clientWidth, height = stage.clientHeight;
    let photoWidth = 0, photoHeight = 0, lens = 0;
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
    const pointers = new Map(), held = new Set();

    function sizeView() {
      if (panorama) {
        lens = height / (2 * Math.tan(Math.PI / 4 / zoom));
        stage.style.perspective = lens + 'px';
      } else {
        const ratio = photo.naturalWidth / (photo.naturalHeight || 1) || 1.5;
        photoHeight = Math.max(width / ratio, height);
        photoWidth = photoHeight * ratio;
        photo.style.width = photoWidth + 'px';
        photo.style.height = photoHeight + 'px';
      }
    }
    function draw() {
      if (panorama) {
        world.style.transform = 'translateZ('+lens+'px) rotateX('+ -y+'rad) rotateY('+x+'rad) translate3d('+ -walkX+'px,0,'+ -walkZ+'px)';
      } else {
        // Keep the original framing at rest and reveal progressively more detail under the pointer.
        const scale = zoom * (1 + .10 * Math.max(Math.abs(x), Math.abs(y)));
        const dx = x * Math.max(0, (photoWidth * scale - width) / 2);
        const dy = y * Math.max(0, (photoHeight * scale - height) / 2);
        photo.style.transform = 'translate(-50%, -50%) translate('+ -dx+'px,'+ -dy+'px) scale('+scale+')';
      }
    }
    function look(dx, dy) {
      x = panorama ? (x + dx) % (2 * Math.PI) : clamp(x + dx, -1, 1);
      y = clamp(y + dy, panorama ? -1.42 : -1, panorama ? 1.42 : 1);
    }
    function walk(forward, right) {
      if (!panorama || (!forward && !right)) return;
      walkX = clamp(walkX + Math.sin(x)*forward + Math.cos(x)*right, -160, 160);
      walkZ = clamp(walkZ - Math.cos(x)*forward + Math.sin(x)*right, -160, 160);
    }
    function changeZoom(factor) {
      zoom = clamp(zoom * factor, panorama ? .8 : 1, 3.5);
      if (panorama) sizeView();
    }
    function magnify(factor) {
      changeZoom(factor);
      draw();
    }
    function animate(now) {
      const dt = Math.min((now-previous)/1000,.05);
      previous = now;
      const axis = (plus, minus) => Number(held.has(plus)) - Number(held.has(minus));
      if (photoTarget) {
        const blend = 1-Math.exp(-dt*12);
        x += (photoTarget.x-x)*blend;
        y += (photoTarget.y-y)*blend;
        if (Math.hypot(photoTarget.x-x,photoTarget.y-y)<.001) {
          x=photoTarget.x; y=photoTarget.y; photoTarget=null;
        }
      }
      look((vx+axis('ArrowRight','ArrowLeft'))*dt*1.35, (vy+axis('ArrowDown','ArrowUp'))*dt);
      walk(axis('KeyW','KeyS')*dt*105, axis('KeyD','KeyA')*dt*105);
      draw();
      frame = vx || vy || held.size || photoTarget ? requestAnimationFrame(animate) : 0;
    }
    function start() {
      if (!frame) { previous = performance.now(); frame = requestAnimationFrame(animate); }
    }
    function stop() {
      cancelAnimationFrame(frame); frame = vx = vy = 0; lastMouse = photoTarget = null; held.clear();
    }
    function reset(isPanorama = panorama) {
      stop(); pointers.clear();
      panorama = isPanorama;
      x = y = walkX = walkZ = 0; zoom = 1;
      stage.style.perspective = '';
      sizeView();
      draw();
    }
    const observer = new ResizeObserver(([entry]) => {
      width = entry.contentRect.width; height = entry.contentRect.height; sizeView(); draw();
    });
    observer.observe(stage);

    stage.onpointermove = event => {
      const point = pointers.get(event.pointerId);
      if (event.pointerType === 'mouse') {
        const px = clamp(2*event.offsetX/width-1,-1,1);
        const py = clamp(2*event.offsetY/height-1,-1,1);
        if (!panorama) {
          if (reduceMotion.matches) { x=px; y=py; draw(); }
          else { photoTarget={x:px,y:py}; start(); }
        }
        else if (reduceMotion.matches) {
          if (lastMouse) look((px-lastMouse.x)*1.7,(py-lastMouse.y)*.65);
          lastMouse = {x:px,y:py}; draw();
        } else {
          const speed = n => Math.sign(n)*Math.max(0,Math.abs(n)-.10)/.90;
          vx = speed(px); vy = speed(py); start();
        }
      } else if (point) {
        const previousGap = gap();
        const dx = event.clientX-point.x, dy = event.clientY-point.y;
        point.x = event.clientX; point.y = event.clientY;
        if (previousGap) {
          changeZoom(gap()/previousGap);
          walk(-dy*.35, -dx*.35);
        } else look(-dx * (panorama ? .005 : 2/width), -dy * (panorama ? .005 : 2/height));
        draw();
      }
    };
    function gap() {
      if (pointers.size !== 2) return 0;
      const [a,b] = pointers.values(); return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
    }
    stage.onpointerleave = () => { vx = vy = 0; lastMouse = photoTarget = null; };
    stage.onpointerdown = e => {
      stage.focus({preventScroll:true});
      if (e.pointerType === 'mouse') return;
      photoTarget = null;
      pointers.set(e.pointerId,{x:e.clientX,y:e.clientY}); stage.setPointerCapture(e.pointerId);
    };
    stage.onlostpointercapture = stage.onpointercancel = stage.onpointerup = e => pointers.delete(e.pointerId);
    stage.onwheel = e => { e.preventDefault(); magnify(Math.exp(-clamp(e.deltaY,-150,150)*.002)); };
    stage.onkeydown = e => {
      if (e.code.startsWith('Arrow') || (panorama && ['KeyW','KeyA','KeyS','KeyD'].includes(e.code))) {
        e.preventDefault(); photoTarget=null; held.add(e.code); start();
      } else if (['Equal','NumpadAdd','Minus','NumpadSubtract'].includes(e.code)) {
        e.preventDefault(); magnify(['Equal','NumpadAdd'].includes(e.code)?1.15:1/1.15);
      } else if (e.code === 'Home') { e.preventDefault(); reset(); }
    };
    stage.onkeyup = e => held.delete(e.code);
    stage.onblur = stop;
    window.addEventListener('blur',stop,{signal});
    document.addEventListener('visibilitychange',stop,{signal});
    signal.addEventListener('abort',()=>{stop();observer.disconnect();},{once:true});
    return {reset,refreshSize() { sizeView(); draw(); },magnify};
  }

  function open({language,title,image,original,loadAtlas,needsGeneration=false,returnFocus}) {
    const w=copy[language], lifetime=new AbortController();
    const dialog=document.createElement('dialog');
    dialog.className='room-tour';
    dialog.setAttribute('aria-labelledby','tour-title');
    dialog.innerHTML='<header><h2 id="tour-title"></h2><button class="button button-quiet" type="button" data-close><span aria-hidden="true">×</span></button></header>'+
      '<div class="tour-stage" tabindex="0" role="group" aria-describedby="tour-hint tour-keys">'+
      '<img class="tour-photo" draggable="false"><div class="tour-world" aria-hidden="true" hidden></div></div>'+
      '<div class="tour-controls"><div class="tour-modes" role="group"></div><div class="tour-lens" dir="ltr"></div></div>'+
      '<footer><p id="tour-hint"></p><span id="tour-keys" class="sr-only"></span><p class="tour-status" role="status"></p></footer>';
    const get=s=>dialog.querySelector(s);
    const photo=get('.tour-photo'), world=get('.tour-world'), stage=get('.tour-stage');
    let active='design', request=null, atlasUrl='', atlasObjectUrl='';
    const status=get('[role=status]'), hint=get('#tour-hint');
    get('h2').textContent=w.title+' · '+title;
    const close=get('[data-close]');
    close.setAttribute('aria-label',w.close);
    close.onclick=()=>dialog.close();
    get('.tour-modes').setAttribute('aria-label',w.nav);
    get('#tour-keys').textContent=w.keyboard;
    document.body.append(dialog); dialog.showModal();
    const control=camera(stage,photo,world,lifetime.signal);
    function button(container, label, action, attribute, visible=label) {
      const btn=document.createElement('button');
      btn.type='button'; btn.textContent=visible; btn.title=label;
      btn.setAttribute('aria-label',label); btn.setAttribute(attribute,'');
      container.append(btn); btn.onclick=action; return btn;
    }
    function updateView() {
      const pano=active==='panorama';
      photo.hidden=pano; world.hidden=!pano;
      stage.setAttribute('aria-label',w[active]);
      for (const btn of get('.tour-modes').children) btn.setAttribute('aria-pressed',String(btn.dataset.view===active));
      hint.textContent=pano ? w.panoHint : w.hint+(needsGeneration && !atlasUrl ? ' '+w.disclosure : '');
      stage.dataset.view=active;
      control.reset(pano);
    }
    function selectPhoto(view) {
      request?.abort(); request=null;
      dialog.removeAttribute('aria-busy'); status.textContent='';
      active=view; photo.alt=w[view]; photo.src=view==='design'?image:original;
      updateView();
    }
    async function selectPanorama() {
      if (request) return;
      const task=new AbortController(); request=task;
      let pendingUrl='';
      try {
        if (!atlasUrl) {
          status.textContent=w.loading; dialog.setAttribute('aria-busy','true');
          const atlas=await loadAtlas(task.signal);
          task.signal.throwIfAborted();
          const source=atlas instanceof Blob ? (pendingUrl=URL.createObjectURL(atlas)) : atlas;
          const preload=new Image(); preload.src=source; await preload.decode();
          task.signal.throwIfAborted();
          TourPanorama.mount(world,source); atlasUrl=source; atlasObjectUrl=pendingUrl; pendingUrl='';
        }
        active='panorama'; status.textContent=''; updateView(); stage.focus({preventScroll:true});
      } catch (error) {
        if (!task.signal.aborted) status.textContent=['credits','quota','rateLimit'].includes(error?.message) ? w[error.message] : w.failed;
      } finally {
        if (pendingUrl) URL.revokeObjectURL(pendingUrl);
        if (request===task) {request=null;dialog.removeAttribute('aria-busy');}
      }
    }
    for (const view of ['panorama','design','original']) {
      const btn=button(get('.tour-modes'),w[view],view==='panorama'?selectPanorama:()=>selectPhoto(view),'data-view');
      btn.dataset.view=view;
    }
    button(get('.tour-lens'),w.unzoom,()=>control.magnify(1/1.2),'data-zoom-out','−');
    button(get('.tour-lens'),w.zoom,()=>control.magnify(1.2),'data-zoom-in','+');
    button(get('.tour-lens'),w.reset,()=>control.reset(),'data-home');
    photo.onload=()=>{
      if (!photo.hidden) {
        dialog.style.setProperty('--shot-ratio',clamp(photo.naturalWidth/photo.naturalHeight,.45,3));
        control.refreshSize();
      }
    };
    dialog.addEventListener('close',()=>{
      request?.abort(); lifetime.abort();
      if (atlasObjectUrl) URL.revokeObjectURL(atlasObjectUrl);
      dialog.remove();returnFocus()?.focus({preventScroll:true});
    },{once:true});
    // Keep the actual design visible while the panoramic texture is loading.
    selectPhoto('design');
    stage.focus({preventScroll:true});
    selectPanorama();
    return ()=>{if(dialog.open) dialog.close();};
  }
  function openSample(language,returnFocus) {
    return open({language,title:roomTranslations[language].tourRoom,image:'assets/rearranged.webp',original:'assets/original.webp',
      loadAtlas:()=> 'assets/sample-tour-atlas.webp',returnFocus});
  }
  return {open,openSample};
})();
