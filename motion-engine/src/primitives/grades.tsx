import React from 'react';

/**
 * 20 film-inspired colour grades, built as SVG filters (saturation -> per-channel curves with lift,
 * gamma, gain, S-contrast and split-tone tints), plus grain / vignette / fade. These are looks
 * inspired by each film's palette, made from scratch; no LUTs or stills from the films are used.
 */
type Rgb = [number, number, number];
export type Grade = {label: string; sat: number; s?: number; lift?: Rgb; gamma?: Rgb; gain?: Rgb; sh?: Rgb; hi?: Rgb;
  mono?: boolean; keepRed?: boolean; grain?: number; vignette?: number; echo?: boolean};

const z: Rgb = [0, 0, 0], one: Rgb = [1, 1, 1];
export const GRADES: Record<string, Grade> = {
  'blade-runner-2049': {label: 'Blade Runner 2049', sat: 0.85, s: 0.35, lift: [0.035, 0.015, 0], gamma: [0.8, 0.94, 1.22], sh: [-0.02, 0.03, 0.06], hi: [0.15, 0.06, -0.12], vignette: 0.35},
  'la-la-land': {label: 'La La Land', sat: 1.35, s: 0.2, sh: [0, 0, 0.1], hi: [0.06, 0.03, 0]},
  'the-godfather': {label: 'The Godfather', sat: 0.7, s: 0.45, lift: [-0.03, -0.03, -0.03], gamma: [0.9, 0.98, 1.15], sh: [0.04, 0.02, -0.03], hi: [0.1, 0.05, -0.08], vignette: 0.45},
  'the-revenant': {label: 'The Revenant', sat: 0.45, s: 0.15, sh: [-0.02, 0.02, 0.04], hi: [-0.03, 0.01, 0.03]},
  'the-matrix': {label: 'The Matrix', sat: 0.7, s: 0.4, gamma: [1.15, 0.9, 1.12], sh: [-0.03, 0.05, -0.02]},
  'dune': {label: 'Dune', sat: 0.45, s: 0.35, gamma: [0.92, 1, 1.12], sh: [0.02, 0, -0.04], hi: [0.12, 0.06, -0.08]},
  'traffic': {label: 'Traffic', sat: 0.9, s: 0.3, gamma: [0.9, 0.95, 1.2], hi: [0.12, 0.08, -0.12], grain: 0.3},
  'joker': {label: 'Joker', sat: 0.8, s: 0.3, gamma: [1.05, 0.92, 1], sh: [0.04, -0.02, 0.08], hi: [0, 0.04, -0.02]},
  'mad-max-fury-road': {label: 'Mad Max: Fury Road', sat: 1.5, s: 0.4, gamma: [0.85, 0.97, 1.05], sh: [-0.05, 0.04, 0.1], hi: [0.14, 0.05, -0.12]},
  'amelie': {label: 'Amélie', sat: 1.3, s: 0.2, gamma: [0.95, 0.9, 1.15], sh: [0, 0.05, -0.02], hi: [0.06, 0.06, -0.08], vignette: 0.3},
  'her': {label: 'Her', sat: 0.9, s: 0.1, lift: [0.04, 0.03, 0.03], sh: [0.06, 0.01, 0.02], hi: [0.1, 0.02, 0], grain: 0.2},
  'moonlight': {label: 'Moonlight', sat: 1.2, s: 0.2, sh: [-0.04, 0.03, 0.12], hi: [0.06, -0.02, 0.06]},
  'barbie': {label: 'Barbie', sat: 1.4, s: 0.1, lift: [0.1, 0.04, 0.08], gamma: [0.75, 0.95, 0.85], sh: [0.1, 0, 0.06], hi: [0.12, 0.02, 0.08]},
  'grand-budapest-hotel': {label: 'The Grand Budapest Hotel', sat: 1.1, s: 0.1, lift: [0.04, 0.03, 0.03], sh: [0.04, 0.05, 0.03], hi: [0.06, 0.02, 0.02]},
  'wizard-of-oz': {label: 'The Wizard of Oz', sat: 1.6, s: 0.3, hi: [0.06, 0.04, -0.04], vignette: 0.3},
  'saving-private-ryan': {label: 'Saving Private Ryan', sat: 0.3, s: 0.5, lift: [-0.02, -0.02, -0.02], sh: [0, 0.01, 0.02], grain: 0.5},
  'drive': {label: 'Drive', sat: 1.2, s: 0.5, sh: [0.06, -0.03, 0.1], hi: [-0.04, 0.06, 0.08], vignette: 0.4},
  'the-lighthouse': {label: 'The Lighthouse', sat: 0, s: 0.6, mono: true, grain: 0.45, vignette: 0.6},
  'sin-city': {label: 'Sin City', sat: 0, s: 0.85, mono: true, keepRed: true, vignette: 0.3},
  'chungking-express': {label: 'Chungking Express', sat: 1.25, s: 0.25, gamma: [1, 0.92, 1.1], sh: [-0.02, 0.05, 0], hi: [0.08, 0.1, -0.06], grain: 0.35, echo: true},
};

const smooth = (x: number) => x * x * (3 - 2 * x);
/** 33-point transfer table for one channel. */
export function curve(g: Grade, ch: 0 | 1 | 2, intensity = 1) {
  const pts: number[] = [];
  for (let i = 0; i <= 32; i++) {
    const x = i / 32;
    let y = x + ((smooth(x) - x) * (g.s ?? 0));
    y = Math.pow(Math.max(0, y), (g.gamma ?? one)[ch]);
    const lift = (g.lift ?? z)[ch], gain = (g.gain ?? one)[ch];
    y = lift + y * (gain - lift);
    y += (g.sh ?? z)[ch] * (1 - x) ** 2 + (g.hi ?? z)[ch] * x ** 2;
    y = x + (y - x) * intensity;
    pts.push(Math.min(1, Math.max(0, +y.toFixed(4))));
  }
  return pts.join(' ');
}

const keepRedMatrix = '0.75 0.45 0.09 0 0  0.3 0.59 0.11 0 0  0.3 0.59 0.11 0 0  0 0 0 1 0';

/** <svg> holding one filter per grade in use. Mount once per composition. */
export const GradeDefs: React.FC<{ids: string[]; intensity?: number}> = ({ids, intensity = 1}) => (
  <svg width={0} height={0} style={{position: 'absolute'}} aria-hidden>
    <defs>
      {ids.filter((id) => GRADES[id]).map((id) => {
        const g = GRADES[id];
        return (
          <filter key={id} id={`grade-${id}`} colorInterpolationFilters="sRGB" x="0" y="0" width="100%" height="100%">
            {g.keepRed ? <feColorMatrix type="matrix" values={keepRedMatrix} /> : <feColorMatrix type="saturate" values={String(1 + (g.sat - 1) * intensity)} />}
            <feComponentTransfer>
              <feFuncR type="table" tableValues={curve(g, 0, intensity)} />
              <feFuncG type="table" tableValues={curve(g, 1, intensity)} />
              <feFuncB type="table" tableValues={curve(g, 2, intensity)} />
            </feComponentTransfer>
          </filter>
        );
      })}
    </defs>
  </svg>
);

export const gradeFilter = (id?: string) => (id && GRADES[id] ? `url(#grade-${id})` : undefined);
