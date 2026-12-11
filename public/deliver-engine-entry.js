import {
  BufferTarget, MediaStreamAudioTrackSource, MediaStreamVideoTrackSource,
  Mp4OutputFormat, Output, Quality, StreamTarget, WebMOutputFormat, canEncode,
} from 'mediabunny';

export async function prepareDeliver({videoTrack,audioTrack,target,format,fps,bitrate}){
  const videoCodec=format==='mp4'?'avc':'vp9';
  const audioCodec=format==='mp4'?'aac':'opus';
  if(!await canEncode(videoCodec))throw new Error(`${videoCodec.toUpperCase()} encoding is unavailable in this browser.`);
  if(audioTrack&&!await canEncode(audioCodec))throw new Error(`${audioCodec.toUpperCase()} audio encoding is unavailable; turn off audio or choose another format.`);
  const output=new Output({
    format:format==='mp4'?new Mp4OutputFormat({fastStart:target instanceof StreamTarget?'fragmented':'in-memory'}):new WebMOutputFormat(),
    target,
  });
  const videoSource=new MediaStreamVideoTrackSource(videoTrack,{
    codec:videoCodec,quality:new Quality({bitrate}),keyFrameInterval:2,
  },{frameRate:fps,timestampBase:'synced-zero'});
  output.addVideoTrack(videoSource);
  if(audioTrack){
    output.addAudioTrack(new MediaStreamAudioTrackSource(audioTrack,{
      codec:audioCodec,quality:new Quality({bitrate:format==='mp4'?192000:160000}),
    },{timestampBase:'synced-zero'}));
  }
  await output.start();
  return {output,target,async finish(){await output.finalize();return target.buffer;},cancel(){return output.cancel();}};
}

export {BufferTarget,StreamTarget};
