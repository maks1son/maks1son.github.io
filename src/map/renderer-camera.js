import { cameraState, clamp, interpolate, makeProjection, paddedCenter } from './renderer-geometry.js';

// The application's compass, search bar, price strip and sometimes a bottom
// sheet surround the map. A tilt must turn around what the appraiser actually
// sees, not the mathematical centre of the (larger) canvas.
export function viewAnchor(camera, width, height, padding) {
  return makeProjection(camera, width, height).unproject(paddedCenter(width, height, padding));
}

export function aroundAnchor(camera, anchor, width, height, padding) {
  const centre = paddedCenter(width, height, padding);
  const projection = makeProjection(camera, width, height);
  return { ...camera, center: projection.at(anchor, centre) };
}

export function cameraFrame(move, progress, width, height, padding) {
  const { from, to, anchor } = move;
  // No extrapolation if the tab was suspended or a frame was dropped.
  const next = progress >= 1 ? to : progress <= 0 ? from : interpolate(from, to, progress);
  return anchor ? aroundAnchor(next, anchor, width, height, padding) : cameraState(next);
}

// A second click retargets the current frame. The direction is that of the
// *intended* view, including when there has not yet been a first frame.
export function nextPitch(camera, move) {
  return (move?.to.pitch ?? camera.pitch) > 0 ? 0 : 54;
}

export function cameraDuration(from, to, distance) {
  if (from.bearing !== to.bearing && from.zoom === to.zoom && from.pitch === to.pitch) return 270;
  if (from.pitch !== to.pitch && from.zoom === to.zoom && from.bearing === to.bearing) {
    // Leave room for the first fully detailed frame on software Canvas.
    // 0 → 54° takes 477 ms before that frame, less on a quick reversal.
    return clamp(450 + .5 * Math.abs(to.pitch - from.pitch), 450, 650);
  }
  return clamp(210 + Math.abs(to.zoom - from.zoom) * 56 +
    Math.abs(to.pitch - from.pitch) * 3 + Math.min(260, distance * .15),
    to.pitch !== from.pitch || to.bearing !== from.bearing ? 450 : 210, 750);
}
