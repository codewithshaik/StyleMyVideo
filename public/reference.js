// Reads a reference video in the browser: colour, contrast, cut pace. The file never leaves the computer.
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
export function frameStats(data) {
  let light = 0, square = 0, red = 0, green = 0, blue = 0, sat = 0; const n = data.length / 4;
  for (let i = 0; i < data.length; i += 4) { const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255, y = r * .2126 + g * .7152 + b * .0722, max = Math.max(r, g, b); light += y; square += y * y; red += r; green += g; blue += b; sat += max ? (max - Math.min(r, g, b)) / max : 0; }
  light /= n; return {light, contrast:Math.sqrt(Math.max(0, square / n - light * light)), red:red / n, green:green / n, blue:blue / n, saturation:sat / n};
}
const mean = list => Object.fromEntries(Object.keys(list[0]).map(key => [key, list.reduce((sum, item) => sum + item[key], 0) / list.length]));
/** The built-in look closest to the reference's colours. */
export function nearestLook({light, saturation, red, green, blue}) {
  if (light > .62) return saturation < .22 ? 'paper' : 'editorial';
  if (red > blue * 1.45 && red > green * 1.4) return 'red-stamp';
  if (blue > red * 1.15 && saturation > .45 && red > green) return 'neon';
  if (blue > red * 1.08) return 'behind-you';
  if (green > red * 1.04) return 'glass-card';
  if (red > blue * 1.18) return 'editorial';
  return light < .3 ? 'mega-stack' : 'viewfinder';
}
/** Grade settings that move your footage toward the reference. Kept gentle so skin stays natural. */
export function matchGrade(from, to) {
  const warm = s => (s.red - s.blue) / Math.max(.05, s.light);
  return {exposure:clamp(Math.log2(Math.max(.05, to.light) / Math.max(.05, from.light)) * .4, -.4, .4), contrast:clamp(1 + (to.contrast / Math.max(.03, from.contrast) - 1) * .4, .85, 1.3), saturation:clamp(1 + (to.saturation / Math.max(.05, from.saturation) - 1) * .5, .65, 1.45), temperature:clamp((warm(to) - warm(from)) * .5, -.35, .35)};
}
export function seekTo(video, time) {
  return new Promise(resolve => { const done = () => { clearTimeout(timer); video.removeEventListener('seeked', done); resolve(); }; const timer = setTimeout(done, 4000); video.addEventListener('seeked', done); video.currentTime = Math.min(time, Math.max(0, (video.duration || 1) - .05)); });
}
export async function analyseReference(file, onProgress) {
  const video = document.createElement('video'), url = URL.createObjectURL(file); Object.assign(video, {muted:true, playsInline:true, preload:'auto', src:url});
  await new Promise((resolve, reject) => { video.onloadeddata = resolve; video.onerror = () => reject(new Error('This reference video cannot be opened here.')); });
  const duration = video.duration, canvas = document.createElement('canvas'), scale = 160 / Math.max(video.videoWidth, video.videoHeight); canvas.width = Math.round(video.videoWidth * scale); canvas.height = Math.round(video.videoHeight * scale);
  const context = canvas.getContext('2d', {willReadFrequently:true}), stats = [], span = Math.min(duration, 24), step = Math.max(.25, span / 72); let cuts = 0, previous;
  for (let t = 0; t < span; t += step) {
    await seekTo(video, t); context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data; stats.push(frameStats(data));
    if (previous) { let change = 0; for (let i = 0; i < data.length; i += 16) change += Math.abs(data[i] - previous[i]) + Math.abs(data[i + 1] - previous[i + 1]) + Math.abs(data[i + 2] - previous[i + 2]); if (change / (data.length / 16) / 3 > 26) cuts++; }
    previous = data; onProgress?.(Math.min(1, (t + step) / span));
  }
  const frames = [];
  for (const at of [.06, .4, .75]) { await seekTo(video, duration * at); const shot = document.createElement('canvas'), s = 360 / Math.max(video.videoWidth, video.videoHeight); shot.width = Math.round(video.videoWidth * s); shot.height = Math.round(video.videoHeight * s); shot.getContext('2d').drawImage(video, 0, 0, shot.width, shot.height); frames.push(shot.toDataURL('image/jpeg', .8)); }
  URL.revokeObjectURL(url); video.removeAttribute('src');
  const average = mean(stats), cutsPerMinute = Math.round(cuts / span * 60);
  return {name:file.name, duration:Math.round(duration * 10) / 10, stats:average, cutsPerMinute, pace:cutsPerMinute > 28 ? 'fast' : cutsPerMinute > 12 ? 'medium' : 'calm', look:nearestLook(average), frames};
}
