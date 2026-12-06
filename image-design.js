export const approaches = new Map([
  ['open', 'Clear the main walkway. Prioritize moving an existing table, ottoman, or other obstacle out of the center toward a suitable wall. Keep seating away from the door and leave the middle open.'],
  ['gather', 'Use the existing central table or seating group as the focal point. Move existing seating into a conversation arrangement facing inward, with any existing table in reach. Keep the central gathering area usable.'],
  ['quiet', 'Set up an individual-use corner beside natural light with an existing seat, desk, or bench. Move that piece away from the main group, while leaving the larger furniture group in place where possible.'],
]);

const sameObjects = 'Reuse every visible object exactly once per original instance. Add, replace, duplicate, or remove nothing, including cushions, throws, plants, rugs, lamps, wall art, and personal items. Keep the appearance, color, and materials of existing items.';

export function readRoomSettings(value) {
  if (!value) return '';
  const {room, goals} = JSON.parse(decodeURIComponent(value));
  if (!Number.isFinite(room.width) || !Number.isFinite(room.depth) || !Array.isArray(room.furniture) || room.furniture.length > 6) {
    throw new Error('Invalid room settings');
  }
  return 'Room planning data in centimetres from the upper-left of the plan: ' + JSON.stringify({room, goals}) +
    '. Respect locked pieces (fixed=true), openings, clearance and priorities. Match items to the photograph; never introduce a listed item missing from the photograph.';
}

export function imageType(bytes) {
  if ([255, 216, 255].every((value, i) => bytes[i] === value)) return 'image/jpeg';
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((value, i) => bytes[i] === value)) return 'image/png';
  const fourCC = offset => String.fromCharCode(...bytes.subarray(offset, offset + 4));
  if (fourCC(0) === 'RIFF' && fourCC(8) === 'WEBP') return 'image/webp';
}

export function designPrompt(tour, approach, settings, brief) {
  if (!tour && brief) return [
    brief,
    'Show the specified moves clearly. A moved piece appears at its new location and its old spot is empty. Keep the same room architecture and camera view. Preserve sharp material detail and realistic shadows. One interior photograph without text.',
    sameObjects,
  ].join(' ');
  return tour ? [
    'Create a seamless full-sphere equirectangular 360 by 180 degree panorama of this exact finished room, a single 2:1 latitude-longitude texture for a photographic virtual tour.',
    'At the center longitude reproduce the reference view with the exact furnishings, materials, art, placement and lighting. Keep the same camera station. Match the camera height and level the horizon.',
    'Complete only the unseen architecture, continuing the same walls, ceiling and floor. Leave unseen areas unfurnished. Do not invent, duplicate, or move any objects, including decorative accessories. The left and right edges must meet. Ceiling zenith at top, floor nadir at bottom.',
    'Lifelike architectural photography with natural fabric, wood and lighting detail. No drawing, CGI, floor plan, labels, borders or collage.',
  ].join(' ') : [
    'Edit this actual room photograph to depict one visibly different, usable furniture arrangement.',
    sameObjects,
    'Maintain the exact camera position, framing, wall and floor finishes, lighting, windows, doors, fixed installations and proportions. Keep walkways and door swings clear.',
    approach, settings, 'Adapt this goal to the furniture actually present. Output a single photorealistic photograph with no text, panels or annotations.',
  ].filter(Boolean).join(' ');
}
