// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

it('starts with transcription, local ranking and centered Impact captions', async () => {
  const job = {
    id: 'job', stage: 'Ready', state: 'ready', exports: [], profile: { name: 'Potaje' },
    asset: { id: 'asset', name: 'fixture.mp4', media: { width: 360, height: 640, duration: 30, audio: [{ index: 1 }] } },
    candidates: [{ id: 0, title: 'Test', description: 'Excerpt', score: 80, start: 0, end: 15 }],
  };
  const data: Record<string, unknown> = {
    '/api/session': { profile: 'one', whisper_models: ['base', 'small'] },
    '/api/profiles': [{ id: 'one', profile: job.profile }],
    '/api/jobs': [job],
  };
  vi.stubGlobal('fetch', async (url: string) => ({ ok: true, json: async () => data[url] }));
  document.body.innerHTML = '<div id="root"></div>';
  await import('./main');
  fireEvent.click(await screen.findByText('fixture.mp4'));
  const qwen = screen.getByLabelText<HTMLInputElement>('Use local Qwen ranking');
  const audio = screen.getByLabelText<HTMLInputElement>(/Audio only/);
  expect(qwen.checked).toBe(true);
  expect(audio.checked).toBe(false);
  expect(screen.getByLabelText<HTMLSelectElement>(/Transcription accuracy/).value).toBe('small');
  expect(screen.getByLabelText<HTMLSelectElement>(/Subtitles/).value).toBe('social');
  fireEvent.click(audio);
  expect(qwen.disabled).toBe(true);
  expect(qwen.checked).toBe(false);
  fireEvent.click(audio);
  expect(qwen.checked).toBe(true);
  vi.unstubAllGlobals();
});
