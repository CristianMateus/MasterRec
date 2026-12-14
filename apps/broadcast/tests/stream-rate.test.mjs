import test from 'node:test';
import assert from 'node:assert/strict';
import { plannedUpload } from '../web/stream-rate.mjs';

const library = [{ id: 1, platform: 'kick' }, { id: 2, platform: 'youtube' }];
const settings = { enabled: true, mode: 'both', quality: '1080', destinations: [1, 2] };

test('a shared encode still uploads video and audio per destination', () => {
  assert.equal(plannedUpload([{ settings }], library), 10256);
  assert.equal(plannedUpload([{ settings: { ...settings, destinations: [2] } }], library), 5628);
  assert.equal(plannedUpload([{ settings: { ...settings, streamQuality: '720' } }], library), 7256);
});

test('held outputs use their running rate and independent scenes keep their own settings', () => {
  const active = { session: { uploadKbps: 5128 }, settings: { enabled: false } };
  const light = { settings: { ...settings, streamQuality: '720', streamBitrate: '3000', destinations: [2] } };
  assert.equal(plannedUpload([active, light], library), 8256);
  assert.equal(plannedUpload([active, { settings: { ...settings, mode: 'record' } }], library), 5128);
});
