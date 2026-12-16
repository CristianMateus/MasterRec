// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { Clip, Job } from './api';
import { TrimEditor } from './TrimEditor';

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function setup() {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  const clip = { id: 17, start: 30, end: 60, title: 'Test' } as Clip;
  const job = { id: 'job', asset: { id: 'asset', media: { duration: 120 } } } as Job;
  const saved = vi.fn(), close = vi.fn();
  render(<TrimEditor player={{current:null}} job={job} clip={clip} saved={saved} close={close} />);
  return { saved, close, job };
}

it('extends both ends by dragging and saves the same clip', async () => {
  const { saved, job } = setup();
  const request = vi.fn(async () => ({ ok: true, json: async () => job }));
  vi.stubGlobal('fetch', request);
  const svg = screen.getByLabelText('Línea de tiempo del clip');
  vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 600 } as DOMRect);
  svg.setPointerCapture = vi.fn();
  function drag(side: string, from: number, to: number) {
    const handle = svg.querySelector('[data-handle="' + side + '"]')!;
    fireEvent.pointerDown(handle, { isPrimary: true, button: 0, clientX: from });
    fireEvent.pointerMove(svg, { isPrimary: true, clientX: to });
    fireEvent.pointerUp(svg);
  }
  drag('start', 153, 108);
  drag('end', 447, 474);
  expect(screen.getByDisplayValue('00:25.000')).toBeTruthy();
  expect(screen.getByDisplayValue('01:03.000')).toBeTruthy();
  fireEvent.click(screen.getByText('Guardar ajuste'));
  expect(request).toHaveBeenCalledWith('/api/jobs/job/trim', expect.objectContaining({
    body: JSON.stringify({ id: 17, start: 25, end: 63 }),
  }));
  await waitFor(() => expect(saved).toHaveBeenCalledWith(job));
});

it('rejects reversed times and supports precise nudging, reset and cancel', () => {
  const { saved, close } = setup();
  const start = screen.getByLabelText('Inicio');
  fireEvent.change(start, { target: { value: '65' } });
  fireEvent.blur(start);
  expect(screen.getByRole('alert')).toBeTruthy();
  fireEvent.click(screen.getByLabelText('Inicio más 0,1 segundos'));
  expect(screen.getByDisplayValue('00:30.100')).toBeTruthy();
  fireEvent.click(screen.getByText('Restaurar original'));
  expect(screen.getByDisplayValue('00:30.000')).toBeTruthy();
  fireEvent.click(screen.getByText('Cancelar'));
  expect(close).toHaveBeenCalledOnce();
  expect(saved).not.toHaveBeenCalled();
});

it('keeps the original range available after reopening an adjusted clip', () => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  const job = { id: 'job', asset: { id: 'asset', media: { duration: 7200 } } } as Job;
  const clip = { id: 4, start: 3701, end: 3740, original: { start: 3705, end: 3735 } } as Clip;
  render(<TrimEditor player={{current:null}} job={job} clip={clip} saved={vi.fn()} close={vi.fn()} />);
  fireEvent.click(screen.getByText('Restaurar original'));
  expect(screen.getByDisplayValue('01:01:45.000')).toBeTruthy();
  expect(screen.getByDisplayValue('01:02:15.000')).toBeTruthy();
  expect(screen.getByText('Guardar ajuste').hasAttribute('disabled')).toBe(false);
});

it('seeks across both edges without editing the selection', () => {
  setup();
  const svg = screen.getByLabelText('Línea de tiempo del clip');
  vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 600 } as DOMRect);
  svg.setPointerCapture = vi.fn();
  fireEvent.pointerDown(svg, { isPrimary: true, button: 0, clientX: 300 });
  expect(screen.getByText('Cabezal · 00:45.000')).toBeTruthy();
  fireEvent.pointerMove(svg, { clientX: 525 });
  expect(screen.getByText('Cabezal · 01:10.000')).toBeTruthy();
  fireEvent.pointerUp(svg);
  fireEvent.keyDown(svg, { key: 'ArrowLeft' });
  expect(screen.getByText('Cabezal · 01:09.900')).toBeTruthy();
  fireEvent.pointerDown(svg.querySelector('[data-handle="end"]')!, { isPrimary: true, button: 0, clientX: 447 });
  fireEvent.pointerUp(svg);
  expect(screen.getByText('Guardar ajuste').hasAttribute('disabled')).toBe(true);
});

it('widens either side independently and recenters without changing the clip', () => {
  setup();
  fireEvent.change(screen.getByLabelText('Contexto anterior'), { target: { value: '1000' } });
  expect(screen.getByText('00:00.000')).toBeTruthy();
  expect(screen.getByText('01:15.000')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Contexto posterior'), { target: { value: '1000' } });
  expect(screen.getByText('02:00.000')).toBeTruthy();
  fireEvent.click(screen.getByText('Centrar clip'));
  expect(screen.getByText('00:15.000')).toBeTruthy();
  expect(screen.getByText('01:15.000')).toBeTruthy();
  expect(screen.getByText('Guardar ajuste').hasAttribute('disabled')).toBe(true);
});
