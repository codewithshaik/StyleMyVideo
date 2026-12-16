import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';

const projectRoot=fileURLToPath(new URL('..',import.meta.url));

test('generated Guides index opens the editor without an undefined template',()=>{
  execFileSync(process.execPath,['scripts/gen-seo-pages.mjs'],{cwd:projectRoot,stdio:'pipe'});
  const page=readFileSync(new URL('../public/guides/index.html',import.meta.url),'utf8');
  assert.doesNotMatch(page,/template=undefined/);
  assert.match(page,/href="\/studio\.html"/);
});
