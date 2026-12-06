/* Project an equirectangular photograph onto six camera-facing cube faces.
   Rows in the texture atlas: front, right, back / left, ceiling, floor. */
const TourPanorama = (() => {
  const size = 640;
  const rotations = ['rotateY(0deg)', 'rotateY(-90deg)', 'rotateY(180deg)',
    'rotateY(90deg)', 'rotateX(-90deg)', 'rotateX(90deg)'];
  async function project(url, signal) {
    const photo = new Image();
    photo.src = url;
    await photo.decode();
    signal.throwIfAborted();
    const source = document.createElement('canvas');
    const scale = Math.min(1, 4096 / Math.max(photo.naturalWidth, photo.naturalHeight));
    source.width = Math.max(1, Math.round(photo.naturalWidth * scale));
    source.height = Math.max(1, Math.round(photo.naturalHeight * scale));
    const context = source.getContext('2d');
    context.drawImage(photo, 0, 0, source.width, source.height);
    const {width, height} = source;
    const rgba = context.getImageData(0, 0, width, height).data;
    const atlas = document.createElement('canvas');
    atlas.width = size * 3;
    atlas.height = size * 2;
    const output = atlas.getContext('2d');
    const tile = output.createImageData(size, size);
    // On the four upright faces, longitude and horizontal ray length depend only on the column.
    const columnAngle = new Float64Array(size);
    const columnRadius = new Float64Array(size);
    for (let x = 0; x < size; x++) {
      const a = (x + .5) * 2 / size - 1;
      columnAngle[x] = Math.atan2(a, 1);
      columnRadius[x] = Math.sqrt(1 + a*a);
    }
    let sliceStart = performance.now();
    for (let face = 0; face < 6; face++) {
      const upright = face < 4;
      const sideU = new Float64Array(size);
      if (upright) {
        for (let x = 0; x < size; x++) {
          sideU[x] = (.5 + columnAngle[x] / (2*Math.PI) + face/4) * width - .5;
        }
      }
      for (let y = 0; y < size; y++) {
        // Yield inside large faces so input and cancellation can run during conversion.
        if (y % 8 === 0 && performance.now() - sliceStart >= 8) {
          if (globalThis.scheduler?.postTask) await scheduler.postTask(() => {}, {priority: 'background', signal});
          else await new Promise(resolve => setTimeout(resolve, 0));
          signal.throwIfAborted();
          sliceStart = performance.now();
        }
        const b = (y + .5) * 2 / size - 1;
        for (let x = 0; x < size; x++) {
          const a = (x + .5) * 2 / size - 1;
          const u = upright ? sideU[x] : (.5 + Math.atan2(a, face === 4 ? b : -b) / (2*Math.PI)) * width - .5;
          const latitude = upright ? Math.atan2(b, columnRadius[x]) : Math.atan2(face === 4 ? -1 : 1, Math.sqrt(a*a+b*b));
          const v = Math.max(0, Math.min(height - 1, (.5 + latitude / Math.PI) * height - .5));
          const u0 = Math.floor(u), v0 = Math.floor(v);
          const left = (u0 + width) % width, right = (left + 1) % width;
          const top = v0 * width, bottom = Math.min(height - 1, v0 + 1) * width;
          const fx = u-u0, fy = v-v0, dest = (y * size + x) * 4;
          for (let c = 0; c < 3; c++) {
            const upper = rgba[(top+left)*4+c] * (1-fx) + rgba[(top+right)*4+c] * fx;
            const lower = rgba[(bottom+left)*4+c] * (1-fx) + rgba[(bottom+right)*4+c] * fx;
            tile.data[dest+c] = upper * (1-fy) + lower * fy;
          }
          tile.data[dest+3] = 255;
        }
      }
      output.putImageData(tile, face % 3 * size, Math.floor(face / 3) * size);
    }
    const result = await new Promise(resolve => atlas.toBlob(resolve, 'image/webp', .94));
    if (!result) throw new Error('Panorama projection failed');
    return result;
  }

  function mount(world, url) {
    world.replaceChildren();
    rotations.forEach((rotation, index) => {
      const face = document.createElement('div');
      face.className = 'tour-face';
      face.style.backgroundImage = 'url("' + url + '")';
      face.style.backgroundPosition = (index % 3) * 50 + '% ' + Math.floor(index / 3) * 100 + '%';
      face.style.transform = rotation + ' translateZ(-500px) translate(-50%, -50%)';
      world.append(face);
    });
  }
  return {project, mount};
})();
