import React from 'react';
import {AbsoluteFill, Audio, Sequence, staticFile, useVideoConfig} from 'remotion';
import type {Scene, SceneGraph} from './types';
import {frameSource} from './framing';
import {WordTimeline} from '../primitives/WordTimeline';
import {Caption, type CaptionProps} from '../primitives/Caption';
import {BackgroundVideo, SubjectLayer} from '../primitives/SubjectLayer';
import {ImageLayer} from '../primitives/ImageLayer';
import {Infographic, type InfographicProps} from '../primitives/Infographic';
import {GlassRibbon, type GlassRibbonProps} from '../primitives/GlassRibbon';
import {Text3D, type Text3DProps} from '../primitives/Text3D';
import {BeatCut, type Clip, type Shot} from '../primitives/BeatCut';
import {CollagePaper, MarkerText, type CollageItem, type PaperPack} from '../primitives/CollagePaper';
import {Overlay, type OverlayKind} from '../primitives/Overlay';

type Ctx = {graph: SceneGraph; W: number; H: number};
type Renderer = (scene: Scene, ctx: Ctx) => React.ReactNode;

const str = (v: unknown, d = '') => (typeof v === 'string' ? v : d);
const num = (v: unknown, d: number) => (typeof v === 'number' ? v : d);

/** Framing for a scene: a speaker's own footage, or the job's main footage. */
const sceneFrame = (s: Scene, {graph, W, H}: Ctx) => {
  const sp = graph.speakers?.find((x) => x.id === s.params.speaker);
  const anchor = sp?.anchor ?? graph.subjectAnchor;
  return frameSource(graph.sourceSize, anchor, W, H);
};

/** anchor:'head' places text relative to the subject's head, in every aspect ratio. */
const captionProps = (s: Scene, ctx: Ctx): CaptionProps => {
  const p = s.params as unknown as CaptionProps & {anchor?: string; headOffset?: number; speaker?: string};
  const sp = ctx.graph.speakers?.find((x) => x.id === p.speaker);
  const anchor = sp?.anchor ?? ctx.graph.subjectAnchor;
  if (p.anchor !== 'head' || !anchor) return p;
  const fr = sceneFrame(s, ctx);
  const src = ctx.graph.sourceSize;
  return {...p, y: fr.toFrameY(anchor.top + (p.headOffset ?? 0.1)),
    basis: src ? Math.min(src.width, src.height) * fr.scale : undefined};
};

/** layer -> primitive. A new style never touches this file unless it needs a new primitive. */
const RENDERERS: Record<Scene['layer'], Renderer> = {
  background: (s, ctx) => {
    const p = s.params;
    if (typeof p.image === 'string') return <ImageLayer src={p.image} dim={num(p.dim, 0)} blurBg={p.blurBg === true}
      zoom={(p.zoom as [number, number]) ?? undefined} pan={(p.pan as [number, number]) ?? undefined} />;
    const sp = ctx.graph.speakers?.find((x) => x.id === p.speaker);
    const src = str(p.src, sp?.video ?? ctx.graph.media.video ?? '');
    if (!src) return <AbsoluteFill style={{background: str(p.color, '#0b0b0f')}} />;
    // Video inside a Sequence restarts at 0, so seek to the scene start (plus any in-point).
    return <BackgroundVideo src={src} startFrom={s.startFrame + num(p.offsetFrames, 0)} dim={num(p.dim, 0)} muted
      objectPosition={sceneFrame(s, ctx).objectPosition} />;
  },
  cutout: (s, ctx) => {
    const sp = ctx.graph.speakers?.find((x) => x.id === s.params.speaker);
    const src = str(s.params.src, sp?.subject ?? ctx.graph.media.subject ?? '');
    return src ? <SubjectLayer src={src} startFrom={s.startFrame + num(s.params.offsetFrames, 0)} shadow={s.params.shadow !== false}
      objectPosition={sceneFrame(s, ctx).objectPosition} /> : null;
  },
  text: (s, ctx) => <Caption {...captionProps(s, ctx)} />,
  caption: (s, ctx) => <Caption {...captionProps(s, ctx)} />,
  infographic: (s) => <Infographic {...(s.params as unknown as InfographicProps)} />,
  ribbon: (s, ctx) => {
    const p = s.params as unknown as GlassRibbonProps & {anchor?: string; chestOffset?: number};
    const anchor = ctx.graph.subjectAnchor;
    if (p.anchor === 'chest' && anchor) return <GlassRibbon {...p} y={Math.min(0.86, sceneFrame(s, ctx).toFrameY(anchor.top + (p.chestOffset ?? 0.3)))} />;
    return <GlassRibbon {...p} />;
  },
  text3d: (s, ctx) => {
    const p = s.params as unknown as Text3DProps & {anchor?: string; headOffset?: number};
    let extra: Partial<Text3DProps> = {startFrame: s.startFrame};
    if (p.mode === 'tracked' && ctx.graph.track) {
      const fr = sceneFrame(s, ctx);
      extra.points = ctx.graph.track.map((pt) => (pt ? [fr.toFrameX(pt[0]), fr.toFrameY(pt[1])] : null));
    }
    if (p.anchor === 'head' && ctx.graph.subjectAnchor) extra.y = sceneFrame(s, ctx).toFrameY(ctx.graph.subjectAnchor.top + (p.headOffset ?? 0.1));
    return <Text3D {...p} {...extra} />;
  },
  beatcut: (s, ctx) => <BeatCut clips={s.params.clips as Clip[]} shots={s.params.shots as Shot[]} beats={ctx.graph.beats}
    pulse={num(s.params.pulse, 0.04)} flash={s.params.flash !== false} />,
  collage: (s) => (
    <CollagePaper pack={str(s.params.pack, 'newsprint') as PaperPack} items={(s.params.items as CollageItem[]) ?? []}>
      {typeof s.params.marker === 'string' ? <MarkerText text={s.params.marker} pack={str(s.params.pack, 'newsprint') as PaperPack}
        y={num(s.params.markerY, 0.82)} size={num(s.params.markerSize, 0.055)} at={num(s.params.markerAt, 8)} /> : null}
    </CollagePaper>
  ),
  overlay: (s) => <Overlay kind={str(s.params.kind, 'grain') as OverlayKind} color={str(s.params.color, '#ffb347')}
    intensity={num(s.params.intensity, 1)} count={num(s.params.count, 60)} sprites={s.params.sprites as string[] | undefined} />,
  sfx: (s) => <Audio src={staticFile(str(s.params.src))} volume={num(s.params.volume, 0.6)} playbackRate={num(s.params.rate, 1)} />,
};

export const SceneGraphPlayer: React.FC<{timeline: SceneGraph}> = ({timeline}) => {
  const {width: W, height: H} = useVideoConfig();
  const ctx: Ctx = {graph: timeline, W, H};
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
              {render(scene, ctx)}
            </Sequence>
          );
        })}
      </WordTimeline>
      {timeline.media.audio ? <Audio src={staticFile(timeline.media.audio)} /> : null}
      {timeline.media.music ? <Audio src={staticFile(timeline.media.music)} volume={timeline.media.musicVolume ?? 0.8} /> : null}
    </AbsoluteFill>
  );
};
