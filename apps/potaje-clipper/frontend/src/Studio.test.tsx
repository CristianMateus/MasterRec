// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { Preset } from './api';
import { Studio } from './Studio';

afterEach(cleanup);

const presets: Preset[] = [
  { id: 'one', built_in: true, profile: { name: 'Potaje Carcelario', description: 'Dry humor',
    language: 'es', dialect: 'Colombian Spanish', audience: '', categories: [], humor: '',
    instructions: '', exclusions: [], hotwords: '', weights: { sarcasm: 85 }, duration: 30,
    captions: { color: 'yellow', size: 58 }, branding: '' } },
  { id: 'two', built_in: false, profile: { name: 'Generic Creator', description: '',
    language: 'auto', dialect: '', audience: '', categories: [], humor: '',
    instructions: '', exclusions: [], hotwords: '', weights: { sarcasm: 50 }, duration: 30,
    captions: { color: 'white', size: 58 }, branding: '' } },
];

it('allows selection and local draft edits with labeled inputs', () => {
  const choose = vi.fn();
  render(<Studio presets={presets} active="one" choose={choose} reload={vi.fn()} fail={vi.fn()} />);
  expect(screen.getByRole('heading', { name: 'Personality Studio' })).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Personality'), { target: { value: 'two' } });
  expect(choose).toHaveBeenCalledWith('two');
  fireEvent.change(screen.getByRole('slider', { name: /sarcasm/i }), { target: { value: '92' } });
  expect(screen.getByText('92')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Reset preset' })).toBeTruthy();
  const glossary = screen.getByRole<HTMLInputElement>('textbox', { name: /words whisper/i });
  fireEvent.change(glossary, { target: { value: 'sumercé, Bogotá' } });
  expect(glossary.value).toBe('sumercé, Bogotá');
});

