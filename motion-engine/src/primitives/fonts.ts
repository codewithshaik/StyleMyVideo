import {loadFont as loadAnton} from '@remotion/google-fonts/Anton';
import {loadFont as loadInter} from '@remotion/google-fonts/Inter';
import {loadFont as loadPlayfair} from '@remotion/google-fonts/PlayfairDisplay';
import {loadFont as loadCaveat} from '@remotion/google-fonts/Caveat';

// All SIL Open Font License fonts served by Google Fonts.
const anton = loadAnton('normal', {weights: ['400'], subsets: ['latin']});
const inter = loadInter('normal', {weights: ['300', '400', '600', '800', '900'], subsets: ['latin']});
const playfair = loadPlayfair('normal', {weights: ['500', '700'], subsets: ['latin']});
loadPlayfair('italic', {weights: ['500'], subsets: ['latin']});
const caveat = loadCaveat('normal', {weights: ['700'], subsets: ['latin']});

export const FONTS: Record<string, string> = {
  display: anton.fontFamily,
  sans: inter.fontFamily,
  serif: playfair.fontFamily,
  hand: caveat.fontFamily,
};
export const fontFor = (name?: unknown) =>
  (typeof name === 'string' && FONTS[name]) || (typeof name === 'string' ? name : FONTS.display);
