import type {SceneGraph} from './types';

type Size = {width: number; height: number};
type Anchor = {top: number; cx: number};

/**
 * Cover-fit a source into a W x H frame, keeping the subject's head in view.
 * Background and cutout share this, so the matte always lines up.
 * Returns the CSS object-position and mappers from source-normalised to frame-normalised coords.
 */
export function frameSource(src: Size | undefined, anchor: Anchor | undefined, W: number, H: number, headroom = 0.07) {
  if (!src) return {objectPosition: '50% 50%', toFrameY: (y: number) => y, toFrameX: (x: number) => x, scale: 1};
  const scale = Math.max(W / src.width, H / src.height);
  const dispW = src.width * scale, dispH = src.height * scale;
  const spareY = H - dispH, spareX = W - dispW; // <= 0
  const a = anchor ?? {top: 0.5 - (headroom * H) / dispH, cx: 0.5}; // no anchor: centre crop
  const wantTop = anchor ? headroom * H - a.top * dispH : spareY / 2;
  const top = spareY < 0 ? Math.min(0, Math.max(spareY, wantTop)) : spareY / 2;
  const wantLeft = W / 2 - a.cx * dispW;
  const left = spareX < 0 ? Math.min(0, Math.max(spareX, wantLeft)) : spareX / 2;
  const px = spareX < 0 ? (left / spareX) * 100 : 50;
  const py = spareY < 0 ? (top / spareY) * 100 : 50;
  return {
    objectPosition: `${px.toFixed(3)}% ${py.toFixed(3)}%`,
    scale,
    toFrameY: (y: number) => (top + y * dispH) / H,
    toFrameX: (x: number) => (left + x * dispW) / W,
  };
}

export const framing = (graph: Pick<SceneGraph, 'sourceSize' | 'subjectAnchor'>, W: number, H: number, headroom = 0.07) =>
  frameSource(graph.sourceSize, graph.subjectAnchor, W, H, headroom);
