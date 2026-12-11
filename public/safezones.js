// Approximate platform UI zones for vertical social video (fractions of the frame).
// Generic shapes only: no platform logos or artwork.
export const safeZones = {
  none: {name: 'Safe zones off'},
  reels: {name: 'Reels (approx.)', top: .12, bottom: .2, right: .13, railTop: .45, left: .04},
  shorts: {name: 'Shorts (approx.)', top: .1, bottom: .22, right: .14, railTop: .42, left: .04},
  tiktok: {name: 'TikTok (approx.)', top: .12, bottom: .24, right: .15, railTop: .38, left: .04},
  generic: {name: 'Generic 9:16 title safe', top: .1, bottom: .18, right: .08, railTop: 0, left: .08},
};
export const safeZoneOptions = Object.entries(safeZones).map(([id, zone]) => [id, zone.name]);

// Safe rectangle in pixels for a frame size.
export function safeRect(id, w, h) {
  const z = safeZones[id];
  if (!z || id === 'none') return {x: 0, y: 0, w, h};
  const x = w * z.left, y = h * z.top;
  return {x, y, w: w * (1 - z.left - z.right), h: h * (1 - z.top - z.bottom)};
}

// Keep a point (fractions) inside the safe area, with a margin for half the item's size.
export function avoidPoint(id, x, y, halfW = 0, halfH = 0) {
  const z = safeZones[id];
  if (!z || id === 'none') return {x, y};
  const minY = z.top + halfH, maxY = 1 - z.bottom - halfH;
  const ny = minY > maxY ? (z.top + 1 - z.bottom) / 2 : Math.min(maxY, Math.max(minY, y));
  const rightLimit = ny >= z.railTop ? 1 - z.right : 1 - z.left;
  const minX = z.left + halfW, maxX = rightLimit - halfW;
  const nx = minX > maxX ? (z.left + rightLimit) / 2 : Math.min(maxX, Math.max(minX, x));
  return {x: nx, y: ny};
}

// Draw guides on an overlay context (preview only, never exported).
export function paintSafeZones(ctx, id, w, h) {
  ctx.clearRect(0, 0, w, h);
  const z = safeZones[id];
  if (!z || id === 'none') return;
  ctx.save();
  ctx.fillStyle = 'rgba(255,64,64,.22)';
  ctx.fillRect(0, 0, w, h * z.top);
  ctx.fillRect(0, h * (1 - z.bottom), w, h * z.bottom);
  if (z.railTop) ctx.fillRect(w * (1 - z.right), h * z.railTop, w * z.right, h * (1 - z.bottom - z.railTop));
  const r = safeRect(id, w, h);
  ctx.setLineDash([Math.max(4, w * .012), Math.max(4, w * .01)]);
  ctx.strokeStyle = 'rgba(255,255,255,.75)';ctx.lineWidth = Math.max(1, w * .002);
  ctx.strokeRect(r.x, r.y, r.w, r.h);
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255,255,255,.85)';ctx.font = `600 ${Math.round(Math.min(w, h) * .028)}px system-ui`;
  ctx.textBaseline = 'top';ctx.fillText(z.name, r.x + 6, r.y + 6);
  ctx.restore();
}
