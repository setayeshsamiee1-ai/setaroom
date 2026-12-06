// All floor coordinates are centimetres from the upper-left corner of the plan.
(function (root) {
  const walls = ['top', 'right', 'bottom', 'left'];
  const EPSILON = 0.0001;
  const sample = {
    width: 420,
    depth: 360,
    door: { wall: 'bottom', offset: 24, size: 85 },
    window: { wall: 'top', offset: 70, size: 160 },
    furniture: [
      { id: 'bed', type: 'bed', name: '', x: 145, y: 92, w: 150, d: 200, fixed: false, clearance: 0, front: 'bottom' },
      { id: 'desk', type: 'desk', name: '', x: 0, y: 125, w: 115, d: 55, fixed: false, clearance: 0, front: 'bottom' },
      { id: 'wardrobe', type: 'wardrobe', name: '', x: 360, y: 42, w: 60, d: 133, fixed: true, clearance: 60, front: 'left' }
    ]
  };

  function intersects(a, b) {
    return a.x + a.w > b.x + EPSILON && b.x + b.w > a.x + EPSILON &&
      a.y + a.d > b.y + EPSILON && b.y + b.d > a.y + EPSILON;
  }

  function fits(room, piece) {
    return piece.x >= 0 && piece.y >= 0 &&
      piece.x + piece.w <= room.width + EPSILON && piece.y + piece.d <= room.depth + EPSILON;
  }

  function wallPoint(room, wall, offset, inward = 0) {
    if (wall === 'top') return [offset, inward];
    if (wall === 'bottom') return [offset, room.depth - inward];
    if (wall === 'left') return [inward, offset];
    return [room.width - inward, offset];
  }

  function wallLength(room, wall) {
    return wall === 'top' || wall === 'bottom' ? room.width : room.depth;
  }

  function doorBox(room) {
    const door = room.door;
    const hinge = wallPoint(room, door.wall, door.offset);
    const far = wallPoint(room, door.wall, door.offset + door.size, door.size);
    return { x: Math.min(hinge[0], far[0]), y: Math.min(hinge[1], far[1]), w: door.size, d: door.size, hinge };
  }

  function blocksDoor(room, piece, box = doorBox(room)) {
    if (!intersects(box, piece)) return false;
    const x = Math.max(box.x, piece.x);
    const y = Math.max(box.y, piece.y);
    const nearestX = Math.min(Math.max(box.hinge[0], x), Math.min(box.x + box.w, piece.x + piece.w));
    const nearestY = Math.min(Math.max(box.hinge[1], y), Math.min(box.y + box.d, piece.y + piece.d));
    return Math.hypot(nearestX - box.hinge[0], nearestY - box.hinge[1]) < room.door.size - EPSILON;
  }

  function accessZone(item) {
    const { x, y, w, d, clearance, front } = item;
    if (!clearance) return null;
    if (front === 'top') return { x, y: y - clearance, w, d: clearance };
    if (front === 'right') return { x: x + w, y, w: clearance, d };
    if (front === 'bottom') return { x, y: y + d, w, d: clearance };
    return { x: x - clearance, y, w: clearance, d };
  }

  function isAvailable(room, item, placed, door) {
    const zone = accessZone(item);
    return fits(room, item) && !blocksDoor(room, item, door) &&
      (!zone || fits(room, zone)) &&
      placed.every(other => {
        const otherZone = accessZone(other);
        return !intersects(item, other) && (!zone || !intersects(zone, other)) &&
          (!otherZone || !intersects(item, otherZone));
      });
  }

  function windowDistance(room, desk) {
    if (!room.window || !desk) return null;
    const { wall, offset, size } = room.window;
    const horizontal = wall === 'top' || wall === 'bottom';
    const start = horizontal ? desk.x : desk.y;
    const end = start + (horizontal ? desk.w : desk.d);
    const lateral = Math.max(offset - end, start - offset - size, 0);
    const inward = { top: desk.y, right: room.width - desk.x - desk.w, bottom: room.depth - desk.y - desk.d, left: desk.x };
    return Math.hypot(lateral, inward[wall]);
  }

  function centreZone(room, pieces, door) {
    const cx = room.width / 2;
    const cy = room.depth / 2;
    const blockers = [...pieces, ...pieces.map(accessZone).filter(Boolean), door];
    const distances = blockers.map(b => ({
      x: Math.max(b.x - cx, cx - b.x - b.w, 0),
      y: Math.max(b.y - cy, cy - b.y - b.d, 0)
    }));
    let best = { x: cx, y: cy, w: 0, d: 0 };
    for (const halfWidth of [cx, ...distances.map(p => p.x)]) {
      if (halfWidth <= EPSILON) continue;
      const halfDepth = distances.reduce((depth, p) => p.x < halfWidth - EPSILON ? Math.min(depth, p.y) : depth, cy);
      if (halfWidth * halfDepth * 4 > best.w * best.d) {
        best = { x: cx - halfWidth, y: cy - halfDepth, w: halfWidth * 2, d: halfDepth * 2 };
      }
    }
    return best;
  }

  function coordinates(max, original, edges, step) {
    if (max < 0) return [];
    const values = [0, max, original, ...edges];
    for (let value = step; value < max; value += step) values.push(value);
    return [...new Set(values.filter(value => value >= 0 && value <= max))];
  }

  function positions(room, item, staticPieces, door) {
    const step = Math.max(12, Math.ceil(Math.max(room.width, room.depth) / 22));
    const turns = item.clearance ? [0, 1, 2, 3] : item.w === item.d ? [0] : [0, 1];
    const obstacles = [...staticPieces, ...staticPieces.map(accessZone).filter(Boolean), door];
    return turns.flatMap(turn => {
      const shape = { ...item, turn, w: turn % 2 ? item.d : item.w, d: turn % 2 ? item.w : item.d,
        front: walls[(walls.indexOf(item.front) + turn) % 4] };
      const horizontal = obstacles.flatMap(p => [p.x - shape.w, p.x + p.w]);
      const vertical = obstacles.flatMap(p => [p.y - shape.d, p.y + p.d]);
      if (item.clearance) {
        const zone = accessZone({ ...shape, x: 0, y: 0 });
        horizontal.push(-zone.x, room.width - zone.x - zone.w);
        vertical.push(-zone.y, room.depth - zone.y - zone.d);
        for (const piece of staticPieces) {
          horizontal.push(piece.x - zone.x - zone.w, piece.x + piece.w - zone.x);
          vertical.push(piece.y - zone.y - zone.d, piece.y + piece.d - zone.y);
        }
      }
      const xs = coordinates(room.width - shape.w, item.x, horizontal, step);
      const ys = coordinates(room.depth - shape.d, item.y, vertical, step);
      return xs.flatMap(x => ys.map(y => ({ ...shape, x, y })))
        .filter(p => isAvailable(room, p, staticPieces, door));
    });
  }

  function rank(room, roomPieces, pieces, door, goals, focus) {
    const desk = pieces.find(item => item.type === 'desk');
    const daylight = windowDistance(room, desk) ?? 0;
    let windowAlignment = 0;
    if (desk && room.window && focus === 'light') {
      const { wall, offset, size } = room.window;
      const horizontal = wall === 'top' || wall === 'bottom';
      const deskCentre = horizontal ? desk.x + desk.w / 2 : desk.y + desk.d / 2;
      windowAlignment = Math.abs(deskCentre - offset - size / 2);
    }
    const open = centreZone(room, pieces, door);
    const area = open.w * open.d / 10000;
    const tightlyPacked = pieces.reduce((sum, p) => sum + Math.min(p.x, p.y, room.width - p.x - p.w, room.depth - p.y - p.d), 0);
    const movement = pieces.reduce((sum, p) => {
      const original = roomPieces.get(p.id);
      return sum + Math.hypot(p.x - original.x, p.y - original.y) + (p.turn ? 42 : 0);
    }, 0);
    const spaceWeight = goals.space ? (focus === 'space' ? 8 : 3.2) : 0.2;
    const lightWeight = goals.light ? (focus === 'light' ? 0.16 : 0.06) : 0;
    const score = area * spaceWeight - daylight * lightWeight - windowAlignment * 0.18 - movement * 0.013 - tightlyPacked * 0.035;
    return { pieces, open, area, daylight: desk && room.window ? daylight : null, score };
  }

  function different(a, b) {
    return a.pieces.some(piece => {
      const other = b.pieces.find(p => p.id === piece.id);
      return piece.turn !== other.turn || Math.hypot(piece.x - other.x, piece.y - other.y) >= 55;
    });
  }

  function plan(room, goals) {
    const door = doorBox(room);
    const fixed = room.furniture.filter(piece => piece.fixed);
    for (let i = 0; i < fixed.length; i++) {
      if (!isAvailable(room, fixed[i], fixed.slice(0, i), door)) return { error: 'invalidFixed', id: fixed[i].id };
    }
    const original = new Map(room.furniture.map(piece => [piece.id, piece]));
    const movable = room.furniture.filter(piece => !piece.fixed).sort((a, b) => b.w * b.d - a.w * a.d);
    const available = movable.map(item => positions(room, item, fixed, door));
    if (available.some(options => options.length === 0)) return { error: 'noFit' };

    function search(focus) {
      let candidates = [rank(room, original, fixed, door, goals, focus)];
      for (const options of available) {
        const next = [];
        for (const candidate of candidates) {
          const moved = candidate.pieces.slice(fixed.length);
          for (const item of options) {
            if (isAvailable(room, item, moved, door)) {
              next.push(rank(room, original, [...candidate.pieces, item], door, goals, focus));
            }
          }
        }
        next.sort((a, b) => b.score - a.score);
        candidates = [];
        for (const candidate of next) {
          if (candidates.length < 5 || candidates.every(existing => different(candidate, existing))) {
            candidates.push(candidate);
          }
          if (candidates.length === 19) break;
        }
      }
      return candidates;
    }

    const firstFocus = goals.light ? 'light' : goals.space ? 'space' : 'balanced';
    const secondFocus = goals.space && firstFocus !== 'space' ? 'space' : 'balanced';
    const first = search(firstFocus);
    if (first.length === 0) {
      const fallback = search(secondFocus);
      if (!fallback.length) return { error: 'noFit' };
      return { layouts: fallback.slice(0, 1).map(candidate => ({ ...candidate, focus: secondFocus })) };
    }
    const second = [...search(secondFocus), ...first].find(option => different(first[0], option));
    const layouts = [{ ...first[0], focus: firstFocus }];
    if (second) {
      layouts.push({ ...second, focus: secondFocus === 'space' && second.area <= first[0].area ? 'balanced' : secondFocus });
    }
    return { layouts };
  }

  function perspective(points) {
    if (points.length !== 4) return null;
    const cross = points.map(([x, y], i) => {
      const [x2, y2] = points[(i + 1) % 4];
      const [x3, y3] = points[(i + 2) % 4];
      return (x2 - x) * (y3 - y2) - (y2 - y) * (x3 - x2);
    });
    if (!cross.every(value => value > 0.002) && !cross.every(value => value < -0.002)) return null;
    const [[ax, ay], [bx, by], [cx, cy], [dx, dy]] = points;
    const x1 = bx - cx, x2 = dx - cx, x3 = ax - bx + cx - dx;
    const y1 = by - cy, y2 = dy - cy, y3 = ay - by + cy - dy;
    const determinant = x1 * y2 - x2 * y1;
    const g = (x3 * y2 - x2 * y3) / determinant;
    const h = (x1 * y3 - x3 * y1) / determinant;
    return (u, v) => {
      const scale = 1 + g * u + h * v;
      return [((bx - ax + g * bx) * u + (dx - ax + h * dx) * v + ax) / scale,
        ((by - ay + g * by) * u + (dy - ay + h * dy) * v + ay) / scale];
    };
  }

  const api = { sample, walls, wallPoint, wallLength, accessZone, plan, perspective, blocksDoor, intersects, fits };
  if (typeof module !== 'undefined') module.exports = api;
  else root.RoomLayout = api;
})(globalThis);
