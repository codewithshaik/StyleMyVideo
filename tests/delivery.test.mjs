import test from 'node:test';
import assert from 'node:assert/strict';
import {shouldUseSavePicker} from '../public/delivery.js';

test('automatic save streams through a picker when the browser supports it',()=>{
  assert.equal(shouldUseSavePicker({saveMode:'auto'},true),true);
});

test('browser download mode bypasses the native picker',()=>{
  assert.equal(shouldUseSavePicker({saveMode:'download'},true),false);
});

test('automatic mode falls back to a browser download without a picker',()=>{
  assert.equal(shouldUseSavePicker({saveMode:'auto'},false),false);
});
