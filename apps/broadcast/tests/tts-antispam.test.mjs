import assert from 'node:assert/strict';
import test from 'node:test';
import { createAutomaticChatSpeech, readChatVoiceLimits } from '../web/automatic-chat-speech.mjs';

test('TikTok y Kick pueden saludar a la vez; las copias largas se acotan entre plataformas', () => {
  const gate = createAutomaticChatSpeech();
  const limits = readChatVoiceLimits();
  const send = (type, name, message, at) => {
    const candidate = gate.candidate({ type, name, message }, 'all', limits, at);
    if (candidate) gate.remember(candidate);
    return candidate?.text;
  };
  assert.ok(send('tiktok', 'Ana', 'Gracias', 0));
  assert.ok(send('kick', 'Ana', 'Gracias', 0));
  assert.ok(send('kick', 'Leo', 'Gracias', 0));
  assert.ok(send('tiktok', 'Ana', 'El jefe espera en el puente', 5000));
  assert.ok(send('kick', 'Leo', '¡El jefeee espera en el puente!', 5000));
  assert.equal(send('kick', 'Luz', 'El jefe espera en el puente 👋', 5000), undefined);
  assert.ok(send('tiktok', 'Luz', 'El jefe espera bajo el puente', 5000));
  assert.ok(send('tiktok', 'Ana', 'El jefe espera en el puente', 35000));
});

test('el cupo de voz usa una ventana móvil compartida', () => {
  const gate = createAutomaticChatSpeech();
  const limits = readChatVoiceLimits({ perMinute: 2 });
  gate.started(1000);
  gate.started(17000);
  assert.equal(gate.mayStart(60000, limits), false);
  assert.equal(gate.mayStart(60999, limits), false);
  assert.equal(gate.mayStart(61000, limits), true);
  gate.started(61000);
  assert.equal(gate.mayStart(76999, limits), false);
  assert.equal(gate.mayStart(77000, limits), true);
});
