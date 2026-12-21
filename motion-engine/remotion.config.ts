import {Config} from '@remotion/cli/config';
import {browserExecutable} from './src/browser';

Config.setVideoImageFormat('jpeg');
Config.setOverwriteOutput(true);
// Job media is linked into ./public/jobs/<id>/ and read with staticFile().
Config.setPublicDir('./public');
if (browserExecutable) Config.setBrowserExecutable(browserExecutable);
