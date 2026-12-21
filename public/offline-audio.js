// Audio helpers shared by the live preview, the renderer and transcription.
/** Change the length of a voice without changing its pitch (overlap-add with a short best-match search). */
export function stretch(samples, speed, rate) {
  if (Math.abs(speed - 1) < .001) return samples;
  const size = Math.round(rate * .05), hop = size >> 1, seek = Math.round(rate * .012), out = new Float32Array(Math.ceil(samples.length / speed)), window = new Float32Array(size);
  for (let i = 0; i < size; i++) window[i] = .5 - .5 * Math.cos(2 * Math.PI * i / size);
  let previous = 0;
  for (let to = 0; to < out.length; to += hop) {
    const wanted = Math.round(to * speed); let best = wanted;
    if (to) {
      let score = -Infinity; const follow = previous + hop;
      for (let shift = -seek; shift <= seek; shift += 4) {
        const from = wanted + shift; if (from < 0 || from + size > samples.length) continue;
        let sum = 0; for (let i = 0; i < hop; i += 8) sum += samples[from + i] * (samples[follow + i] || 0);
        if (sum > score) { score = sum; best = from; }
      }
    }
    for (let i = 0; i < size && to + i < out.length; i++) out[to + i] += (samples[best + i] || 0) * (to || i > hop ? window[i] : 1);
    previous = best;
  }
  return out;
}
/** 16-bit mono WAV at a lower rate: small enough to send to the local transcriber even for long 4K footage. */
export function toWav(samples, rate, target = 16000) {
  const step = rate / target, count = Math.floor(samples.length / step), bytes = new DataView(new ArrayBuffer(44 + count * 2));
  const text = (at, value) => [...value].forEach((char, i) => bytes.setUint8(at + i, char.charCodeAt(0)));
  text(0, 'RIFF'); bytes.setUint32(4, 36 + count * 2, true); text(8, 'WAVEfmt '); bytes.setUint32(16, 16, true); bytes.setUint16(20, 1, true); bytes.setUint16(22, 1, true);
  bytes.setUint32(24, target, true); bytes.setUint32(28, target * 2, true); bytes.setUint16(32, 2, true); bytes.setUint16(34, 16, true); text(36, 'data'); bytes.setUint32(40, count * 2, true);
  for (let i = 0; i < count; i++) {
    let sum = 0; const from = Math.floor(i * step), to = Math.max(from + 1, Math.floor((i + 1) * step)); for (let j = from; j < to; j++) sum += samples[j];
    bytes.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sum / (to - from))) * 32767, true);
  }
  return new Blob([bytes.buffer], {type:'audio/wav'});
}
