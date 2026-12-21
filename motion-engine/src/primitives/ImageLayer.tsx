import React from 'react';
import {AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';

/** Ken Burns photo background: slow push-in / pan, used by the real-estate and collage presets. */
export const ImageLayer: React.FC<{src: string; zoom?: [number, number]; pan?: [number, number]; dim?: number; blurBg?: boolean}> = ({src, zoom = [1.05, 1.18], pan = [-0.02, 0.02], dim = 0, blurBg = false}) => {
  const frame = useCurrentFrame();
  const {durationInFrames} = useVideoConfig();
  const p = interpolate(frame, [0, durationInFrames], [0, 1], {extrapolateRight: 'clamp'});
  const s = zoom[0] + (zoom[1] - zoom[0]) * p;
  const x = (pan[0] + (pan[1] - pan[0]) * p) * 100;
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: '#000'}}>
      {blurBg ? <Img src={staticFile(src)} style={{position: 'absolute', width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(40px) brightness(.6)', transform: 'scale(1.2)'}} /> : null}
      <Img src={staticFile(src)} style={{width: '100%', height: '100%', objectFit: blurBg ? 'contain' : 'cover', transform: `scale(${s}) translateX(${x}%)`}} />
      {dim > 0 ? <AbsoluteFill style={{background: `rgba(0,0,0,${dim})`}} /> : null}
    </AbsoluteFill>
  );
};
