import React from 'react';
import {AbsoluteFill, OffthreadVideo, staticFile} from 'remotion';

/**
 * Draws the matted subject (a VP9 WebM with alpha, made by segment.ts).
 * Depth is decided by the scene's z, so the same component sits in front of
 * or behind other layers. `fit` must match the background so the cutout lines up.
 */
export const SubjectLayer: React.FC<{src: string; startFrom?: number; shadow?: boolean; objectPosition?: string}> = ({src, startFrom = 0, shadow = true, objectPosition = '50% 50%'}) => {
  return (
    <AbsoluteFill style={shadow ? {filter: 'drop-shadow(0 12px 28px rgba(0,0,0,.45))'} : undefined}>
      <OffthreadVideo src={staticFile(src)} transparent muted startFrom={startFrom}
        style={{width: '100%', height: '100%', objectFit: 'cover', objectPosition}} />
    </AbsoluteFill>
  );
};

export const BackgroundVideo: React.FC<{src: string; startFrom?: number; dim?: number; muted?: boolean; objectPosition?: string}> = ({src, startFrom = 0, dim = 0, muted = false, objectPosition = '50% 50%'}) => (
  <AbsoluteFill>
    <OffthreadVideo src={staticFile(src)} muted={muted} startFrom={startFrom}
      style={{width: '100%', height: '100%', objectFit: 'cover', objectPosition}} />
    {dim > 0 ? <AbsoluteFill style={{background: `rgba(0,0,0,${dim})`}} /> : null}
  </AbsoluteFill>
);
