import { createTicker } from './ticker.mjs';
import { trimMedia } from './audio-trim.mjs';
import { emptyCrop } from './transforms.mjs';

export const kinds = {
  multimedia:'Imagen o video', presentation:'Presentación', capture:'Ventana o pestaña',
  text:'Texto', countdown:'Cuenta atrás', ticker:'Cinta de noticias', music:'Música', chat:'Chat',
  coinJar:'Coin Jar',
  poll:'Encuesta', wheel:'Ruleta', goals:'Metas', followers:'Seguidores', giftAlerts:'Alertas de regalos',
  social:'Redes sociales', nowPlaying:'Ahora suena', songRequests:'Peticiones'
};
export const formats = ['horizontal','vertical'];
export const isMedia = kind => ['multimedia','capture','music'].includes(kind);
export const uid = () => crypto.randomUUID();
export function countdown(layer,seconds,elapsed) {
  const left=Math.max(0,Math.ceil(seconds-elapsed/1000));
  return [layer.text,Math.floor(left/60)+':'+String(left%60).padStart(2,'0')].filter(Boolean).join(' ');
}

export function newContent(type, files = []) {
  const kind = type === 'presentation' ? 'multimedia' : type;
  const boxes = {};
  for (const format of formats) {
    const wide = format === 'horizontal';
    const [x,y,w,h] = kind === 'ticker' ? wide ? [0,90,100,8] : [0,80,100,4]
      : ['text','countdown'].includes(kind) ? [7,10,86,13] : kind === 'chat' ? [58,24,38,45]
      : wide ? [36,15,60,60] : [5,18,90,51];
    boxes[format] = { x,y,w,h,fit:'contain',visible:true,included:true,crop:emptyCrop() };
  }
  return { id:uid(),kind,name:kinds[type],scope:'segment',boxes,text:'',files,
    presenter:type==='presentation' || files.length>1, transition:'fade', seconds:5,
    mode:'manual',end:'hold',level:kind==='music'?25:100 };
}

// Episode-wide entries persist from their first appearance. Later overrides are local.
export function contentAt(book, index) {
  const effective = new Map();
  for (let i=0;i<=index;i++) {
    const step = book.steps[i];
    for (const layer of step.content ?? []) {
      if (i === index || layer.scope === 'episode') effective.set(layer.id,layer);
    }
    if (i === index) for (const key of step.omit ?? []) effective.delete(key);
  }
  return [...effective.values()];
}
export function validateBook(book,sceneFor,layers,library,connected) {
  const issues = [];
  book.steps.forEach((part,i) => {
    const scene = sceneFor(book,part);
    const warn = msg => issues.push((i+1)+'. '+part.name+' · '+msg);
    if (!scene) return warn('Falta la escena');
    const check = key => !!key && (key.startsWith('capture:') ? connected(key) : library.has(key));
    const base = layers(scene);
    for (const [id,cue] of Object.entries(part.multimedia ?? {})) {
      const source = base.find(s=>s.id===id);
      if (!source) warn('Falta la multimedia compartida');
      else if ([cue.key,...(cue.steps??[])].some(key=>!['hide','pause','resume'].includes(key) && (!source.playlist?.includes(key)||!check(key)))) warn('Revisar '+source.name);
    }
    for (const id of Object.keys(part.overlays??{})) if (!base.some(s=>s.id===id)) warn('Falta una capa de la escena');
    if (part.music && part.music!=='pause' && !library.has(part.music)) warn('Falta la música');
    for (const layer of contentAt(book,i)) {
      if (isMedia(layer.kind) && (!layer.files.length || layer.files.some(f=>!check(f.key)))) warn('Revisar archivos o conexión de '+layer.name);
      if (['ticker','text'].includes(layer.kind) && !layer.text.trim()) warn(layer.name+' sin texto');
    }
  });
  return issues;
}

