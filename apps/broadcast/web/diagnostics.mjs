import { cadence, describe, inputGaps } from './cadence.mjs';

function timeline(start,classic) {
  const meters=new Map(), inputs=new Map();
  const segments=new Map(), ends=new Map();
  const gaps=new Map();
  let serial=0;
  meters.set('Composición',cadence(start));
  if(classic) meters.set('Repintado estimado',cadence(start));
  let cost=0;
  function frame(name,time,key,segment=false) {
    const now=performance.now();
    if(!meters.has(name)) {
      if(segment) segments.set(name,time??now);
      meters.set(name,cadence(segment ? undefined : start));
    }
    meters.get(name).frame(time??now,key);
    cost+=performance.now()-now;
  }
  return {
    frame,
    input(track,stage,key) {
      if(stage==='begin') {
        inputs.set(track,++serial);
        const since=performance.now();
        gaps.set(serial,inputGaps(start));
        meters.set('Lectura de pista '+serial,cadence(since));
        meters.set('Cuadro utilizado '+serial,cadence(since));
        return;
      }
      const id=inputs.get(track);
      if(stage==='end') {
        const until=performance.now();
        ends.set('Lectura de pista '+id,until);
        ends.set('Cuadro utilizado '+id,until);
        inputs.delete(track);
        return;
      }
      if(stage==='delivery') {
        const now=performance.now();
        gaps.get(id).frame(now,key);
        frame('Lectura de pista '+id,now);
      } else frame('Cuadro utilizado '+id,undefined,key);
    },
    finish(end) {
      const rows=[], alerts=[];
      let composition;
      const deliveries=[];
      for(const [name,meter] of meters) {
        try {
          const offset=segments.get(name);
          const stats=meter.finish(offset===undefined?(ends.get(name)??end):undefined);
          if(name==='Composición') composition=stats;
          if(name.startsWith('Lectura de pista')) deliveries.push(stats);
          const label=offset===undefined?name:name+' (desde '+((offset-start)/1000).toFixed(2)+' s)';
          rows.push(describe(label,stats));
        } catch { rows.push(name+' · muestra insuficiente'); }
      }
      for(const [id,trace] of gaps) {
        if(trace.events.length) rows.push('Pista '+id+' · lectura / salto de timestamp en ms · '+
          trace.events.map(e=>(e.at/1000).toFixed(3)+' s → '+e.delivery+' / '+(e.source??'—')).join(' · '));
      }
      if(ends.size) rows.push('Cambió una pista. Los tiempos de pista son relativos a su conexión durante el ensayo.');
      if(!serial) rows.push('Sin lectura individual de pistas en el motor.');
      inputs.clear();
      rows.push('Contadores JS ≈ '+cost.toFixed(2)+' ms en '+((end-start)/1000).toFixed(2)+' s. Excluye Windows y GPU.');
      if(deliveries.some(s=>s.gaps)) alerts.push(composition?.gaps ?
        'Hubo cortes en la lectura y la composición. Compara sus tiempos antes de atribuir el origen.' :
        'Se interrumpió la lectura de pista mientras continuaba la composición. Revisa la entrada y el lector.');
      if(composition?.gaps && !deliveries.some(s=>s.gaps)) alerts.push('Cortes en el reloj de composición vertical.');
      return {rows,alerts};
    }
  };
}

const mean = values => values.length ? values.reduce((a,b)=>a+b,0)/values.length : undefined;
const rate = n => Number.isFinite(n) ? n.toFixed(2)+' fps' : '—';
const peak = values => values.length ? Math.max(...values)+' %' : '—';
const changes = s => s?.effective;

