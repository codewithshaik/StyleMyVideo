// Runs inside the motion engine's tsx (see mcp/motion-engine.js callEngine): reads {op, args} on stdin,
// calls that function from motion-engine/src/api.ts, and prints one {"engineResult"} or {"engineError"} line.
import {pathToFileURL} from 'node:url';

const allowed = new Set(['listStyles', 'listEffects', 'listSubtitleStyles', 'planFromPrompt', 'createJob', 'analyzeJob', 'getTimeline', 'patchTimeline',
  'renderJob', 'checkJob', 'addEffects', 'makeVideo']);
let input = '';
for await (const chunk of process.stdin) input += chunk;
const print = value => process.stdout.write(`\n${JSON.stringify(value)}\n`);
try {
  const {op, args = []} = JSON.parse(input || '{}');
  if (!allowed.has(op)) throw new Error(`unknown engine call ${op}`);
  const api = await import(pathToFileURL(process.env.MOTION_ENGINE_API).href);
  print({engineResult:await api[op](...args) ?? null});
} catch (error) {
  print({engineError:String(error?.message || error)});
}
