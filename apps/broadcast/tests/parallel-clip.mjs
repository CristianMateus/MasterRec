// Production reserves one recording per format. Exercise a third WebCodecs
// encoder on the same clean surface only inside the Playwright test page.
// Keep its short MKV in memory until both main outputs are closed.
export async function installParallelClip(page) {
  await page.route('**/studio.mjs*',async route=>{
    const response=await route.fetch();
    const body=(await response.text()).replace('markFrame(projector);',`markFrame(projector);
      if(window.extraClip) {
        checks.output('Clip','vertical de ensayo',projector.lastFrame);
        window.extraClip.requestFrame(canvas);
      }`);
    await route.fulfill({response,body:body+`
      window.observeReader=()=>devicesInProgram.observe((...args)=>window.observeInput?.(...args));
      window.startExtra=async()=>{
        const v=layouts.get('vertical');
        const track=v.recordBus.stream.getAudioTracks()[0].clone();
        const rec=await localRecorder(v.projector.context.canvas,track,captureBitrate(1080,true));
        const parts=[];
        let failure;
        rec.addEventListener('dataavailable',e=>parts.push(e.data));
        rec.addEventListener('error',e=>failure=e.error);
        rec.start();
        window.extraClip=rec;
        window.stopExtra=async()=>{
          window.extraClip=null;
          await new Promise(resolve=>{
            rec.addEventListener('stop',resolve,{once:true});
            rec.stop();
          });
          track.stop();
          if(failure) throw failure;
          window.extraFile=new File(parts,'clip.mkv',{type:'video/x-matroska'});
        };
      };
    `});
  });
}

export async function recordExtra(page) {
  await page.waitForTimeout(3000);
  await page.evaluate(()=>window.startExtra());
  await page.waitForTimeout(15000);
  await page.evaluate(()=>window.stopExtra());
}

export async function analyzeExtra(page) {
  await page.evaluate(()=>{
    const file=document.querySelector('#diag-file');
    const data=new DataTransfer();
    data.items.add(window.extraFile);
    file.files=data.files;
    file.dispatchEvent(new Event('change'));
    window.extraFile=null;
  });
  await page.waitForFunction(()=>!document.querySelector('#diag-file').disabled,null,{timeout:60000});
  const result=await page.textContent('#diag-result');
  console.log('Clip simultáneo',result);
  const seconds=Number(result.match(/Archivo · ([\d.]+) s/)?.[1]);
  if(!(seconds>=14)) throw Error('Duración insuficiente del clip');
  if(!(parseFloat(result.match(/([\d.]+) fps/)?.[1])>=28)) throw Error('Clip incompleto');
}
