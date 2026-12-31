import { confirmAction, requestName } from './dialogs.mjs';
import { trimButton, trimMedia } from './audio-trim.mjs';
import { kinds, newContent, contentAt, uid, validateBook, isMedia, countdown } from './episode-content.mjs';
import { prepareImport, videoExtensions } from './local-video.mjs';
import { drawSegmentTitle, titleFor } from './episodes.mjs';
import { drawIntro, introSettings } from './potaje-news.mjs';
import { createTicker } from './ticker.mjs';
import { composite } from './motion.mjs';

const $ = id => document.getElementById(id);
const el = id => $('ec-'+id);
const node = (tag,text='') => {
  const n = document.createElement(tag);
  n.textContent=text;
  return n;
};
const button = (text,action,title=text) => {
  const b=node('button',text);
  b.type='button';
  b.title=title;
  b.setAttribute('aria-label',title);
  b.onclick=action;
  return b;
};
const clamp = (n,lo,hi)=>Math.max(lo,Math.min(n,hi));
const presets = {
  'Noticia':{banner:'news',news:true},
  'Opinión':{banner:'segment'},
  'Reacción':{banner:'segment',types:['multimedia']},
  'Análisis':{banner:'segment',types:['presentation']},
  'Interacción':{types:['chat','poll']},
  'Descanso':{types:['music','countdown']},
  'Personalizado':{}
};
const ref = asset => ({key:asset.id,name:asset.name});
const cloneLayer = layer => ({...structuredClone(layer),id:uid()});
const stageKeys = ['name','headline','detail','time','warning','priority','script','untimed','character','news','entry','caption','voice','banner','scene','content','omit','music','musicTrim','overlays','multimedia'];
const snapshot = item => structuredClone(Object.fromEntries(stageKeys.map(k=>[k,item[k]])));