export function createProgramContent({media,layouts,currentScene,volume,drawLayer,clock,musicChanged=()=>{}}) {
  const ticker = createTicker();
  let current = [], owner, warm, generation = 0;
  const retained = new Set();
  function release(layer) {
    media.clear(layer);
    if (layer.previousMedia) { clearTimeout(layer.fadeTimer); if (layer.oldUrl) URL.revokeObjectURL(layer.oldUrl); }
  }
  function sweep() {
    for (const layer of retained) {
      if ([...layouts.values()].some(l=>l.program?.content?.includes(layer))) continue;
      retained.delete(layer);
      release(layer);
    }
  }
  function replace(next,scene) {
    for (const layer of current) if (!next.includes(layer)) retained.add(layer);
    current = next;
    owner = scene;
    sweep();
    volume();
    musicChanged();
  }
  function cancelWarm() {
    generation++;
    warm?.resource?.dispose();
    warm = null;
  }
  function prefetch(part) {
    cancelWarm();
    const key = part?.content?.find(c=>c.kind==='multimedia')?.files[0]?.key;
    if (!key || key.startsWith('capture:')) return;
    const token = generation;
    media.load(key).then(resource=>{
      if (token===generation) warm = {key,resource};
      else resource.dispose();
    }).catch(()=>{ /* The actual take reports a missing resource. */ });
  }
  async function decode(key) {
    if (warm?.key !== key) return media.load(key);
    const resource = warm.resource;
    warm = null;
    return resource;
  }
  function install(layer,resource,index) {
    const file = layer.files[index];
    layer.level = file.level ?? layer.defaultLevel;
    layer.index = index;
    layer.hidden = false;
    if (layer.kind==='music') trimMedia(resource.media,file.trim,true);
    media.apply(layer,{key:file.key,fade:layer.transition==='fade',autoplay:true},resource);
    layer.changed = clock();
    if (layer.media instanceof HTMLVideoElement && layer.kind!=='music') layer.media.loop = false;
    if (layer.kind==='music') {
      layer.media.addEventListener('playing',musicChanged);
      layer.media.addEventListener('pause',musicChanged);
    }
  }
  async function prepare(book,index,scene,restart) {
    const next = [], pending = [];
    const dispose = () => pending.forEach(p=>p.resource?.dispose());
    try {
      for (const entry of contentAt(book,index)) {
        const prior = !restart && entry.kind!=='countdown' && current.find(c=>c.definition===entry && c.scope==='episode');
        // A held output must keep its own cursor, visibility and decoder.
        const split = prior && [...layouts.values()].some(l=>l.program?.content?.includes(prior) ||
          (scene!==owner && owner?.outputs[l.format].enabled && !scene.outputs[l.format].enabled));
        if (prior && !split) { next.push(prior); continue; }
        const layer = {...structuredClone(entry),definition:entry,defaultLevel:entry.level, audible:true, monitor:true,index:0};
        if (isMedia(layer.kind)) {
          if (!layer.files.length) continue;
          layer.index = prior?.index ?? 0;
          try { pending.push({layer,resource:await decode(layer.files[layer.index].key)}); }
          catch { throw Error('No se pudo abrir «'+layer.name+'». Revisa el archivo o la captura.'); }
        }
        next.push(layer);
      }
      return {dispose,commit() {
        for (const p of pending) { install(p.layer,p.resource,p.layer.index); p.resource = null; }
        for (const layer of next) {
          if (layer.kind==='ticker') ticker.sync(layer,[layer],clock());
          if (layer.kind==='countdown') layer.duration=book.steps[index].time;
        }
        replace(next,scene);
        prefetch(book.steps[index+1]);
      }};
    } catch (error) { dispose(); throw error; }
  }
  const active = () => owner===currentScene()?current:[];
  const forLayout = layout => layout.program ? layout.program.content ?? [] : active();
  function draw(ctx,format,items,chat) {
    for (const layer of items) {
      const box = layer.boxes[format];
      if (!box.included || !box.visible || layer.hidden || layer.kind==='music') continue;
      if (layer.kind==='ticker') {
        const {width:w,height:h}=ctx.canvas;
        ticker.draw(ctx,layer,layer.id,format,box,clock(),box.x*w/100,box.y*h/100,box.w*w/100,box.h*h/100);
        continue;
      }
      const progress = Math.min(1,Math.max(0,(clock()-layer.changed)/400));
      ctx.save();
      try {
        if (layer.transition==='slide' && progress<1) ctx.translate((1-progress)*ctx.canvas.width,0);
        const text=layer.kind==='countdown'?countdown(layer,layer.duration,layer.elapsed??0):
          ['text','social'].includes(layer.kind)?layer.text:undefined;
        drawLayer(ctx,ctx.canvas,layer,box,text,chat);
      } finally { ctx.restore(); }
    }
  }
  async function change(layer,index) {
    const resource = await decode(layer.files[index].key);
    if (!active().includes(layer)) { resource.dispose(); throw Error('La presentación cambió de escena.'); }
    install(layer,resource,index);
    volume();
  }
  return {prepare,draw,change,active,forLayout,volume,sweep,
    inputs:()=>[...current,...retained],
    clear(){ cancelWarm(); replace([],null); },
    toggle(layer){ layer.hidden=!layer.hidden; volume(); musicChanged(); }
  };
}
