import test from 'node:test';
import assert from 'node:assert/strict';
import {searchRecords,referenceRecipe,createPrivateLibraryServer} from '../mcp/private-video-library.js';
const sample={id:'abc',category:'02_objects',reference_name:'cup prop',source_id:'src',scene:2,when_to_use:'desk insert',how_to_use:['Choose original prop'],when_to_avoid:'occlusion',production_eligible:true,edge_quality_v4:{status:'awaiting-visual-review'}};
test('catalog search filters and always fails closed',()=>{
 assert.equal(searchRecords([sample],{query:'cup desk',category:'02_objects'}).length,1);
 assert.deepEqual(searchRecords([sample],{category:'03_motion_graphics'}),[]);
 assert.equal(searchRecords([sample],{} )[0].production_eligible,false);
});
test('recipe does not mutate timeline or promote private sources',()=>{
 assert.equal(referenceRecipe(sample).timeline_mutated,false);
 assert.equal(referenceRecipe(sample).production_eligible,false);
 assert.throws(()=>referenceRecipe(undefined));
});
test('private local MCP server registers without the public handler',()=>{assert.ok(createPrivateLibraryServer())});
