import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,symlink,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {loadAssetLibrary,resolveAssetFile,resolveLicenseEvidence,parseCsv} from '../asset-library.mjs';

test('CSV parser preserves quoted commas, quotes, and newlines',()=>{
  assert.deepEqual(parseCsv('\uFEFFname,notes\r\n"Whoosh, soft","line one\nline two"'),[
    {name:'Whoosh, soft',notes:'line one\nline two'},
  ]);
});

test('library exposes only catalogued CC0 and OFL files within its asset root',async t=>{
  const root=await mkdtemp(path.join(os.tmpdir(),'style-video-assets-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const assets=path.join(root,'_creative_assets');
  await mkdir(path.join(assets,'audio'),{recursive:true});
  await writeFile(path.join(assets,'audio','clear.wav'),'audio');
  await writeFile(path.join(assets,'audio','font.ttf'),'font');
  await writeFile(path.join(assets,'audio','LICENSE.txt'),'CC0 license notice');
  await writeFile(path.join(root,'outside.wav'),'outside');
  await symlink(path.join(root,'outside.wav'),path.join(assets,'audio','linked.wav'));
  const headers='path,category,creator,source,license,license_evidence,format,size_bytes,sha256,status';
  const rows=[
    '_creative_assets/audio/clear.wav,audio/sound-effects,tester,https://example.com,CC0-1.0,_creative_assets/audio/LICENSE.txt,wav,5,,verified',
    '_creative_assets/audio/previews/preview.mp3,audio/sound-effects,tester,https://example.com,CC0-1.0,_creative_assets/audio/LICENSE.txt,mp3,3,,verified',
    '_creative_assets/audio/font.ttf,graphics/fonts,tester,https://example.com,SIL-OFL-1.1,https://example.com/ofl,ttf,4,,verified',
    '_creative_assets/audio/linked.wav,audio/sound-effects,tester,https://example.com,CC0-1.0,https://example.com/license,wav,7,,verified',
    '_creative_assets/../outside.wav,audio/sound-effects,tester,https://example.com,CC0-1.0,https://example.com/license,wav,7,,verified',
    '_creative_assets/audio/clear.wav,audio/sound-effects,tester,https://example.com,Unknown,https://example.com/license,wav,5,,unverified',
  ];
  await writeFile(path.join(assets,'ASSET_INDEX.csv'),headers+'\n'+rows.join('\n')+'\n');
  const library=await loadAssetLibrary(root);
  assert.equal(library.assets.length,4);
  assert.deepEqual(new Set(library.assets.map(asset=>asset.license)),new Set(['CC0-1.0','SIL-OFL-1.1']));
  assert.equal(library.assets.find(asset=>asset.format==='ttf').kind,'font');
  assert.equal(library.assets.find(asset=>asset.title==='preview').kind,'reference');
  const safe=await resolveAssetFile(library,library.assets.find(asset=>asset.title==='clear'));
  assert.equal(safe.size,5);
  const notice=await resolveLicenseEvidence(library,library.assets.find(asset=>asset.title==='clear'));
  assert.equal(notice.size,'CC0 license notice'.length);
  await assert.rejects(()=>resolveAssetFile(library,library.assets.find(asset=>asset.title==='linked')));
});