export function advice(run) {
  if (!run.frames.length) return 'Sin muestras de composición. Abre la ventana vertical antes de medir.';
  const notes=[...(run.alerts??[])];
  const low = series => mean(series)<29;
  if (!run.alerts?.length && low(run.input)) notes.push('Revisa la capturadora y su frecuencia de entrada.');
  if (low(run.frames) || run.max>=100) notes.push('La composición tuvo bajones. Revisa las fuentes y las vistas previas.');
  if (low(run.paint)) notes.push(run.host?.native ? 'La entrega al reproductor GPU perdió ritmo.' :
    'La ventana se repinta lentamente. Comprueba que esté visible.');
  if (low(run.h) || low(run.v)) notes.push('La grabación perdió ritmo. Compara con una sola salida y revisa el codificador.');
  if (run.gpu.some(n=>n>=90) || run.enc.some(n=>n>=90)) notes.push('Poco margen en la GPU. Cierra cargas gráficas innecesarias.');
  if (run.window?.gaps) notes.push('Hay cortes en las muestras de Windows. Contrasta con la composición.');
  if (run.window && (run.window.stills || changes(run.window)<28)) notes.push(run.moving ?
    'Menos cambios de los esperados en Windows. Contrasta la pista y los repintados.' :
    'La imagen puede estar quieta deliberadamente. Repite con movimiento continuo.');
  if (!run.h.length && !run.v.length) notes.push('Sin grabación medida.');
  if (run.window?.partial) notes.push('Captura de Windows incompleta.');
  if (run.voiceSkipped) notes.push('La voz estuvo ocupada o no disponible.');
  if (!run.window) notes.push(run.error || 'La captura de Windows requiere TikTok sin bordes y completar los 30 s.');
  return notes.join(' ') || 'Ritmo local estable en esta muestra. Compara con la grabación de LIVE Studio.';
}

