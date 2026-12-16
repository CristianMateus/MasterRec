import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createTabFocus } from '../tab-focus.mjs';

test('only the paired extension can receive and acknowledge a focus request', async () => {
  const { studio, extension } = createTabFocus();
  const { code, id } = studio({ action:'pair' });
  assert.equal(studio({ action:'status', id }).ready, false);
  const { key } = extension({ action:'claim', code }, 'first');
  assert.ok(key);
  assert.notEqual(key, code);
  assert.deepEqual(extension({ action:'claim', code }, 'second'), {});
  assert.deepEqual(extension({ action:'wait', keys:[key] }, 'second'), { active:[] });
  const waiting = extension({ action:'wait', keys:[key] }, 'first', new EventEmitter());
  const result = studio({ action:'focus', id });
  const { requests } = await waiting;
  assert.equal(requests.length, 1);
  extension({ action:'ack', ...requests[0], ok:false }, 'second');
  extension({ action:'ack', ...requests[0], ok:true }, 'first');
  assert.equal((await result).ok, true);
  studio({ action:'release', id });
  assert.equal(studio({ action:'focus', id }).ready, false);
});

test('disconnect cancels pending activation and removes its capability', async () => {
  const { studio, extension } = createTabFocus();
  const { id, code } = studio({action:'pair'});
  const { key } = extension({action:'claim',code},'local');
  const result = studio({ action:'focus', id });
  studio({action:'release', id});
  assert.equal((await result).ok, false);
  assert.deepEqual(extension({action:'wait',keys:[key]},'local'),{active:[]});
});
