// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

it('starts with fast transcription, optional local ranking and centered Impact captions', async () => {
  const job = {
    id: 'job', stage: 'Ready', state: 'ready', exports: [], profile: { name: 'Potaje' },
    asset: { id: 'asset', name: 'fixture.mp4', media: { width: 360, height: 640, duration: 30, audio: [{ index: 1 }] } },
    activity: [3, 70, 6],
    candidates: [{ id: 0, title: 'Test', description: 'Excerpt', score: 80, start: 12, end: 27 }],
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
  expect(screen.getByLabelText('Seek across screen activity')).toBeTruthy();
  fireEvent.click(screen.getByText('9:16 framing'));
  expect(screen.getByText('9:16 framing').getAttribute('aria-pressed')).toBe('true');
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  const video = screen.getByLabelText<HTMLVideoElement>('Recording preview');
  video.play = vi.fn().mockResolvedValue(undefined);
  fireEvent.click(screen.getByText('Preview'));
  expect(screen.getByText(/Cargando clip en 00:12/)).toBeTruthy();
  expect(video.play).not.toHaveBeenCalled();
  fireEvent.loadedMetadata(video);
  expect(video.currentTime).toBe(12);
  expect(video.play).toHaveBeenCalledOnce();
  fireEvent.playing(video);
  expect(screen.queryByText(/Cargando clip/)).toBeNull();
  fireEvent.click(screen.getByText('Ajustar'));
  expect(document.querySelectorAll('video')).toHaveLength(1);
  expect(document.querySelector('video')).toBe(video);
  fireEvent.click(screen.getByText('Cancelar'));
  expect(document.querySelector('video')).toBe(video);
  fireEvent.click(screen.getByText('Clear selection'));
  expect(screen.getByText('0 of 1 selected')).toBeTruthy();
  fireEvent.click(screen.getByText('Select all'));
  fireEvent.click(screen.getByText('New recording or reanalyze'));
  fireEvent.click(screen.getByText(/Whisper Base · Options/));
  const scan = screen.getByLabelText<HTMLInputElement>('Scan gameplay visuals');
  expect(scan.checked).toBe(true);
  const game = screen.getByLabelText<HTMLInputElement>('Game (optional)');
  fireEvent.change(game, { target: { value: 'My custom game' } });
  expect(game.value).toBe('My custom game');
  const qwen = screen.getByLabelText<HTMLInputElement>('Use local Qwen ranking');
  const audio = screen.getByLabelText<HTMLInputElement>(/Skip transcription and captions/);
  expect(qwen.checked).toBe(false);
  fireEvent.click(qwen);
  expect(audio.checked).toBe(false);
  expect(screen.getByLabelText<HTMLSelectElement>(/Transcription accuracy/).value).toBe('base');
  expect(screen.getByLabelText<HTMLSelectElement>(/Subtitles/).value).toBe('social');
  fireEvent.click(audio);
  expect(qwen.disabled).toBe(true);
  expect(qwen.checked).toBe(false);
  fireEvent.click(audio);
  expect(qwen.checked).toBe(true);
  const submit = vi.fn(async () => ({ ok: true, json: async () => job }));
  vi.stubGlobal('fetch', submit);
  fireEvent.click(screen.getByText('Analyze again'));
  expect(submit).toHaveBeenCalledWith('/api/jobs/asset', expect.objectContaining({
    body: expect.stringContaining('"game":"My custom game","visual":true'),
  }));
  vi.unstubAllGlobals();
});
