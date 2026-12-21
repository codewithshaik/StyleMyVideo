import React from 'react';
import {AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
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
import {Studio, type StudioProps} from '../primitives/Studio';
import {Promo, type PromoProps} from '../primitives/Promo';
import {Fx, type FxProps} from '../primitives/Fx';
import {GRADES, GradeDefs} from '../primitives/grades';
import {CameraDecor, CameraWrap, type Role} from './camera';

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

/** How far (as a fraction of frame height) a text block can move up before its top leaves a 3% safe margin. */
const textTopMargin = (s: Scene, ctx: Ctx) => {
  const p = captionProps(s, ctx);
  const n = Array.isArray(p.words) ? p.words.length : String((s.params as {text?: string}).text ?? '').split(/\s+/).length;
  const fontPx = (p.basis ?? Math.min(ctx.W, ctx.H)) * (p.size ?? 0.1);
  const half = ((n > 1 ? 2 : 1) * fontPx * 1.02) / 2 / ctx.H;
  return (p.y ?? 0.5) - half - 0.03; // negative: already too high, so push it down
};

type HeadTrack = NonNullable<SceneGraph['headTrack']>;
const median = (xs: number[]) => { const a = [...xs].sort((x, y) => x - y); return a[Math.floor(a.length / 2)] ?? 0; };

/**
 * Head follow: text anchored to the head is laid out at the head's median position, then moved
 * frame by frame by how far the (smoothed) face has moved from there, and scaled gently as it
 * comes closer or moves away. Works in every aspect ratio through the scene's framing.
 */
const HeadFollow: React.FC<{track: HeadTrack; from: number; fr: ReturnType<typeof frameSource>; scale?: boolean; baseY?: number; children: React.ReactNode}> = ({track, from, fr, scale = true, baseY, children}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const ref = React.useMemo(() => {
    const g = track.filter(Boolean) as [number, number, number][];
    return g.length ? [median(g.map((t) => t[0])), median(g.map((t) => t[1])), median(g.map((t) => t[2]))] : null;
  }, [track]);
  const now = track[Math.min(track.length - 1, Math.max(0, from + frame))];
  if (!ref || !now) return <>{children}</>;
  const dx = (fr.toFrameX(now[0]) - fr.toFrameX(ref[0])) * width;
  let dy = (fr.toFrameY(now[1]) - fr.toFrameY(ref[1])) * height;
  // never push head-anchored text off the top of the frame when the speaker leans up or the shot is tighter
  if (baseY !== undefined) dy = Math.max(dy, -baseY * height);
  const k = scale ? Math.min(1.12, Math.max(0.9, now[2] / ref[2])) : 1;
  const ox = fr.toFrameX(ref[0]) * 100, oy = fr.toFrameY(ref[1]) * 100;
  return <AbsoluteFill style={{transform: `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px) scale(${k.toFixed(4)})`, transformOrigin: `${ox}% ${oy}%`}}>{children}</AbsoluteFill>;
};

const headTrackFor = (s: Scene, ctx: Ctx) => ctx.graph.speakers?.find((x) => x.id === s.params.speaker)?.headTrack ?? ctx.graph.headTrack;

/** Head position in output-frame coordinates for a scene (face track through the scene's framing). */
const headFn = (s: Scene, ctx: Ctx) => {
  const track = headTrackFor(s, ctx);
  if (!track) return undefined;
  const fr = sceneFrame(s, ctx);
  // f is a source-footage frame (scene start + in-point + local frame)
  return (f: number) => { const p = track[Math.min(track.length - 1, Math.max(0, f))]; return p ? {x: fr.toFrameX(p[0]), y: fr.toFrameY(p[1]), h: p[2] * fr.scale * ((ctx.graph.sourceSize?.height ?? ctx.H) / ctx.H)} : null; };
};

const roleOf = (s: Scene): Role | null => {
  if (['background', 'beatcut', 'collage'].includes(s.layer)) return 'bg';
  if (s.layer === 'cutout' || (s.params.anchor === 'head' && s.params.camera !== false)) return 'subject';
  if (s.layer === 'fx' && s.params.camera === true) return 'bg';
  return null;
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
  camera: (s) => <CameraDecor scene={s} />,
  grade: (s) => {
    const g = GRADES[str(s.params.id)];
    if (!g) return null;
    return <>
      {g.grain ? <Overlay kind="grain" intensity={g.grain * 1.6} /> : null}
      {g.vignette ? <Overlay kind="vignette" intensity={g.vignette} /> : null}
    </>;
  },
  fx: (s, ctx) => {
    const fr = sceneFrame(s, ctx);
    const sp = ctx.graph.speakers?.find((x) => x.id === s.params.speaker);
    return <Fx {...(s.params as unknown as FxProps)} sceneStart={s.startFrame + num(s.params.offsetFrames, 0)} head={headFn(s, ctx)}
      video={str(s.params.video, sp?.video ?? ctx.graph.media.video ?? '') || undefined} subject={str(s.params.subject, sp?.subject ?? ctx.graph.media.subject ?? '') || undefined}
      objectPosition={fr.objectPosition} photos={(s.params.photos as string[]) ?? ctx.graph.media.photos} clips={(s.params.clips as string[]) ?? ctx.graph.media.clips} />;
  },
  studio: (s, ctx) => {
    const fr = sceneFrame(s, ctx);
    return <Studio {...(s.params as unknown as StudioProps)} sceneStart={s.startFrame + num(s.params.offsetFrames, 0)} head={headFn(s, ctx)}
      subject={str(s.params.subject, ctx.graph.media.subject ?? '') || undefined} video={str(s.params.video, ctx.graph.media.video ?? '') || undefined}
      objectPosition={fr.objectPosition} />;
  },
  promo: (s) => <Promo {...(s.params as unknown as PromoProps)} />,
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
  sfx: (s) => <Audio src={staticFile(str(s.params.src))} volume={num(s.params.volume, 0.6)} playbackRate={num(s.params.rate, 1)} trimBefore={Math.round(num(s.params.trimSec, 0) * 30)}
    trimAfter={s.params.endSec === undefined ? undefined : Math.max(Math.round(num(s.params.trimSec, 0) * 30) + 1, Math.round(num(s.params.endSec, 0) * 30))} />,
};

export const SceneGraphPlayer: React.FC<{timeline: SceneGraph}> = ({timeline}) => {
  const {width: W, height: H} = useVideoConfig();
  const ctx: Ctx = {graph: timeline, W, H};
  const scenes = [...timeline.scenes].sort((a, b) => a.z - b.z || a.startFrame - b.startFrame);
  const cameras = timeline.scenes.filter((s) => s.layer === 'camera');
  const grades = timeline.scenes.filter((s) => s.layer === 'grade');
  const gradeIds = [...new Set(grades.map((g) => String(g.params.id)))];
  return (
    <AbsoluteFill style={{background: '#000'}}>
      {gradeIds.length ? <GradeDefs ids={gradeIds} /> : null}
      <WordTimeline words={timeline.words}>
        {scenes.map((scene) => {
          const render = RENDERERS[scene.layer];
          if (!render) return null;
          const duration = Math.max(1, scene.endFrame - scene.startFrame);
          const track = (scene.params.anchor === 'head' || scene.params.anchor === 'chest') && scene.params.follow !== false ? headTrackFor(scene, ctx) : undefined;
          let body = render(scene, ctx);
          const role = roleOf(scene);
          if (role && (cameras.length || grades.length) && scene.params.camera !== false) body = <CameraWrap role={role} cameras={cameras} grades={grades}
            from={scene.startFrame}>{body}</CameraWrap>;
          return (
            <Sequence key={scene.id} from={scene.startFrame} durationInFrames={duration} name={`${scene.layer}:${scene.id}`}>
              {track ? <HeadFollow track={track} from={scene.startFrame + num(scene.params.offsetFrames, 0)} fr={sceneFrame(scene, ctx)}
                scale={scene.layer !== 'text3d' && scene.params.anchor === 'head'}
                baseY={['text', 'caption'].includes(scene.layer) ? textTopMargin(scene, ctx) : undefined}>{body}</HeadFollow> : body}
            </Sequence>
          );
        })}
      </WordTimeline>
      {timeline.media.audio ? <Audio src={staticFile(timeline.media.audio)} /> : null}
      {timeline.media.music ? <Audio src={staticFile(timeline.media.music)} volume={timeline.media.musicVolume ?? 0.8} /> : null}
    </AbsoluteFill>
  );
};
