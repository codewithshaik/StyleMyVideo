// Original background music made in the browser. Nothing is downloaded and there is no licence to clear.
export const musicBeds = [
  {id:'late-drift', name:'Late Drift', mood:'calm lo-fi', bpm:78, chords:[[57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65], [52, 55, 59, 62]], kick:[0, 2.5], snare:[1, 3], hat:.5, bass:'round', pad:.05, pluck:.05},
  {id:'clean-pulse', name:'Clean Pulse', mood:'tech, steady', bpm:104, chords:[[57, 64, 69], [53, 60, 69], [60, 64, 67], [55, 62, 67]], kick:[0, 1, 2, 3], snare:[], hat:.5, bass:'pulse', pad:.04, pluck:.07},
  {id:'big-push', name:'Big Push', mood:'bold, energetic', bpm:128, chords:[[52, 59, 64], [48, 55, 64], [55, 59, 62], [50, 57, 62]], kick:[0, 1, 2, 3], snare:[1, 3], hat:.25, bass:'pulse', pad:.045, pluck:.05},
  {id:'warm-story', name:'Warm Story', mood:'soft, emotional', bpm:70, chords:[[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 65], [55, 59, 62, 67]], kick:[], snare:[], hat:0, bass:'round', pad:.08, pluck:.06},
];
const hz = note => 440 * 2 ** ((note - 69) / 12);
export async function renderBed(id, seconds) {
  const bed = musicBeds.find(item => item.id === id); if (!bed) throw new Error('Unknown music ' + id);
  const beat = 60 / bed.bpm, length = Math.max(4, seconds), context = new OfflineAudioContext(2, Math.ceil(length * 44100), 44100), out = context.createDynamicsCompressor(); out.connect(context.destination);
  const noise = context.createBuffer(1, 44100, 44100), data = noise.getChannelData(0); let seed = 7; for (let i = 0; i < data.length; i++) { seed = seed * 16807 % 2147483647; data[i] = seed / 1073741824 - 1; }
  const tone = (type, freq, at, long, level, {to, cut, pan = 0, attack = .01} = {}) => { if (at >= length) return; const o = context.createOscillator(), g = context.createGain(), p = context.createStereoPanner(), f = context.createBiquadFilter(); o.type = type; o.frequency.setValueAtTime(freq, at); if (to) o.frequency.exponentialRampToValueAtTime(to, at + long * .6); f.type = 'lowpass'; f.frequency.value = cut || 8000; p.pan.value = pan; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(level, at + attack); g.gain.exponentialRampToValueAtTime(.0001, at + long); o.connect(f); f.connect(g); g.connect(p); p.connect(out); o.start(at); o.stop(at + long + .02); };
  const hit = (at, long, level, type, freq) => { if (at >= length) return; const s = context.createBufferSource(), g = context.createGain(), f = context.createBiquadFilter(); s.buffer = noise; f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(level, at); g.gain.exponentialRampToValueAtTime(.0001, at + long); s.connect(f); f.connect(g); g.connect(out); s.start(at, 0, long + .02); };
  for (let bar = 0; bar * beat * 4 < length; bar++) {
    const at = bar * beat * 4, chord = bed.chords[bar % bed.chords.length];
    chord.forEach((note, i) => { tone('triangle', hz(note), at, beat * 4.2, bed.pad, {cut:1400, pan:(i - 1.5) * .3, attack:beat * .7}); tone('sine', hz(note) * 1.003, at, beat * 4.2, bed.pad * .8, {pan:(1.5 - i) * .3, attack:beat * .7}); });
    for (const b of bed.bass === 'pulse' ? [0, .75, 1.5, 2, 2.75, 3.5] : [0, 2.5]) tone(bed.bass === 'pulse' ? 'sawtooth' : 'sine', hz(chord[0] - 24), at + b * beat, beat * (bed.bass === 'pulse' ? .4 : 1.6), .2, {cut:bed.bass === 'pulse' ? 380 : 600});
    for (let i = 0; i < 8; i++) if ((i * 3 + bar) % 4 !== 1) tone('triangle', hz(chord[(i * 2 + bar) % chord.length] + 12), at + i * beat / 2, beat * .9, bed.pluck, {cut:3200, pan:i % 2 ? .35 : -.35});
    bed.kick.forEach(b => tone('sine', 130, at + b * beat, .28, .5, {to:44}));
    bed.snare.forEach(b => { hit(at + b * beat, .16, .16, 'highpass', 1500); tone('triangle', 190, at + b * beat, .1, .12); });
    if (bed.hat) for (let b = 0; b < 4; b += bed.hat) hit(at + b * beat, .04, b % 1 ? .05 : .03, 'highpass', 8000);
  }
  return context.startRendering();
}
/** Stereo 16-bit WAV of an AudioBuffer. */
export function wavOf(buffer) {
  const channels = buffer.numberOfChannels, frames = buffer.length, view = new DataView(new ArrayBuffer(44 + frames * channels * 2)), text = (at, value) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); view.setUint32(4, 36 + frames * channels * 2, true); text(8, 'WAVEfmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, channels, true); view.setUint32(24, buffer.sampleRate, true); view.setUint32(28, buffer.sampleRate * channels * 2, true); view.setUint16(32, channels * 2, true); view.setUint16(34, 16, true); text(36, 'data'); view.setUint32(40, frames * channels * 2, true);
  const lanes = Array.from({length:channels}, (_, c) => buffer.getChannelData(c)); for (let i = 0; i < frames; i++) for (let c = 0; c < channels; c++) view.setInt16(44 + (i * channels + c) * 2, Math.max(-1, Math.min(1, lanes[c][i])) * 32767, true);
  return new Blob([view.buffer], {type:'audio/wav'});
}
