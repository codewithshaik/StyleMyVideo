import type {CaptionProps, CaptionVariant} from '../primitives/Caption';

/**
 * 60 named subtitle styles = 10 looks x 6 caption variants. Each is a ready
 * params object for the caption layer (merge `words`, x/y as needed).
 */
const LOOKS: Record<string, Partial<CaptionProps>> = {
  'hormozi-yellow': {font: 'display', uppercase: true, color: '#ffffff', accent: '#ffd400', size: 0.1},
  'mrbeast-pop': {font: 'display', uppercase: true, color: '#ffffff', accent: '#2ee6ff', size: 0.11},
  'clean-white': {font: 'sans', uppercase: false, color: '#ffffff', accent: '#ffffff', size: 0.06},
  'neon-pink': {font: 'sans', uppercase: true, color: '#ffe6f5', accent: '#ff2bd6', size: 0.075},
  'lime-gamer': {font: 'display', uppercase: true, color: '#ffffff', accent: '#9dff00', size: 0.1},
  'luxury-gold': {font: 'sans', uppercase: true, color: '#fffaf0', accent: '#e9c46a', size: 0.06},
  'podcast-red': {font: 'sans', uppercase: false, color: '#ffffff', accent: '#ff5c39', size: 0.06},
  'calm-mint': {font: 'sans', uppercase: false, color: '#f4fffb', accent: '#9be7d8', size: 0.06},
  'news-blue': {font: 'sans', uppercase: true, color: '#ffffff', accent: '#3aa0ff', size: 0.065},
  'bold-orange': {font: 'display', uppercase: true, color: '#ffffff', accent: '#ff7a1a', size: 0.105},
};
const VARIANTS: CaptionVariant[] = ['bounce', 'glow', 'tracked', 'ribbon', 'ring', 'blur-rise'];

export const SUBTITLE_STYLES: Record<string, Partial<CaptionProps>> = Object.fromEntries(
  Object.entries(LOOKS).flatMap(([look, p]) => VARIANTS.map((v) => [`${look}-${v}`, {...p, variant: v, size: v === 'ring' ? (p.size ?? 0.07) * 1.6 : p.size}])),
);
