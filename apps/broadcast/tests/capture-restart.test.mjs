import test from 'node:test';
import assert from 'node:assert/strict';
import { bounded, reopenCapture, resolveInput, stopTracks } from '../web/capture-restart.mjs';

const card = { kind: 'videoinput', deviceId: 'usb', label: 'PS5' };
const sound = { kind: 'audioinput', deviceId: 'line', label: 'USB Audio' };
const devices = { videoinput: { id: 'usb', label: 'PS5' }, audioinput: { id: 'line', label: 'USB Audio' } };
function stream() {
  const track = { readyState: 'live', stop() { this.readyState = 'ended'; } };
  return { getVideoTracks: () => [track], getAudioTracks: () => [track], getTracks: () => [track] };
}
const defaults = {
  devices, video: true, current: () => true, wait: async () => {},
  enumerate: async () => [card, sound], open: async () => stream(), attach: async () => {}
};

test('a changed USB id requires a unique matching label, never another webcam', () => {
  const moved = { ...card, deviceId: 'other' };
  assert.equal(resolveInput(devices.videoinput, 'videoinput', [moved, card]), 'usb');
  assert.equal(resolveInput(devices.videoinput, 'videoinput', [moved]), 'other');
  assert.equal(resolveInput(devices.videoinput, 'videoinput', [{ ...moved, label: 'Webcam' }]), null);
  assert.throws(() => resolveInput(devices.videoinput, 'videoinput', [moved, moved]), /varios/);
});

test('USB can reappear after a delay and the driver may still be busy', async () => {
  let polls = 0, opens = 0, attached = 0;
  await reopenCapture({ ...defaults,
    enumerate: async () => ++polls < 3 ? [] : [card, sound],
    open: async (camera, audio) => {
      assert.equal(camera, 'usb');
      assert.equal(audio, 'line');
      if (++opens === 1) throw new DOMException('Busy', 'NotReadableError');
      return stream();
    },
    attach: async () => attached++
  });
  assert.deepEqual([polls, opens, attached], [4, 2, 1]);
});

test('partial video recovery explicitly reports a missing audio endpoint', async () => {
  const result = await reopenCapture({ ...defaults, enumerate: async () => [card],
    open: async (camera, audio) => {
      assert.equal(camera, 'usb');
      assert.equal(audio, null);
      return stream();
    }
  });
  assert.equal(result.missingAudio, true);
});

test('missing card and denied permissions do not select another source', async () => {
  let opens = 0;
  const open = async () => { opens++; throw new DOMException('Denied', 'NotAllowedError'); };
  await assert.rejects(reopenCapture({ ...defaults, enumerate: async () => [sound], open }), /No se encuentra/);
  assert.equal(opens, 0);
  await assert.rejects(reopenCapture({ ...defaults, open }), /Denied/);
  assert.equal(opens, 1);
});

test('a removed source or expired request cannot keep a late stream open', async () => {
  let present = true;
  const abandoned = stream();
  await reopenCapture({ ...defaults, current: () => present,
    open: async () => { present = false; return abandoned; },
    attach: () => assert.fail('removed source was reattached')
  });
  assert.equal(abandoned.getTracks()[0].readyState, 'ended');
  const late = stream();
  let complete;
  await assert.rejects(bounded(new Promise(resolve => { complete = resolve; }), 5, stopTracks), /tiempo/);
  complete(late);
  await Promise.resolve();
  assert.equal(late.getTracks()[0].readyState, 'ended');
});

test('standalone audio and silent video request only their configured input', async () => {
  const calls = [];
  const open = async (camera, audio) => { calls.push([camera, audio]); return stream(); };
  await reopenCapture({ ...defaults, video: false, open });
  await reopenCapture({ ...defaults, devices: { ...devices, audioinput: { id: 'none' } }, open });
  assert.deepEqual(calls, [[false, 'line'], ['usb', false]]);
});
