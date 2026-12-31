import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.Path2D = class {};
const { alertFormats } = await import('../web/follower-alerts.mjs');
delete globalThis.Path2D;

test('followers sound once per visible output including held program', () => {
  const layouts = new Map([['horizontal', {}], ['vertical', {}]]);
  const source = { kind: 'followers', boxes: { horizontal: { visible: true }, vertical: { visible: true } } };
  const formats = (...enabled) => alertFormats('followers', layouts, [source, source],
    format => enabled.includes(format), () => true);
  assert.deepEqual(formats('horizontal'), ['horizontal']);
  assert.deepEqual(formats('vertical'), ['vertical']);
  assert.deepEqual(formats(...layouts.keys()), [...layouts.keys()]);
  source.boxes.vertical.visible = false;
  const box = { visible: true };
  layouts.get('vertical').program = { layers: [{ source, box }] };
  assert.deepEqual(formats(), ['vertical']);
  box.included = false;
  assert.deepEqual(formats(), []);
  layouts.get('vertical').program.layers = [{ source: { kind: 'giftAlerts' }, box: { visible: true } }];
  assert.deepEqual(formats(), []);
});
