/**
 * Writes ../mcp/engine-effects.json: every engine effect as a slash skill (id, /slash, label, group, what it does,
 * default length, whether it needs the cut-out speaker, its sound hits and the params it reads). The MCP server and
 * the studio read this file, so they never need to load the engine. `npm run skills` after changing effects.ts;
 * tests/engine.test.ts fails while the file is stale.
 */
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {skillCatalog} from '../src/scene-graph/effects';

const out = fileURLToPath(new URL('../../mcp/engine-effects.json', import.meta.url));
writeFileSync(out, JSON.stringify(skillCatalog(), null, 1) + '\n');
console.log(`wrote ${out}`);
