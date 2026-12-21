import React, {useMemo} from 'react';
import {ThreeCanvas} from '@remotion/three';
import {spring, staticFile, useCurrentFrame, useVideoConfig, interpolate} from 'remotion';
import {useLoader, type ThreeElements} from '@react-three/fiber';
import * as THREE from 'three';
import {FontLoader} from 'three/examples/jsm/loaders/FontLoader.js';
import {TextGeometry} from 'three/examples/jsm/geometries/TextGeometry.js';
import fontJson from '../fonts/anton.typeface.json';
import type {WordStamp} from '../scene-graph/types';

const FONT = new FontLoader().parse(fontJson as never);
const FOV = 40, CAM_Z = 12;
/** World-space height visible at z=0 for the default camera. */
const visibleH = 2 * Math.tan((FOV / 2) * Math.PI / 180) * CAM_Z;

export type Text3DProps = {
  mode: 'static' | 'orbit' | 'flythrough' | 'tracked';
  text?: string;
  words?: WordStamp[];
  color?: string; side?: string;
  /** Screen position of the text centre (normalised); for orbit it is the ring centre. */
  x?: number; y?: number;
  size?: number;
  /** orbit: which half of the ring to draw, so a cutout can sit between back and front */
  half?: 'all' | 'back' | 'front';
  /** flythrough: photo planes flown past */
  photos?: string[];
  /** tracked: per-frame screen points (normalised frame coords), absolute frames */
  points?: ([number, number] | null)[];
  /** absolute frame this scene starts at (to index points) */
  startFrame?: number;
};

const useGeometry = (text: string, size: number, depth = 0.35) => useMemo(() => {
  const g = new TextGeometry(text, {font: FONT, size, depth: depth * size, curveSegments: 6, bevelEnabled: true,
    bevelThickness: 0.04 * size, bevelSize: 0.025 * size, bevelSegments: 3});
  g.computeBoundingBox();
  g.center();
  return g;
}, [text, size, depth]);

const useMaterials = (color: string, side: string, clip?: THREE.Plane[]) => useMemo(() => [
  new THREE.MeshStandardMaterial({color, metalness: 0.25, roughness: 0.3, clippingPlanes: clip ?? null}),
  new THREE.MeshStandardMaterial({color: side, metalness: 0.5, roughness: 0.45, clippingPlanes: clip ?? null}),
], [color, side, clip]);

const Lights: React.FC = () => (
  <>
    <ambientLight intensity={0.55} />
    <directionalLight position={[4, 6, 8]} intensity={2.2} />
    <directionalLight position={[-6, -2, 4]} intensity={0.8} color="#88aaff" />
    <pointLight position={[0, 0, 6]} intensity={30} distance={30} />
  </>
);

/** fit: max world width (measured from the real glyph bounding box, not a per-letter guess). */
const Word: React.FC<{text: string; size: number; color: string; side: string; clip?: THREE.Plane[]; fit?: number; opacity?: number} & ThreeElements['group']> = ({text, size, color, side, clip, fit, opacity = 1, ...rest}) => {
  const geo = useGeometry(text, size);
  const mats = useMaterials(color, side, clip);
  for (const m of mats) { m.transparent = opacity < 1; m.opacity = opacity; }
  const bb = geo.boundingBox!;
  const w = bb.max.x - bb.min.x;
  const k = fit && w > fit ? fit / w : 1;
  return <group {...rest}><mesh geometry={geo} material={mats} scale={k} visible={opacity > 0.01} /></group>;
};

const StaticScene: React.FC<Text3DProps> = ({text = '', x = 0.5, y = 0.4, size = 1.4, color = '#ffffff', side = '#ffb000'}) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const aspect = width / height;
  const s = spring({frame, fps, config: {damping: 12, stiffness: 120}});
  const lines = text.toUpperCase().split('\n');
  // Fit the longest line into 85% of the visible width.
  const visW = visibleH * aspect;
  const longest = Math.max(...lines.map((l) => l.length), 1);
  const sz = Math.min(size, (visW * 0.85) / (longest * 0.55));
  const wx = (x - 0.5) * visW, wy = (0.5 - y) * visibleH;
  return (
    <group position={[wx, wy, 0]} rotation={[0.08 * Math.sin(frame / 40), -0.35 + 0.35 * s + 0.06 * Math.sin(frame / 55), 0]} scale={0.3 + 0.7 * s}>
      {lines.map((l, i) => <Word key={i} text={l} size={sz} color={color} side={side} fit={visW * 0.82} position={[0, ((lines.length - 1) / 2 - i) * sz * 1.25, 0]} />)}
    </group>
  );
};

