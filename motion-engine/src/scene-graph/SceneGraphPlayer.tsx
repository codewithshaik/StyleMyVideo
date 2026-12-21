import React from 'react';
import {AbsoluteFill, Audio, Sequence, staticFile, useVideoConfig} from 'remotion';
import {framing} from './framing';
import type {Scene, SceneGraph} from './types';
import {WordTimeline} from '../primitives/WordTimeline';
import {Caption, type CaptionProps} from '../primitives/Caption';
import {BackgroundVideo, SubjectLayer} from '../primitives/SubjectLayer';

type Frame = ReturnType<typeof framing> & {basis: number};
type Renderer = (scene: Scene, graph: SceneGraph, frame: Frame) => React.ReactNode;

const str = (v: unknown, d = '') => (typeof v === 'string' ? v : d);
const num = (v: unknown, d: number) => (typeof v === 'number' ? v : d);

/** anchor:'head' places text relative to the subject's head, in every aspect ratio. */
const captionProps = (s: Scene, g: SceneGraph, fr: Frame): CaptionProps => {
  const p = s.params as unknown as CaptionProps & {anchor?: string; headOffset?: number};
  if (p.anchor !== 'head' || !g.subjectAnchor) return p;
  return {...p, y: fr.toFrameY(g.subjectAnchor.top + (p.headOffset ?? 0.1)), basis: fr.basis};
};

/** layer -> primitive. Adding a style never touches this file unless it needs a new primitive. */
const RENDERERS: Partial<Record<Scene['layer'], Renderer>> = {
  background: (s, g, fr) => {
    const src = str(s.params.src, g.media.video ?? '');
    if (!src) return <AbsoluteFill style={{background: str(s.params.color, '#0b0b0f')}} />;
    // OffthreadVideo inside a Sequence restarts at 0, so seek to the scene start.
    return <BackgroundVideo src={src} startFrom={s.startFrame} dim={num(s.params.dim, 0)} muted objectPosition={fr.objectPosition} />;
  },
  cutout: (s, g, fr) => {
    const src = str(s.params.src, g.media.subject ?? '');
    return src ? <SubjectLayer src={src} startFrom={s.startFrame} shadow={s.params.shadow !== false} objectPosition={fr.objectPosition} /> : null;
  },
  text: (s, g, fr) => <Caption {...captionProps(s, g, fr)} />,
  caption: (s, g, fr) => <Caption {...captionProps(s, g, fr)} />,
};

export const SceneGraphPlayer: React.FC<{timeline: SceneGraph}> = ({timeline}) => {
  const {width, height} = useVideoConfig();
  const fr = framing(timeline, width, height);
  const src = timeline.sourceSize;
  const frame: Frame = {...fr, basis: src ? Math.min(src.width, src.height) * fr.scale : Math.min(width, height)};
  const scenes = [...timeline.scenes].sort((a, b) => a.z - b.z || a.startFrame - b.startFrame);
  return (
    <AbsoluteFill style={{background: '#000'}}>
      <WordTimeline words={timeline.words}>
        {scenes.map((scene) => {
          const render = RENDERERS[scene.layer];
          if (!render) return null;
          const duration = Math.max(1, scene.endFrame - scene.startFrame);
          return (
            <Sequence key={scene.id} from={scene.startFrame} durationInFrames={duration} name={`${scene.layer}:${scene.id}`}>
              {render(scene, timeline, frame)}
            </Sequence>
          );
        })}
      </WordTimeline>
      {timeline.media.audio ? <Audio src={staticFile(timeline.media.audio)} /> : null}
    </AbsoluteFill>
  );
};
