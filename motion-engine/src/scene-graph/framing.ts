import type {SceneGraph} from './types';

/**
 * Cover-fit the source into a W x H frame, keeping the subject's head in view.
 * Background and cutout share this, so the matte always lines up.
 * Returns the CSS object-position and a mapper from source-normalised y to frame-normalised y.
 */
export function framing(graph: SceneGraph, W: number, H: number, headroom = 0.07) {
  const src = graph.sourceSize;
  const anchor = graph.subjectAnchor;
  if (!src || !anchor) return {objectPosition: '50% 50%', toFrameY: (y: number) => y, scale: 1};
  const scale = Math.max(W / src.width, H / src.height);
  const dispW = src.width * scale, dispH = src.height * scale;
  const spareY = H - dispH, spareX = W - dispW; // <= 0
  const wantTop = headroom * H - anchor.top * dispH;
  const top = spareY < 0 ? Math.min(0, Math.max(spareY, wantTop)) : spareY / 2;
  const wantLeft = W / 2 - anchor.cx * dispW;
  const left = spareX < 0 ? Math.min(0, Math.max(spareX, wantLeft)) : spareX / 2;
  const px = spareX < 0 ? (left / spareX) * 100 : 50;
  const py = spareY < 0 ? (top / spareY) * 100 : 50;
  return {
    objectPosition: `${px.toFixed(3)}% ${py.toFixed(3)}%`,
    scale,
    toFrameY: (y: number) => (top + y * dispH) / H,
  };
}
