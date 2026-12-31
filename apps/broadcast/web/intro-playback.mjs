import { trackPeak } from './audio-peaks.mjs';
import { drawIntro, introClock } from './potaje-news.mjs';
import { trimButton, trimMedia } from './audio-trim.mjs';

export function introOptions(value={}) {
  return {...(value.trim ? {trim:value.trim} : {}), seconds:Math.min(10859,Math.max(0,Math.round(Number(value.seconds)||0))),
    mute:value.mute===true,live:value.live===true,track:typeof value.track==='string'?value.track:'',
    level:Number.isFinite(value.level)?Math.max(0,Math.min(100,value.level)):25};
}
export function introEditor({library,addMedia,feedback}) {
  const el=id=>document.getElementById('intro-'+id);
  const select=document.getElementById('scene-intro-track');
  const dialog=document.getElementById('scene-dialog');
  let revision=0;
  let trim, editor;
  function updateTrim(value) {
    trim=value;
    editor?.remove();
    const file=library.get(select.value)?.file;
    if (file) {
      editor=trimButton(file,trim,next=>{trim=next;});
      el('upload').after(editor);
    }
  }
  select.onchange=()=>updateTrim();
  function tracks(id, value) {
    select.replaceChildren(new Option('Sin música',''));
    for (const asset of library.values()) if (asset.type?.startsWith('audio/')) select.add(new Option(asset.name,asset.id));
    if (id && ![...select.options].some(o=>o.value===id)) select.add(new Option('Pista no disponible',id));
    select.value=id;
    updateTrim(value);
  }
  el('timed').onchange=()=>{el('time').hidden=!el('timed').checked;};
  el('upload').onclick=()=>el('file').click();
  el('file').onchange=async event=>{
    const file=event.target.files[0], token=revision;
    event.target.value='';
    if (!file?.type.startsWith('audio/')) return;
    try {
      const asset=await addMedia(file);
      library.set(asset.id,asset);
      if (token===revision && dialog.open) tracks(asset.id);
    } catch {feedback('No se pudo guardar la música de la intro.',true);}
  };
  return {
    load(value) {
      revision++;
      const options=introOptions(value);
      tracks(options.track,options.trim);
      el('level').value=options.level;
      el('mute').checked=options.mute;
      el('timed').checked=options.seconds>0;
      el('timed').onchange();
      el('minutes').value=Math.floor((options.seconds||300)/60);
      el('seconds').value=options.seconds%60;
      document.getElementById('scene-live-intro').checked=options.live;
    },
    read:()=>introOptions({trim,level:+el('level').value,track:select.value,mute:el('mute').checked,
      live:document.getElementById('scene-live-intro').checked,
      seconds:el('timed').checked?+el('minutes').value*60 + +el('seconds').value:0})
  };
}

// One timeline per intro. Only explicit output routes receive music.
// Mic protection is transient and never changes the operator's saved controls.
export function createIntros({library,layouts,prepareAudio,context,volume,feedback,scene}) {
  const button=document.getElementById('intro-start');
  const status=document.getElementById('intro-live-status');
  const active=new Set();
  let shared;
  function update(now) {
    const latest=[...active].at(-1);
    const formats=[...layouts.values()].filter(muted).map(layout=>layout.format);
    if (status.hidden===Boolean(latest)) status.hidden=!latest;
    const text=latest?introClock((latest.end-now)/1000)+(formats.length?' · Micrófono silenciado · '+formats.join(' y '):''):'';
    if (status.textContent!==text) status.textContent=text;
    if (button.getAttribute('aria-pressed')!==String(!!latest)) {
      button.setAttribute('aria-pressed',String(!!latest));
      button.textContent=latest?'Finalizar intro':'Iniciar intro';
    }
  }
  function finish(intro,fade=true) {
    if (!active.delete(intro)) return;
    if (intro===shared) shared=null;
    if (intro.session) intro.session.intro=null;
    if (intro.player) {
      const {player,gain,url,node}=intro;
      const now=gain.context.currentTime;
      if (fade) {
        if (gain.gain.cancelAndHoldAtTime) gain.gain.cancelAndHoldAtTime(now);
        else {
          const current=gain.gain.value;
          gain.gain.cancelScheduledValues(now);
          gain.gain.setValueAtTime(current,now);
        }
        gain.gain.linearRampToValueAtTime(0,now+.55);
      }
      setTimeout(()=>{
        player.pause();player.removeAttribute('src');player.load();
        intro.stopPeak?.();
        node.disconnect();gain.disconnect();URL.revokeObjectURL(url);
      },fade?600:0);
    }
    volume();
    update(performance.now());
  }
  function stopAll() {for (const intro of active) finish(intro);}
  function start(owner,subtitle,session=null,layout=null) {
    const options=introOptions(owner.introOptions);
    const start=performance.now();
    const intro={...options,start,end:start+(options.seconds||4)*1000,owner,subtitle,session,layout};
    active.add(intro);
    if (session) session.intro=intro;
    else shared=intro;
    volume();
    update(start);
    if (!options.track || !options.level) return;
    const file=library.get(options.track)?.file;
    if (!file) return feedback('Falta la pista de la intro. Revisa Configurar escena.',true);
    try {
      prepareAudio();
      const audio=context();
      void audio.resume().catch(()=>{});
      const player=new Audio();
      const node=audio.createMediaElementSource(player);
      const gain=audio.createGain();
      const url=URL.createObjectURL(file);
      Object.assign(intro,{player,node,gain,url});
      player.src=url;
      trimMedia(player,options.trim,true);
      node.connect(gain);
      intro.stopPeak = trackPeak(gain, 'Intro · ' + (layout?.format ?? 'común'));
      if (session) gain.connect(session.introBus??layout.audioOutput);
      else for (const output of layouts.values()) {
        if (!output.program && owner.outputs[output.format].enabled) gain.connect(output.audioOutput);
      }
      // Avoid double monitoring on simultaneous horizontal and vertical starts.
      if (![...active].some(i=>i!==intro && i.player && i.monitored)) {
        gain.connect(audio.destination);
        intro.monitored=true;
      }
      const now=audio.currentTime, duration=options.seconds||4;
      gain.gain.setValueAtTime(options.level/100,now);
      gain.gain.setValueAtTime(options.level/100,now+duration-Math.min(1.2,duration/2));
      gain.gain.linearRampToValueAtTime(0,now+duration);
      player.play().catch(()=>{if (active.has(intro)) feedback('No se pudo reproducir la música de la intro.',true);});
    } catch { feedback('No se pudo preparar el audio de la intro.',true); }
  }
  function take(subtitle) {
    stopAll();
    if (subtitle!=null) start(scene(),subtitle);
  }
  function paint(ctx,intro,now) {
    if (intro) drawIntro(ctx,Math.max(0,(now-intro.start)/1000),intro.subtitle,intro.seconds);
  }
  function muted(layout) {
    for (const i of active) {
      if (i.mute && (i.layout?i.layout===layout:!layout.program && i.owner.outputs[layout.format].enabled)) return true;
    }
    return false;
  }
  return {
    take, stopAll, finish, muted,
    get shared(){return shared;},
    get running(){return active.size>0;},
    begin(owner,subtitle,session,layout){if (!shared) start(owner,subtitle,session,layout);},
    tick(now) {
      if (!active.size) return;
      for (const intro of active) if (now>=intro.end) finish(intro,false);
      update(now);
    },
    paint
  };
}