export function diagnostics({devicesInProgram,request,layouts,isStreaming,chatWidget,tts,currentScene}) {
  const el=id=>document.querySelector('#diag-'+id);
  const dialog=document.querySelector('#diagnostics');
  const names=['Entrada USB','Composición','Repintados estimados','Mayor intervalo','Archivo horizontal','Archivo vertical','Pico GPU NVIDIA','Pico codificador','Cambios en Windows'];
  names.push('Cámara virtual · 720p');
  const cells=names.map(name=>{
    const div=document.createElement('div'), value=document.createElement('strong');
    div.append(name,value);
    value.textContent='—';
    el('grid').append(div);
    return value;
  });
  let run, clock, simulation, fileCheck, report='', fileReport='', clipReport='';
  const active=()=>!!clock;
  const streaming=()=>[...layouts.values()].some(isStreaming);
  const vertical=()=>layouts.get('vertical');
  const scene=()=>vertical()?.program?.scene ?? currentScene();
  function render() {
    const r=run;
    const values=[rate(mean(r.input)), rate(mean(r.frames)),rate(mean(r.paint)),r.frames.length?r.max+' ms':'—',
      rate(mean(r.h)),rate(mean(r.v)),peak(r.gpu),peak(r.enc),rate(changes(r.window)),rate(mean(r.camera))];
    values.forEach((value,i)=>cells[i].textContent=value);
    el('scene').textContent=r.scene+' · '+Math.min(30,Math.floor((performance.now()-r.start)/1000))+' s · '+r.frames.length+' muestras de composición';
    return names.map((name,i)=>name+' · '+values[i]).join('\n');
  }
  function controls() {
    el('start').disabled=el('file').disabled=active() || !!fileCheck;
    el('stop').disabled=!active();
    el('save').disabled=active() || !(report || fileReport || clipReport);
    el('motion').disabled=active() || !!fileCheck;
    el('chat').disabled=el('voice').disabled=active();
  }
  function stop(reason='') {
    if (!active()) return;
    clearInterval(clock);
    clock=null;
    clearInterval(simulation);
    if (run.simulate) chatWidget.rehearse(null);
    tts.stopRehearsal();
    run.controller.abort();
    devicesInProgram.observe(null);
    const {rows,alerts}=run.timeline.finish(performance.now());
    run.timeline=null;
    if(run.window) rows.push(describe('Windows (tiempo propio)',run.window,run.moving));
    el('timing').replaceChildren(...rows.map(text=>Object.assign(document.createElement('p'),{textContent:text})));
    const summary=render();
    const stats=run.window;
    run.alerts=alerts;
    const message=[reason,advice(run),stats && ('Windows · '+stats.seconds+' s · pausas ≥ 100 ms, '+stats.holds+' · máximo '+stats.maxStill+' ms')].filter(Boolean).join(' ');
    el('advice').textContent=message;
    let comparison=run.camera.length?'Falta la medición de Windows para comparar.':'Para comparar, activa la cámara virtual antes de medir.';
    if (stats && run.camera.length) {
      comparison='Ventana a '+rate(changes(stats))+' con cambios y cámara a '+rate(mean(run.camera))+' sin repetir. '+
        (stats.partial || run.camera.length<5 ? 'Muestra incompleta. Repite la comparación.' :
        mean(run.camera)<28 ? 'La cámara no sostuvo 28 fps. Conserva la ventana si es estable.' :
        stats.holds || changes(stats)<28 ? 'Prueba la cámara como fuente con el mismo movimiento.' :
        'Ambas rutas mantienen el ritmo local. La ventana conserva la resolución elegida.');
    }
    el('compare').textContent=comparison;
    report=[new Date().toLocaleString(),el('scene').textContent,summary,message,comparison,...rows].join('\n');
    controls();
  }
  function start() {
    const host=vertical()?.projector;
    if (!host || host.window?.closed) { el('advice').textContent='Abre TikTok sin bordes o TikTok GPU para medir la salida vertical.'; return; }
    if (host.native && !host.measurable) { el('advice').textContent='Espera a que TikTok GPU indique «Medición lista». Si tarda más de 30 s, vuelve a abrir la ventana.'; return; }
    names[2]=host.native?'Entrega a TikTok GPU':'Repintados estimados';
    cells[2].previousSibling.textContent=names[2];
    const simulate=el('chat').checked, voice=el('voice').checked;
    if ((simulate || voice) && streaming()) { el('advice').textContent='Desactiva el ensayo durante una transmisión.'; return; }
    const r=run={scene:scene()?.name,host,start:performance.now(),controller:new AbortController(),simulate,
      input:[],frames:[],paint:[],h:[],v:[],gpu:[],enc:[],camera:[],max:0};
    el('compare').textContent=vertical().cameraSession?'Comparando ambas salidas…':'Para comparar, activa la cámara virtual antes de medir.';
    r.moving=el('motion').checked;
    el('timing').replaceChildren();
    r.timeline=timeline(r.start,!host.native);
    devicesInProgram.observe(r.timeline.input);
    const signal=r.controller.signal;
    if (host.ready) request('diagnostics/window','POST',{},signal).then(value=>r.window=value)
      .catch(()=>{r.error='No se pudo medir la captura de Windows.';});
    let count=0, busy=false;
    if (simulate) simulation=setInterval(()=>{
      if (streaming()) return stop('Ensayo detenido al transmitir.');
      chatWidget.rehearse(Array.from({length:5},(_,i)=>({name:'Prueba '+(i+1),message:'Ensayo local '+(++count),type:'tiktok',time:Date.now()})));
    },250);
    function tick() {
      if (vertical()?.projector!==host || host.window?.closed) return stop('Se cerró la ventana.');
      if ((simulate || voice) && streaming()) return stop('Ensayo detenido al transmitir.');
      const elapsed=performance.now()-r.start;
      const cam=vertical()?.cameraSession;
      if (elapsed>=1000 && elapsed<=21000 && !cam?.stopping && Number.isFinite(cam?.measuredFps)) r.camera.push(cam.measuredFps);
      if (elapsed>=30000) {
        if (host.ready && !r.window && !r.error && elapsed<38000) {
          clearInterval(simulation);
          el('advice').textContent='Esperando el resultado de Windows…';
          return;
        }
        return stop();
      }
      if (voice && elapsed>=(r.nextVoice??0)) {
        if (!tts.rehearse()) r.voiceSkipped=true;
        r.nextVoice=elapsed+6500;
      }
      if (!busy) {
        busy=true;
        request('diagnostics/gpu','GET',undefined,signal).then(({load})=>{
          if (!load || signal.aborted) return;
          if (Number.isFinite(load.graphics)) r.gpu.push(load.graphics);
          if (Number.isFinite(load.encoder)) r.enc.push(load.encoder);
        }).catch(()=>{}).finally(()=>busy=false);
      }
      for (const [format,key] of [['horizontal','h'],['vertical','v']]) {
        const layout=layouts.get(format);
        const s=layout.clipSession ?? layout.session;
        if (s && !s.stopping && (s.clip || ['both','record'].includes(s.mode)) && Number.isFinite(s.measuredFps)) r[key].push(s.measuredFps);
      }
      el('advice').textContent='Midiendo · mantén movimiento en el juego.'+(r.voiceSkipped?' Voz ocupada o no disponible.':'');
      render();
    }
    clock=setInterval(tick,1000);
    controls();
    tick();
  }
  el('open').onclick=()=>dialog.showModal();
  el('start').onclick=start;
  el('stop').onclick=()=>stop('Medición parcial.');
  dialog.addEventListener('close',()=>{
    stop('Medición parcial.');
    fileCheck?.abort();
    el('chat').checked=el('voice').checked=false;
  });
  el('file').onchange=async e=>{
    const file=e.target.files[0];
    if (!file) return;
    e.target.value='';
    fileReport='';
    fileCheck=new AbortController();
    controls();
    el('result').textContent='Analizando en este equipo…';
    try {
      if (file.size>2**31) throw Error('Selecciona un archivo de hasta 2 GB.');
      const s=await request('diagnostics/file','POST',file,fileCheck.signal);
      fileReport='Archivo · '+s.seconds+' s · '+rate(s.fps)+' · imágenes repetidas '+s.repeated+' de '+s.count+
        ' · pausas sin cambios ≥ 100 ms, '+s.holds+' · máximo sin cambio '+s.maxStill+' ms · mayor salto de tiempo '+s.maxGap+' ms en el segundo '+s.gapAt+
        (s.laterGap?' · máximo después del arranque (2 s) '+s.laterGap+' ms.':'.');
      fileReport+=' '+describe('PTS del archivo',s,el('motion').checked);
      el('result').textContent=fileReport;
    } catch (error) { el('result').textContent=fileCheck.signal.aborted?'Análisis cancelado.':error.message; }
    finally { fileCheck=null; controls(); }
  };
  el('save').onclick=()=>{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([[report,clipReport,fileReport].filter(Boolean).join('\n\n')],{type:'text/plain'}));
    a.download='diagnostico-masterrec.txt';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),10000);
  };
  return {frame(name,time) {
    run?.timeline?.frame(name,time);
  },output(type,format,time) {
    run?.timeline?.frame(type+' '+format,time,undefined,true);
  },clip({before,after,delay,ready,failed,stopping}) {
    const describe=s=>rate(s.fps)+' · máximo '+s.gap+' ms';
    const line=(stopping?'Detener clip':failed?'REC falló':'REC · '+(ready?'preparado':'sin preparar')+' · '+(delay??'>3000')+' ms')+
      ' · antes '+describe(before)+' · después '+describe(after);
    clipReport=stopping?[clipReport,line].filter(Boolean).join('\n'):line;
    el('clip').textContent=clipReport;
    controls();
  },sample(host,inputs,now) {
    if (!active() || host!==run.host || host.since<run.start || now-run.start>30000) return;
    run.frames.push(host.frames*1000/(now-host.since));
    run.paint.push(host.paints*1000/(now-host.since));
    if (inputs.length) run.input.push(Math.min(...inputs));
    run.max=Math.max(run.max,host.recentFrameGap??0);
  }};
}
