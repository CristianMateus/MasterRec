import test from 'node:test';
import assert from 'node:assert/strict';
import { deliveryInput } from '../delivery-input.mjs';

function receiver() {
  const writes = [], events = [];
  let next;
  const input = deliveryInput({
    write(piece, done) {
      assert.ok(!next);
      assert.ok(piece.length <= 65536);
      writes.push(piece);
      next = done;
    },
    end() { events.push('end'); }
  }, event => events.push(event), () => events.push('abort'));
  function drain(error) {
    while (next) {
      const done = next;
      next = undefined;
      done(error);
    }
  }
  return { input, drain, writes, events };
}

test('a burst above 8 MiB drains in order before closing the stream', () => {
  const { input, events, drain, writes } = receiver();
  const chunks = Array.from({ length: 5 }, (_, index) => Buffer.alloc(2 * 1024 * 1024 + index, index));
  chunks.forEach(input.push);
  input.end();
  assert.deepEqual(events, ['delivery_buffering']);
  assert.equal(writes.length, 1);
  drain();
  assert.deepEqual(events, ['delivery_buffering', 'delivery_drained', 'end']);
  assert.ok(Buffer.concat(chunks).equals(Buffer.concat(writes)));
});

test('a permanently blocked reader has a memory bound and ignores late callbacks', () => {
  const { input, events, drain } = receiver();
  const chunk = Buffer.alloc(2 * 1024 * 1024);
  for (let i = 0; i < 20; i++) input.push(chunk);
  drain();
  input.end();
  assert.deepEqual(events, ['delivery_buffering', 'delivery_blocked', 'abort']);
});

test('a closed reader never receives later chunks', () => {
  const { input, events, drain, writes } = receiver();
  input.push(Buffer.alloc(100000));
  input.close();
  drain(new Error('closed'));
  input.push(Buffer.alloc(1));
  assert.equal(writes.length, 1);
  assert.deepEqual(events, []);
});
