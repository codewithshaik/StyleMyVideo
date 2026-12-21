// Frame-exact media access for the studio: read any frame of a source by time, read its audio, and write an MP4.
import {
  ALL_FORMATS, AudioBufferSink, AudioBufferSource, BlobSource, BufferTarget, CanvasSource, Input,
  Mp4OutputFormat, Output, Quality, VideoSampleSink, canEncodeAudio, canEncodeVideo,
} from 'mediabunny';

/** Resolution, frame rate, bitrate and tracks of a media file. */
export async function openMedia(blob) {
  const input = new Input({source:new BlobSource(blob), formats:ALL_FORMATS});
  const track = await input.getPrimaryVideoTrack().catch(() => null), sound = await input.getPrimaryAudioTrack().catch(() => null);
  const duration = await input.computeDuration();
  let video = null;
  if (track) {
    const stats = await track.computePacketStats(240);
    video = {width:await track.getDisplayWidth(), height:await track.getDisplayHeight(), fps:stats.averagePacketRate, bitrate:Math.round(blob.size * 8 / Math.max(.1, duration)), codec:await track.getCodec()};
  }
  return {input, track, sound, duration, video, close() { input.dispose?.(); }};
}

/** Walks a video track forward and keeps the frame for the requested time on one canvas. */
export class FrameReader {
  constructor(media, maxEdge = Infinity) {
    const {width, height} = media.video, scale = Math.min(1, maxEdge / Math.max(width, height));
    this.sink = new VideoSampleSink(media.track); this.time = -1; this.end = -1;
    this.canvas = document.createElement('canvas'); this.canvas.width = Math.round(width * scale / 2) * 2; this.canvas.height = Math.round(height * scale / 2) * 2;
    Object.assign(this.canvas, {videoWidth:this.canvas.width, videoHeight:this.canvas.height, readyState:4, currentTime:0, offlineFrame:true});
    this.context = this.canvas.getContext('2d', {alpha:false});
  }
  async load(time) {
    if (Math.abs(time - this.time) < 1e-5) return this.canvas;
    if (!this.frames || time < this.shown - 1e-4 || time > this.end + 1.5) { await this.stop(); this.frames = this.sink.samples(Math.max(0, time)); this.shown = -Infinity; this.next = undefined; }
    let current;
    for (;;) {
      this.next ??= (await this.frames.next()).value || null;
      if (!this.next || (this.next.timestamp > time + 1e-4 && (current || this.shown > -Infinity))) break;
      current?.close(); current = this.next; this.next = undefined;
      if (current.timestamp > time + 1e-4) break;
    }
    if (current) { current.draw(this.context, 0, 0, this.canvas.width, this.canvas.height); this.shown = current.timestamp; this.end = current.timestamp + (current.duration || 0); current.close(); }
    this.time = time; this.canvas.currentTime = time;
    return this.canvas;
  }
  async stop() { this.next?.close(); this.next = undefined; await this.frames?.return?.(); this.frames = undefined; }
}

/** The whole audio track as one AudioBuffer, or null when the file is silent. */
export async function readAudio(media) {
  if (!media.sound) return null;
  let out = null;
  for await (const {buffer, timestamp} of new AudioBufferSink(media.sound).buffers()) {
    out ??= new AudioBuffer({numberOfChannels:Math.min(2, buffer.numberOfChannels), sampleRate:buffer.sampleRate, length:Math.ceil((media.duration + .2) * buffer.sampleRate)});
    const at = Math.round(timestamp * buffer.sampleRate);
    for (let c = 0; c < out.numberOfChannels; c++) {
      let data = buffer.getChannelData(c); if (at < 0) data = data.subarray(-at);
      const room = out.length - Math.max(0, at); if (room > 0) out.copyToChannel(data.length > room ? data.subarray(0, room) : data, c, Math.max(0, at));
    }
  }
  return out;
}

/** An MP4 writer fed one canvas state per frame. Tries H.264 first, then HEVC for sizes H.264 cannot encode here. */
export async function createWriter(canvas, {fps, bitrate, audio}) {
  const {width, height} = canvas; let codec;
  for (const item of ['avc', 'hevc']) if (await canEncodeVideo(item, {width, height, quality:new Quality({bitrate}), frameRate:fps}).catch(() => false)) { codec = item; break; }
  if (!codec) throw new Error(`This browser cannot encode ${width}×${height}. Try Chrome, or a smaller size.`);
  if (audio && !await canEncodeAudio('aac')) throw new Error('AAC audio encoding is unavailable in this browser.');
  const target = new BufferTarget(), output = new Output({format:new Mp4OutputFormat({fastStart:'in-memory'}), target});
  const video = new CanvasSource(canvas, {codec, quality:new Quality({bitrate}), keyFrameInterval:2}), sound = audio && new AudioBufferSource({codec:'aac', quality:new Quality({bitrate:192000})});
  output.addVideoTrack(video, {frameRate:fps}); if (sound) output.addAudioTrack(sound);
  await output.start(); if (sound) { await sound.add(audio); sound.close(); }
  return {codec, add:(time, duration) => video.add(time, duration), async finish() { video.close(); await output.finalize(); return new Blob([target.buffer], {type:'video/mp4'}); }, cancel:() => output.cancel()};
}