const OrbitScene: React.FC<Text3DProps> = ({text = '', y = 0.3, size = 0.55, color = '#ffffff', side = '#ffb000', half = 'all'}) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const label = `${text.toUpperCase()} • `;
  const radius = Math.min(visibleH * (width / height), visibleH) * 0.4;
  // Even spacing: as many characters as fit the circumference, repeating the label.
  const slots = Math.max(label.length, Math.floor((2 * Math.PI * radius) / (size * 0.62)));
  const chars = Array.from({length: slots}, (_, i) => label[i % label.length]);
  const clip = useMemo(() => half === 'all' ? undefined : [new THREE.Plane(new THREE.Vector3(0, 0, half === 'back' ? -1 : 1), 0)], [half]);
  const rot = (frame / fps) * 0.9;
  const s = spring({frame, fps, config: {damping: 14}});
  const wy = (0.5 - y) * visibleH;
  return (
    <group position={[0, wy, 0]} rotation={[0.32, 0, -0.06]} scale={s}>
      <group rotation={[0, rot, 0]}>
        {chars.map((c, i) => {
          const a = (i / chars.length) * Math.PI * 2;
          return c.trim() ? <Word key={i} text={c} size={size} color={color} side={side} clip={clip}
            position={[Math.sin(a) * radius, 0, Math.cos(a) * radius]} rotation={[0, a, 0]} /> : null;
        })}
      </group>
    </group>
  );
};

const PhotoPlane: React.FC<{src: string; position: [number, number, number]; w: number}> = ({src, position, w}) => {
  const tex = useLoader(THREE.TextureLoader, staticFile(src));
  tex.colorSpace = THREE.SRGBColorSpace;
  const img = tex.image as {width: number; height: number};
  const h = w * (img.height / img.width);
  return <mesh position={position}><planeGeometry args={[w, h]} /><meshBasicMaterial map={tex} toneMapped={false} /></mesh>;
};

const FlyScene: React.FC<Text3DProps> = ({words = [], photos = [], size = 1.6, color = '#ffffff', side = '#ffb000', startFrame = 0}) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const t = (frame + startFrame) / fps;
  const gap = 9;
  const aspect = width / height;
  // Camera reaches word i (at z = -i*gap) when it is spoken.
  const times = words.map((w) => w.start);
  const idx = times.length ? Math.max(0, times.filter((s) => s <= t).length - 1) : 0;
  const t0 = times[idx] ?? 0, t1 = times[idx + 1] ?? t0 + 1.2;
  const p = Math.min(1, Math.max(0, (t - t0) / Math.max(0.2, t1 - t0)));
  // Word i sits 8 units in front of the camera when spoken and passes through it as the next word starts.
  const offset = (idx + p) * gap + 4;
  const visW = visibleH * aspect;
  const photoW = Math.max(visW, visibleH * 0.9) * 2.2;
  return (
    <>
      <group position={[0, 0, offset]}>
        {photos.map((src, i) => <PhotoPlane key={src} src={src} w={photoW} position={[0, 0, -(i * gap * Math.max(1, words.length / Math.max(1, photos.length))) - gap * 1.6]} />)}
        {words.map((w, i) => {
          const sz = Math.min(size, (visW * 0.8) / (Math.max(1, w.word.length) * 0.55));
          // Fit to 75% of the frame at the distance it is read from (spoken = 4 units in front of the origin),
          // then fade out as the camera closes in, so a word never fills the screen.
          const z = offset - i * gap;
          const readW = visW * 0.75 * (CAM_Z - 4) / CAM_Z;
          const op = interpolate(z, [-gap * 2.5, -gap * 1.5, 4.5, CAM_Z - 1.5], [0, 1, 1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
          return <Word key={i} text={w.word.toUpperCase().replace(/[^\w$%&'-]/g, '')} size={sz} color={color} side={side} fit={readW} opacity={op}
            position={[Math.sin(i * 1.7) * visW * 0.08, Math.cos(i * 1.3) * visibleH * 0.06, -i * gap]} rotation={[0, Math.sin(i) * 0.25, 0]} />;
        })}
      </group>
    </>
  );
};

const TrackedScene: React.FC<Text3DProps> = (p) => <StaticScene {...p} x={0.5} y={0.5} />;

/** React Three Fiber text with a frame-driven camera rig, inside Remotion's ThreeCanvas. */
export const Text3D: React.FC<Text3DProps> = (props) => {
  const {width, height} = useVideoConfig();
  const frame = useCurrentFrame();
  const camera = {fov: FOV, position: [0, 0, CAM_Z] as [number, number, number], near: 0.1, far: 400};
  let wrap: React.CSSProperties = {position: 'absolute', inset: 0};
  if (props.mode === 'tracked') {
    const pt = props.points?.[(props.startFrame ?? 0) + frame] ?? null;
    const [px, py] = pt ?? [props.x ?? 0.5, props.y ?? 0.5];
    wrap = {position: 'absolute', left: (px - 0.5) * width, top: (py - 0.5) * height - height * 0.08, width, height,
      opacity: interpolate(frame, [0, 6], [0, 1], {extrapolateRight: 'clamp'})};
  }
  return (
    <div style={wrap}>
      <ThreeCanvas width={width} height={height} camera={camera} gl={{alpha: true, antialias: true}}
        onCreated={({gl}) => { gl.localClippingEnabled = true; }}>
        <Lights />
        {props.mode === 'orbit' ? <OrbitScene {...props} /> : props.mode === 'flythrough' ? <FlyScene {...props} />
          : props.mode === 'tracked' ? <TrackedScene {...props} /> : <StaticScene {...props} />}
      </ThreeCanvas>
    </div>
  );
};
