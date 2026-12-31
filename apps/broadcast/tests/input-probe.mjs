// Use the existing reader, with no second camera, image readback or WGC.
export async function installInputProbe(page) {
  await page.addInitScript(()=>{
    window.startInput=async()=>{
      const {cadence,inputGaps}=await import('/cadence.mjs');
      window.observeReader();
      const start=performance.now(), arrival=cadence(start), used=cadence(start), pts=cadence();
      const tasks=[], delays=[];
      const watch=new PerformanceObserver(list=>{
        for(const e of list.getEntries()) tasks.push([Math.round(e.startTime-start),Math.round(e.duration)]);
      });
      watch.observe({type:'longtask'});
      const trace=inputGaps(start);
      let latest;
      window.observeInput=(_,stage,key)=>{
        const now=performance.now();
        if(stage==='used') {
          used.frame(now,key);
          if(latest!==undefined) delays.push((latest-key)/1000);
        }
        if(stage!=='delivery') return;
        const t=key/1000;
        arrival.frame(now);
        pts.frame(t);
        trace.frame(now,key);
        latest=key;
      };
      window.endInput=()=>{
        const end=performance.now();
        window.observeInput=null;
        watch.disconnect();
        const summary=({fps,p95,p99,maxGap,gaps,repeated})=>[fps,p95,p99,maxGap,gaps,repeated];
        return {arrival:summary(arrival.finish(end)),pts:summary(pts.finish()),used:summary(used.finish(end)),
          behind:delays.filter(t=>t>15).length,tasks:tasks.slice(0,12),gaps:trace.events.slice(0,12)};
      };
    };
  });
}

export async function measureInput(page,seconds,recordExtra,analyzeExtra) {
  await page.uncheck('#rec-delay');
  await page.evaluate(()=>window.startInput());
  await page.waitForTimeout(5000);
  console.log('prepare',JSON.stringify(await page.evaluate(()=>window.endInput())));
  const rounds=[['solo','dual','triple'],['dual','triple','solo'],['triple','solo','dual']];
  for(const modes of rounds) {
    for(const mode of modes) {
      await page.evaluate(()=>window.startInput());
      if(mode!=='solo') {
        await page.click('[data-output=both]');
        await page.waitForFunction(()=>[...document.querySelectorAll('.output-status')].filter(el=>el.textContent.includes('Grabando')).length===2);
      }
      if(mode==='triple') await recordExtra(page);
      await page.waitForTimeout(Math.max(0,seconds*1000-(mode==='triple'?18000:0)));
      console.log(mode,JSON.stringify(await page.evaluate(()=>window.endInput())));
      if(mode!=='solo') {
        await page.evaluate(()=>window.startInput());
        await page.click('[data-output=both]');
        await page.waitForFunction(()=>[...document.querySelectorAll('.output-status')].filter(el=>el.textContent.includes('Guardado')).length===2);
      }
      await page.waitForTimeout(2000);
      if(mode!=='solo') console.log('stop',JSON.stringify(await page.evaluate(()=>window.endInput())));
    }
  }
  await page.click('#diag-open');
  await analyzeExtra(page);
}

// Same input throughout. Alternate control and encoder preparation. No audio,
// recording, output session, WGC or second camera reader.
export async function measureColdEncoder(page,seconds) {
  await page.evaluate(async()=>{
    const {prepareRecorder}=await import('/local-recorder.mjs');
    window.trial=async encode=>{
      await window.startInput();
      const start=performance.now();
      await new Promise(resolve=>setTimeout(resolve,1000));
      const canvas=document.createElement('canvas');
      canvas.width=1920;
      canvas.height=1080;
      canvas.getContext('2d',{alpha:false});
      const at=Math.round(performance.now()-start);
      const rec=encode?await prepareRecorder(canvas,20000000):null;
      if(encode && !rec) throw Error('Sin codificador de ensayo');
      const ready=Math.round(performance.now()-start);
      await new Promise(resolve=>setTimeout(resolve,2000));
      rec?.close();
      return {at,ready};
    };
  });
  for(const encode of [false,true,true,false,false,true]) {
    const timing=await page.evaluate(encode=>window.trial(encode),encode);
    await page.waitForTimeout((seconds-3)*1000);
    console.log(encode?'encoder':'control',JSON.stringify({...timing,...await page.evaluate(()=>window.endInput())}));
  }
}