export function createEpisodeEditor({media,library,addMedia,request,drawLayer,liveSources,layers,currentScene,save}) {
  let api, book, item, selected, format='horizontal', drag, session, practice, loading, lastPaint=0;
  const canvas=el('canvas'), history=new WeakMap(), ticker=createTicker();
  const status = message => { el('status').textContent=message; };
  const all = () => book && item ? contentAt(book,book.steps.indexOf(item)) : [];
  const own = layer => !!item.content?.includes(layer);
  function log() {
    if (!history.has(item)) history.set(item,{undo:[],redo:[]});
    return history.get(item);
  }
  function checkpoint(before=snapshot(item)) {
    const h=log();
    h.undo.push(before);
    if (h.undo.length>40) h.undo.shift();
    h.redo.length=0;
  }
  function replay(from,to) {
    const h=log();
    if (!h[from].length) return;
    h[to].push(snapshot(item));
    Object.assign(item,h[from].pop());
    api.select(book,item);
    render(); save();
  }
  function mutate(action) {
    checkpoint();
    action();
    save();
    render();
  }
  function append(layer) {
    mutate(()=>{ (item.content??=[]).push(layer); selected=layer.id; });
  }
  function picker() {
    el('library').replaceChildren(...[...library.values()].filter(a=>a.file && /^(image|video|audio)\//.test(a.type))
      .map(a=>new Option(a.name,a.id)));
    el('use').disabled=!el('library').options.length;
    el('picker').showModal();
  }
  async function importFiles(inputs) {
    const assets=[];
    for (const input of inputs) {
      const file=input.type.startsWith('audio/') ? input : await prepareImport(input,request,status);
      if (!/^(image|video|audio)\//.test(file.type)) throw Error('Formato no compatible: '+input.name);
      const asset=await addMedia(file);
      library.set(asset.id,asset);
      assets.push(asset);
    }
    return assets;
  }
  function fromFiles(assets,type) {
    const audio=assets.filter(a=>a.type.startsWith('audio/'));
    const pictures=assets.filter(a=>!audio.includes(a));
    const result=[];
    if (pictures.length) {
      const layer=newContent(type==='presentation'||pictures.length>1?'presentation':'multimedia',pictures.map(ref));
      if (!layer.presenter) layer.name=pictures[0].name;
      result.push(layer);
    }
    for (const asset of audio) result.push({...newContent('music',[ref(asset)]),name:asset.name});
    return result;
  }
  function accept(assets,type,target) {
    if (!assets.length) return;
    if (target && item.content?.includes(target)) {
      const files=assets.filter(a=>a.type.startsWith('audio/')===(target.kind==='music'));
      if (!files.length) return status('Elige un archivo del mismo tipo.');
      mutate(()=>{
        if (target.kind==='music') target.files=[ref(files[0])];
        else target.files.push(...files.map(ref));
        if (target.files.length>1) target.presenter=true;
      });
    } else {
      const added=fromFiles(assets,type);
      mutate(()=>{ (item.content??=[]).push(...added); selected=added[0].id; });
    }
  }
  async function ingest(files,type,target) {
    const destination=item;
    try {
      const assets=await importFiles([...files]);
      if (destination!==item) return status('Archivos guardados en la biblioteca. El segmento cambió.');
      accept(assets,type,target);
    } catch(error) { status(error.message); }
  }
  function browse(type,target) {
    const input=el('input');
    input.value='';
    input.accept=type==='music'?'audio/*':'image/*,video/*,'+videoExtensions;
    input.onchange=()=>ingest(input.files,type,target);
    input.click();
  }
  async function add(kind) {
    el('picker').close();
    if (['multimedia','presentation','music'].includes(kind)) return browse(kind);
    const layer=newContent(kind);
    if (kind==='capture') {
      const key='capture:'+uid(), step=item;
      try { await media.connect(key,()=>step===item); }
      catch(error) { return status(error.message); }
      if (step!==item) return;
      layer.files.push({key,name:'Captura de ventana'});
    }
    append(layer);
  }

  function properties(layer) {
    const panel=el('inspector');
    panel.replaceChildren();
    if (!layer) {
      panel.append(node('h3','Contenido del segmento'),node('p','Añade una imagen, un video, una cinta o música. Puedes pegar imágenes directamente en la vista privada.'));
      for (const [type,label] of [['multimedia','Imagen o video'],['presentation','Presentación'],['text','Texto'],['ticker','Cinta de noticias']])
        panel.append(button('+ '+label,()=>add(type)));
      return;
    }
    panel.append(node('h3',kinds[layer.kind]));
    if (!own(layer)) {
      panel.append(node('p','Se mantiene desde otro segmento.'),button('Ocultar solo aquí',()=>mutate(()=>{(item.omit??=[]).push(layer.id);})),
        button('Editar copia local',()=>mutate(()=>{
          (item.omit??=[]).push(layer.id);
          const copy=cloneLayer(layer);
          copy.scope='segment';
          (item.content??=[]).push(copy); selected=copy.id;
        })));
      return;
    }
    function field(label,obj,key,options,initial='') {
      const wrap=node('label',label);
      const input=node(Array.isArray(options)?'select':options==='textarea'?'textarea':'input');
      if (Array.isArray(options)) for (const [val,text] of options) input.add(new Option(text,val));
      else if (typeof options==='object') Object.assign(input,{type:'number',...options});
      input.value=obj[key]??initial;
      let editing=false;
      input.oninput=()=>{
        if (!editing) {checkpoint();editing=true;}
        obj[key]=input.type==='number'?clamp(+input.value,+input.min,+input.max):input.value;
        if (layer.kind==='ticker') ticker.sync(layer,[layer],performance.now());
        save();
        el('undo').disabled=false;
      };
      input.onchange=()=>{
        editing=false;
        if (input.type==='number') input.value=obj[key];
        if (input.tagName==='SELECT') render();
        else list();
      };
      wrap.append(input);panel.append(wrap);
      return wrap;
    }
    field('Nombre',layer,'name');
    field('Duración en programa',layer,'scope',[['segment','Solo este segmento'],['episode','Mantener durante el episodio']]);
    if (['text','social','ticker','countdown'].includes(layer.kind)) field('Texto en pantalla',layer,'text','textarea');
    const box=layer.boxes[format];
    if (layer.kind==='ticker') {
      field('Dirección',box,'tickerDirection',[['left','← Izquierda'],['right','→ Derecha']],'left');
      field('Velocidad',box,'tickerSpeed',[[1.5,'Lenta'],[3,'Normal'],[5,'Rápida']],3);
      field('Estilo',box,'tickerTheme',[['mint','Verde'],['red','Rojo'],['light','Claro'],['outline','Sin fondo']],'mint');
    }
    if (layer.kind==='text') field('Fondo',box,'titleStyle',[['dark','Oscuro'],['mint','Verde'],['outline','Transparente']],'dark');
    if (layer.kind==='social') field('Red',box,'socialPlatform',[...$('social-platform').options].map(o=>[o.value,o.text]),$('social-platform').value);
    if (layer.kind==='capture') panel.append(button(media.connected(layer.files[0].key)?'Conectada':'Reconectar ventana',async()=>{
      if (!media.connected(layer.files[0].key)) try { await media.connect(layer.files[0].key); render(); } catch(e){status(e.message);}
    }));
    if (layer.kind==='multimedia'||layer.kind==='music') {
      panel.append(button(layer.kind==='music'?'Elegir audio':'+ Archivos',()=>browse(layer.kind,layer)));
      const menu=node('select');
      menu.add(new Option('Desde biblioteca…',''));
      for (const a of library.values()) if (a.file && (layer.kind==='music'?a.type.startsWith('audio/'):/^(image|video)\//.test(a.type))) menu.add(new Option(a.name,a.id));
      menu.onchange=()=>{ if (menu.value) accept([library.get(menu.value)],layer.kind,layer); };
      panel.append(menu);
      if (layer.kind==='music' && layer.files.length) {
        const file=layer.files[0];
        panel.append(trimButton(library.get(file.key)?.file,file.trim,value=>mutate(()=>{file.trim=value;})));
      }
    }
    if (isMedia(layer.kind)) field('Volumen (%)',layer,'level',{min:0,max:100});
    if (layer.kind==='multimedia') {
      field('Entrada',layer,'transition',[['fade','Fundido'],['cut','Corte'],['slide','Deslizar']]);
      field('Ajuste',box,'fit',[['contain','Encajar'],['cover','Rellenar'],['stretch','Estirar']]);
      if (layer.presenter || layer.files.length>1) {
        field('Avance',layer,'mode',[['manual','Manual · flechas'],['auto','Automático']]);
        if (layer.mode==='auto') {
          field('Segundos por defecto',layer,'seconds',{min:1,max:3600});
          field('Al terminar',layer,'end',[['hold','Mantener último'],['hide','Ocultar'],['loop','Repetir'],['next','Avanzar de segmento']]);
        }
      }
      layer.files.forEach((file,i)=>{
        const row=node('div'); row.className='ec-file';
        row.draggable=true;
        row.ondragstart=e=>e.dataTransfer.setData('application/x-episode-file',String(i));
        row.ondragover=e=>e.preventDefault();
        row.ondrop=e=>{
          e.preventDefault();
          const idx=e.dataTransfer.getData('application/x-episode-file');
          if (idx!=='') mutate(()=>layer.files.splice(i,0,layer.files.splice(+idx,1)[0]));
        };
        const jump=button((i+1)+' · '+file.name,()=>session?.jump(layer.id,i));
        const asset=library.get(file.key);
        if (asset?.file && asset.type.startsWith('image/')) {
          const thumb=node('img');
          thumb.alt=''; thumb.draggable=false;
          const url=URL.createObjectURL(asset.file);
          thumb.onload=thumb.onerror=()=>URL.revokeObjectURL(url);
          thumb.src=url;
          jump.prepend(thumb);
        }
        row.append(jump,button('×',async()=>{
          if (await confirmAction('¿Quitar «'+file.name+'» de la presentación?') && layer.files[i]===file)
            mutate(()=>layer.files.splice(i,1));
        },'Quitar '+file.name));
        const caption=field('Título en pantalla',file,'title');
        caption.className='ec-caption';
        caption.querySelector('input').maxLength=120;
        caption.onfocusin=()=>session?.jump(layer.id,i);
        row.append(caption);
        panel.append(row);
        if (layer.mode==='auto') row.append(field('Segundos',file,'seconds',{min:1,max:3600},layer.seconds));
        if (library.get(file.key)?.type.startsWith('video/')) {
          row.append(field('Volumen %',file,'level',{min:0,max:100},layer.level));
          if (layer.mode==='auto') {
            const until=node('label','Esperar al final');
            const check=node('input'); check.type='checkbox'; check.checked=!!file.untilEnd;
            check.onchange=()=>mutate(()=>{file.untilEnd=check.checked;});
            until.prepend(check);row.append(until);
          }
        }
      });
    }
    if (layer.kind!=='music') {
      const geo=node('div');geo.className='ec-geo';
      for (const key of ['x','y','w','h']) geo.append(field(({x:'X',y:'Y',w:'Ancho',h:'Alto'})[key]+' %',box,key,{min:'wh'.includes(key)?1:-100,max:200,step:.1}));
      panel.append(geo);
    }
    panel.append(button('Quitar del segmento',()=>removeLayer(layer)));
  }
  async function removeLayer(layer) {
    if (await confirmAction('¿Quitar «'+layer.name+'» del segmento?') && own(layer))
      mutate(()=>{item.content=item.content.filter(c=>c!==layer);selected=null;});
  }

  function list() {
    const panel=el('list'); panel.replaceChildren();
    const items=all();
    for (const layer of [...items].reverse()) {
      const row=node('div');
      const index=item.content?.indexOf(layer)??-1;
      const title=button(layer.name||kinds[layer.kind],()=>{selected=layer.id; list(); properties(layer);});
      title.setAttribute('aria-pressed',selected===layer.id);
      title.append(node('small',layer.scope==='episode'?'Episodio':layer.files.length>1?layer.files.length+' recursos':kinds[layer.kind]));
      row.append(title);
      if (index>=0) {
        row.draggable=true;
        row.ondragstart=e=>e.dataTransfer.setData('application/x-episode-layer',layer.id);
        row.ondragover=e=>e.preventDefault();
        row.ondrop=e=>{
          const from=item.content.findIndex(c=>c.id===e.dataTransfer.getData('application/x-episode-layer'));
          if (from<0 || from===index) return;
          e.preventDefault();
          mutate(()=>item.content.splice(index,0,item.content.splice(from,1)[0]));
        };
        for (const [label,dir] of [['↑',1],['↓',-1]]) {
          const move=button(label,()=>mutate(()=>item.content.splice(index+dir,0,item.content.splice(index,1)[0])),dir===1?'Subir capa':'Bajar capa');
          move.disabled=index+dir<0 || index+dir>=item.content.length;
          row.append(move);
        }
        const box=layer.boxes[format];
        row.append(button(box.visible?'Visible':'Oculto',()=>mutate(()=>{box.visible=!box.visible;}),'Visibilidad en '+format));
        const del=button('×',()=>removeLayer(layer),'Eliminar '+layer.name);
        del.className='delete-small';row.append(del);
      }
      panel.append(row);
    }
    if (item.omit?.length) panel.append(button('Restaurar capas heredadas',()=>mutate(()=>{item.omit=[];})));
  }

  // The editor and rehearsal own their decoders. Never seek or play a program source.
  function preview(target,episode,index,orientation,rehearsal=false,previous=null) {
    const part=episode.steps[index], base=api.sceneFor(episode,part);
    const entries=contentAt(episode,index);
    const originals=base ? layers(base) : [];
    const resources=new Map(), positions=new Map(), pending=new Map(), times=new Map();
    let disposed=false, sound=false, started=performance.now(), raf;
    const ctx=target.getContext('2d');
    target.width=orientation==='horizontal'?800:450;
    target.height=orientation==='horizontal'?450:800;
    const {width,height}=target;
    const initial = new Map();
    function open(layer,key,pos=0) {
      if (!key) return;
      const token={};pending.set(layer.id,token);
      media.load(key).then(resource=>{
        if (disposed || pending.get(layer.id)!==token) return resource.dispose();
        resources.get(layer.id)?.dispose();
        resources.set(layer.id,resource);
        positions.set(layer.id,pos);
        times.set(layer.id,performance.now());
        if (rehearsal && resource.media instanceof HTMLVideoElement) {
          trimMedia(resource.media,layer.files?.[pos]?.trim ?? layer.trim,layer.kind==='music');
          resource.media.volume=clamp((layer.files?.[pos]?.level??layer.level??100)/100,0,1);
          resource.media.muted=!sound;
          resource.media.play().catch(()=>{});
        }
      }).catch(()=>{ if (!disposed) status('Recurso sin conexión en la vista privada.'); })
        .finally(()=>{if (pending.get(layer.id)===token) pending.delete(layer.id);});
    }
    for (const layer of originals) {
      const cue=episode.steps.slice(0,index+1).findLast(s=>s.multimedia?.[layer.id] && !['pause','resume'].includes(s.multimedia[layer.id].key))?.multimedia[layer.id];
      if (cue?.key==='hide') continue;
      const live=liveSources.get(layer.id);
      const box={...layer.boxes[orientation]};
      const override=part.overlays?.[layer.id];
      if (override) {
        Object.assign(box,override,{visible:override.mode==='show'});
      }
      const clone={...layer,text:override?.text??layer.text,boxes:{...layer.boxes,[orientation]:box},media:live?.media,
        mediaTitle:cue?cue.titles?.[0]:live?.mediaTitle};
      initial.set(layer.id,clone);
      if (cue?.key || layer.asset) open(clone,cue?.key??layer.asset);
    }
    const baseList=[...initial.values()].sort((a,b)=>a.boxes[orientation].order-b.boxes[orientation].order);
    const allLayers=[...baseList,...entries];
    for (const layer of allLayers) {
      if (layer.kind==='ticker') ticker.sync(layer,[layer],started);
      if (layer.files?.length) open(layer,layer.files[0].key);
    }
    if (rehearsal && part.music && part.music!=='pause') open({id:'music',level:25,trim:part.musicTrim},part.music);
    function jump(id,pos) {
      const layer=entries.find(c=>c.id===id);
      const key=layer?.files[pos]?.key;
      if (key) open(layer,key,pos);
    }
    function paint(now) {
      ctx.fillStyle='#0b1010'; ctx.fillRect(0,0,width,height);
      for (const layer of allLayers) {
        const b=layer.boxes[orientation];
        if (!b?.visible || b.included===false || ['audio','audioinput','music'].includes(layer.kind)) continue;
        const resource=resources.get(layer.id);
        const m=resource?.media ?? layer.media;
        if (rehearsal && layer.mode==='auto' && resource && !pending.has(layer.id)) {
          const pos=positions.get(layer.id), file=layer.files[pos];
          if (file.untilEnd && m instanceof HTMLVideoElement ? m.ended : now-times.get(layer.id)>=(file.seconds||layer.seconds)*1000) {
            if (pos+1<layer.files.length) jump(layer.id,pos+1);
            else if (layer.end==='loop') jump(layer.id,0);
            else if (layer.end==='hide') continue;
          }
        }
        const x=b.x*width/100,y=b.y*height/100,w=b.w*width/100,h=b.h*height/100;
        ctx.save();
        try {
          if (layer.kind==='ticker') ticker.draw(ctx,layer,layer.id,orientation,b,now,x,y,w,h);
          else if (m && (m.videoWidth||m.naturalWidth)) drawLayer(ctx,target,{media:m,mediaTitle:layer.files?.[positions.get(layer.id)]?.title??layer.mediaTitle},b);
          else if (layer.kind==='countdown') drawLayer(ctx,target,layer,b,countdown(layer,part.time,rehearsal?now-started:0));
          else if (['text','social'].includes(layer.kind)) drawLayer(ctx,target,layer,b,layer.text??'');
          else if (['chat','goals','poll','wheel','nowPlaying','songRequests'].includes(layer.kind) && base===currentScene())
            drawLayer(ctx,target,layer,b,undefined,{scene:base,format:orientation,preview:true});
          else {
            ctx.fillStyle='#233731';ctx.fillRect(x,y,w,h);
            ctx.fillStyle='#cadece';ctx.font='17px system-ui';ctx.fillText(layer.name,x+8,y+23,Math.max(1,w-16));
          }
        } finally {ctx.restore();}
      }
      const title=titleFor(part);
      if (title) drawSegmentTitle(ctx,title);
      if (rehearsal && part.news) drawIntro(ctx,(now-started)/1000,part.caption||introSettings(base,episode,$('news-subtitle').value).subtitle,base?.introOptions?.seconds);
      if (!rehearsal) {
        const b=entries.find(c=>c.id===selected && c.kind!=='music')?.boxes[orientation];
        if (b?.visible) {
          ctx.strokeStyle=ctx.fillStyle='#82e4bb';ctx.lineWidth=2;
          ctx.strokeRect(b.x*width/100,b.y*height/100,b.w*width/100,b.h*height/100);
          ctx.fillRect((b.x+b.w)*width/100-7,(b.y+b.h)*height/100-7,14,14);
        }
      }
    }
    const entry=part.entry?.kind==='episode'?episode.entry:part.entry;
    function frame(now) {
      if (disposed) return;
      raf=requestAnimationFrame(frame);
      if (!rehearsal && (practice || now-lastPaint<80 || target.getBoundingClientRect().bottom<0 || target.getBoundingClientRect().top>innerHeight)) return;
      lastPaint=now;
      const progress=(now-started)/(entry?.ms||450);
      if (previous && progress<1) {
        const kind=entry?.kind==='scene'?base?.entry?.kind:entry?.kind;
        composite(ctx,orientation,['slide','wipe','black','zoom','fade'].includes(kind)?kind:'fade',progress,()=>ctx.drawImage(previous,0,0),()=>paint(now));
      } else {previous=null;paint(now);}
      if (rehearsal) el('label').textContent=(index+1)+' / '+episode.steps.length+' · '+part.name+' · '+Math.floor((now-started)/1000)+' s';
    }
    raf=requestAnimationFrame(frame);
    return {jump,next(){for (const c of entries) if (c.files.length>1) jump(c.id,((positions.get(c.id)??0)+1)%c.files.length);},
      sound(value){sound=value; for (const r of resources.values()) if (r.media instanceof HTMLVideoElement) r.media.muted=!value;},
      stop(){disposed=true; cancelAnimationFrame(raf); for (const r of resources.values()) r.dispose();}};
  }

  function render() {
    session?.stop();session=null;
    if (!book || !item || !$('episodes').open) return;
    const entries=all();
    const layer=entries.find(c=>c.id===selected)??entries.at(-1);
    selected=layer?.id;
    el('name').textContent='Contenido · '+(item.name||'Segmento');
    el('update').hidden=api.upcoming()<0;
    el('wide').setAttribute('aria-pressed',format==='horizontal');
    el('tall').setAttribute('aria-pressed',format==='vertical');
    el('undo').disabled=!log().undo.length;
    el('redo').disabled=!log().redo.length;
    templates(el('template'),book);
    list();properties(layer);
    session=preview(canvas,book,book.steps.indexOf(item),format);
    status('');
  }
  function point(e) {
    const r=canvas.getBoundingClientRect();
    return {x:(e.clientX-r.left)*100/r.width,y:(e.clientY-r.top)*100/r.height};
  }
  canvas.onpointerdown=e=>{
    const {x,y}=point(e);
    const layer=all().reverse().find(c=>{
      const b=c.boxes[format];
      return c.kind!=='music' && b.visible && x>=b.x-1 && y>=b.y-1 && x<=b.x+b.w+1 && y<=b.y+b.h+1;
    });
    if (!layer) return;
    selected=layer.id;list();properties(layer);
    if (!own(layer)) return;
    const b=layer.boxes[format];
    drag={b,x,y,initial:{...b},prior:snapshot(item),resize:Math.abs(x-b.x-b.w)<3 && Math.abs(y-b.y-b.h)<4};
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    if (!drag) return;
    const p=point(e), {b,x,y,initial,resize}=drag;
    const round=n=>Math.round(n*10)/10;
    if (resize) {
      b.w=clamp(round(initial.w+p.x-x),2,200);
      b.h=clamp(round(initial.h+p.y-y),2,200);
    } else {
      b.x=clamp(round(initial.x+p.x-x),2-b.w,98);
      b.y=clamp(round(initial.y+p.y-y),2-b.h,98);
    }
  };
  canvas.onlostpointercapture=()=>{
    if (!drag) return;
    if (JSON.stringify(drag.initial)!==JSON.stringify(drag.b)) {checkpoint(drag.prior);save();}
    drag=null;render();
  };
  function templates(menu,target) {
    const value=menu.value;
    menu.replaceChildren(...Object.keys(presets).map(k=>new Option(k,k)),
      ...(target.templates??[]).map(t=>new Option(t.label,t.id)));
    if ([...menu.options].some(o=>o.value===value)) menu.value=value;
    if (menu===el('template')) updateTemplateDelete();
  }
  function updateTemplateDelete() {
    el('delete-template').hidden=!book?.templates?.some(t=>t.id===el('template').value);
  }
  function applyTemplate(part,target,key) {
    const saved=target.templates?.find(t=>t.id===key);
    if (saved) {
      const {content,...settings}=structuredClone(saved.settings);
      Object.assign(part,settings);
      (part.content??=[]).push(...content.map(cloneLayer));
      return;
    }
    const preset=presets[key];
    if (!preset) return;
    part.banner=preset.banner??'';
    part.news=!!preset.news;
    for (const type of preset.types??[]) {
      const layer=newContent(type);
      if (type==='countdown') layer.text='Volvemos en';
      (part.content??=[]).push(layer);
    }
  }
  function quick(live) {
    const run=api.running();
    const target=live?api.books().find(b=>b.id===run?.id):book;
    if (!target) return;
    el('form').reset();
    templates(el('quick-template'),target);
    el('quick-info').textContent=live?'Se insertará a continuación sin interrumpir la salida.':'Se añadirá al final de la escaleta.';
    el('quick').showModal();
    el('form').onsubmit=async event=>{
      event.preventDefault();
      const title=el('title').value.trim();
      if (!title || loading) return;
      const part={...api.segment(title),headline:title,script:el('script').value,scene:currentScene().id};
      applyTemplate(part,target,el('quick-template').value);
      loading=el('submit').disabled=true;
      try {
        const assets=await importFiles([...el('files').files]);
        if (assets.length) {
          const additions=fromFiles(assets);
          part.content=(part.content??[]).filter(c=>!isMedia(c.kind)||c.files.length).concat(additions);
        }
        if (!el('quick').open || (live && run!==api.running())) return;
        if (live) {
          const pos=target.steps.findIndex(s=>s.id===run.steps[run.index].id);
          target.steps.splice(pos<0?target.steps.length:pos+1,0,part);
          run.steps.splice(run.index+1,0,structuredClone(part));
          api.update();api.summary();
        } else {target.steps.push(part);api.select(target,part);}
        save();el('quick').close();
      } catch(error) {el('quick-info').textContent=error.message;}
      finally {loading=el('submit').disabled=false;}
    };
  }

  function rehearse(episode,index,orientation=format,animate=false) {
    const target=el('monitor');
    let previous;
    if (animate) {
      previous=document.createElement('canvas');
      previous.width=target.width; previous.height=target.height;
      previous.getContext('2d').drawImage(target,0,0);
    }
    practice?.stop();
    if (!el('rehearsal').open) el('rehearsal').showModal();
    practice=preview(target,episode,index,orientation,true,previous);
    const part=episode.steps[index];
    el('notes').textContent=part.script || 'Sin guion';
    el('prev').disabled=index===0;
    el('forward').disabled=index===episode.steps.length-1;
    el('prev').onclick=()=>rehearse(episode,index-1,orientation,true);
    el('forward').onclick=()=>rehearse(episode,index+1,orientation,true);
    el('orientation').onclick=()=>rehearse(episode,index,orientation==='vertical'?'horizontal':'vertical');
    el('slide').onclick=()=>practice.next();
    let listening=false;
    el('listen').textContent='Escuchar audio';
    el('listen').onclick=()=>{listening=!listening; practice.sound(listening); el('listen').textContent=listening?'Silenciar':'Escuchar audio';};
  }
  function init(options) {
    api=options;
    $('ep-name').addEventListener('input',e=>{el('name').textContent='Contenido · '+(e.target.value||'Segmento');});
    el('add').onclick=picker;
    el('dismiss').onclick=()=>el('picker').close();
    for (const [key,title] of Object.entries(kinds)) el('types').append(button(title,()=>add(key)));
    el('use').onclick=()=>{accept([...el('library').selectedOptions].map(o=>library.get(o.value)));el('picker').close();};
    el('undo').onclick=()=>replay('undo','redo');
    el('redo').onclick=()=>replay('redo','undo');
    el('wide').onclick=()=>{format='horizontal';render();};
    el('tall').onclick=()=>{format='vertical';render();};
    el('drop').ondragover=e=>e.preventDefault();
    el('drop').ondrop=el('drop').onpaste=e=>{
      const files=[...(e.clipboardData??e.dataTransfer).files];
      if (!files.length) return;
      e.preventDefault();e.stopPropagation();
      const layer=all().find(l=>l.id===selected && l.kind==='multimedia' && own(l));
      void ingest(files,'multimedia',layer);
    };
    el('apply').onclick=()=>{
      checkpoint();
      applyTemplate(item,book,el('template').value);
      api.select(book,item); save();
    };
    el('template').onchange=updateTemplateDelete;
    el('delete-template').onclick=async()=>{
      const target=book;
      const template=target.templates?.find(t=>t.id===el('template').value);
      if (!template || !await confirmAction('¿Eliminar la plantilla «'+template.label+'»? Los segmentos creados con ella se conservarán.')) return;
      target.templates=target.templates.filter(t=>t!==template);
      if (book===target) templates(el('template'),target);
      save();
    };
    el('save').onclick=async()=>{
      const label=(await requestName('Nombre de la plantilla',item.name))?.trim();
      if (!label) return;
      const {entry,caption,banner,news,time,voice,character,scene,content=[]}=item;
      const template={id:uid(),label,settings:structuredClone({entry,caption,banner,news,time,voice,character,scene,content})};
      (book.templates??=[]).push(template);
      templates(el('template'),book);el('template').value=template.id;updateTemplateDelete();save();
    };
    $('ep-quick').onclick=()=>quick(false);
    el('live-quick').onclick=()=>quick(true);
    el('quick').ondragover=e=>e.preventDefault();
    el('quick').ondrop=el('quick').onpaste=e=>{
      const files=[...(e.dataTransfer??e.clipboardData).files].filter(f=>/^(image|video)\//.test(f.type));
      if (!files.length) return;
      e.preventDefault();e.stopPropagation();
      const data=new DataTransfer();
      for (const file of [...el('files').files,...files]) data.items.add(file);
      el('files').files=data.files;
    };
    el('cancel').onclick=()=>el('quick').close();
    $('ep-check').onclick=()=>{
      const panel=$('ep-issues');
      const issues=check(book);
      panel.replaceChildren(...(issues.length?issues:['Sin referencias ausentes.']).map(m=>node('p',m)));
      panel.hidden=false;
    };
    $('ep-practice').onclick=()=>{if (book?.steps.length) rehearse(book,Math.max(0,book.steps.indexOf(item)));};
    el('next-preview').onclick=()=>{
      const run=api.running(),index=run.index+Number(!run.ready);
      if (run.steps[index]) rehearse(run,index);
    };
    el('stop').onclick=()=>el('rehearsal').close();
    el('rehearsal').onclose=()=>{practice?.stop(); practice=null;};
  }
  const check=target=>validateBook(target,api.sceneFor,layers,library,media.connected);
  return {init,check,bind(nextBook,nextItem) {
    if (item!==nextItem) {selected=null; $('ep-issues').hidden=true;}
    book=nextBook;item=nextItem;
    render();
  }};
}
