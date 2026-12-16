// @vitest-environment jsdom
import { fireEvent, render, screen, cleanup, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { deliver, fileStem, SaveAgain } from './Destinations';
import { captionsFor, initialSeries, restoreDraft } from './Series';
import type { Clip, Report } from './api';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const clips = [{ id: 24, title: 'Sobrevivo? 😮' }, { id: 2, title: 'Otro clip' }] as Clip[];
const report = {clips: clips.map((selection, index) => ({selection, subtitle: index === 0, path: 'ignore'})),
  settings: {subtitles: 'social'}} as Report;

function directory(name: string, existing: string[] = []) {
  const files = new Map(existing.map(file => [file, 'original']));
  const folder = { name, async getFileHandle(filename: string, options?: {create: boolean}) {
    if (!options?.create && !files.has(filename)) throw new DOMException('missing','NotFoundError');
    return {
      getFile: async () => ({size: files.get(filename)?.length ?? 0}),
      createWritable: async () => (url: string) => files.set(filename, url),
    };
  }} as unknown as FileSystemDirectoryHandle;
  return {folder, files};
}

it('routes by ID, numbers conflicts and pairs subtitles with their MP4', async () => {
  const group = directory('Grupo', ['Prueba.srt']), other = directory('Otro');
  vi.stubGlobal('fetch', async (url: string) => ({status:200,body:{pipeTo:(out:(url:string)=>void)=>out(url)}}));
  await deliver('/api/local',report,{group:group.folder, clips:{
    24:{name:'Prueba.mp4'}, 2:{folder:other.folder,name:'Partida'},
  }},vi.fn());
  expect(group.files.get('Prueba.srt')).toBe('original');
  expect(group.files.get('Prueba (2).mp4')).toBe('/api/local/1/clip.mp4');
  expect(group.files.get('Prueba (2).srt')).toBe('/api/local/1/clip.srt');
  expect(other.files.get('Partida.mp4')).toBe('/api/local/2/clip.mp4');
  expect(other.files.size).toBe(1);
  for (const bad of ['../hola','D:\\pelis','NUL','test*']) expect(() => fileStem(bad,0)).toThrow();
});

it('reports failed copies without touching unrelated files',async () => {
  const group = directory('Grupo');
  vi.stubGlobal('fetch',async () => ({status:404}));
  await expect(deliver('/api/local',report,{clips:{2:{folder:group.folder}}},vi.fn())).rejects.toThrow('clips 2');
  expect(group.files.size).toBe(0);
});

it('uses visible export order and keeps edits with their clip', () => {
  const series = {...initialSeries(), enabled:true, first:'9', edits:{2:{bottom:''}}};
  expect(captionsFor(clips, {}, initialSeries())).toEqual([]);
  expect(captionsFor(clips,{},series)).toEqual([
    {id:24, top:'Momento random #9',bottom:'Sobrevivo? 😮'},
    {id:2, top:'Momento random #10',bottom:''},
  ]);
  expect(captionsFor([clips[1]],{},series)[0]).toEqual({id:2,top:'Momento random #9',bottom:''});
});

it('saves one previously rendered clip from the report without rendering again', async () => {
  const target = directory('Pedidos');
  vi.stubGlobal('showDirectoryPicker', vi.fn(async () => target.folder));
  const load = vi.fn(async (url: string) => ({status:200,body:{pipeTo:(out:(url:string)=>void)=>out(url)}}));
  vi.stubGlobal('fetch',load);
  render(<SaveAgain report={report} base="/api/local" />);
  fireEvent.click(screen.getAllByText('Otra carpeta')[1]);
  fireEvent.change(await screen.findByLabelText('Nombre en Pedidos'), {target:{value:'Personal'}});
  fireEvent.click(screen.getByText('Guardar 1 clip'));
  await waitFor(() => expect(target.files.get('Personal.mp4')).toBe('/api/local/2/clip.mp4'));
  expect(load).toHaveBeenCalledOnce();
});

it('restores a single custom clip independently of the group and posting title', () => {
  const {series, posting} = restoreDraft({ enabled:false,title:'Momentos',numbered:true,first:9,
    edits:[{id:24, enabled:true, top:'Mi serie', bottom:'Sobrevivo? 😮'}],
    posting:[{id:24, title:'Otro título para TikTok', description:'Prueba'}] });
  expect(captionsFor(clips,posting,series)).toEqual([{id:24, top:'Mi serie', bottom:'Sobrevivo? 😮'}]);
  expect(posting[24].title).toBe('Otro título para TikTok');
  series.enabled = true;
  series.edits[2] = {enabled:false};
  expect(captionsFor(clips,posting,series)).toHaveLength(1);
});
