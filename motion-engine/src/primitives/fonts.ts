import {loadFont as loadAnton} from '@remotion/google-fonts/Anton';
import {loadFont as loadInter} from '@remotion/google-fonts/Inter';

// Both are SIL Open Font License fonts served by Google Fonts.
const anton = loadAnton('normal', {weights: ['400'], subsets: ['latin']});
const inter = loadInter('normal', {weights: ['600', '800'], subsets: ['latin']});

export const FONTS: Record<string, string> = {
  display: anton.fontFamily,
  sans: inter.fontFamily,
};
export const fontFor = (name?: unknown) =>
  (typeof name === 'string' && FONTS[name]) || (typeof name === 'string' ? name : FONTS.display);
