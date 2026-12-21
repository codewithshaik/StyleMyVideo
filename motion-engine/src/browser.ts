import {existsSync} from 'node:fs';

/**
 * Remotion's bundled chrome-headless-shell hangs on this Mac (root component
 * never mounts), while system Chrome works. Prefer REMOTION_BROWSER, then
 * system Chrome, then Remotion's default.
 */
const CANDIDATES = [
  process.env.REMOTION_BROWSER,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
];
export const browserExecutable: string | null = CANDIDATES.find((p) => p && existsSync(p)) ?? null;
