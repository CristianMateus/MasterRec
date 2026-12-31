// One standby encoder per projector. A pending result may only be taken once.
export function clipStandby(prepare) {
  let slot;
  function clear() {
    const old=slot;
    slot=null;
    if (old) {
      clearTimeout(old.timer);
      old.pending?.then(value=>value?.recorder.close());
    }
  }
  function schedule(width,height) {
    if (slot?.width===width && slot.height===height) return;
    clear();
    const next=slot={width,height};
    next.timer=setTimeout(()=>{
      next.pending=Promise.resolve().then(()=>prepare(width,height)).catch(()=>null);
      next.pending.then(value=>{ next.ready=!!value; });
    },350);
  }
  function take(width,height) {
    if (!slot?.pending || width!==slot.width || height!==slot.height) { clear(); return null; }
    const entry=slot;
    slot=null;
    const ready=!!entry.ready;
    return entry.pending.then(result=>result && {...result,ready});
  }
  function offer(canvas,recorder) {
    if (slot || !recorder.rearm?.()) return false;
    slot={width:canvas.width,height:canvas.height,ready:true,pending:Promise.resolve({canvas,recorder})};
    return true;
  }
  return {schedule,clear,take,offer,get ready(){return !!slot?.ready;}};
}

export function intervalSummary(times,from,to) {
  let count=0,gap=0,pauses=0;
  for (let i=0;i<times.length;i++) {
    if (times[i]<from || times[i]>=to) continue;
    count++;
    if (i===0) continue;
    const delta=Math.round(times[i]-times[i-1]);
    if (delta>=50) pauses++;
    gap=Math.max(delta,gap);
  }
  const span=to-Math.max(from,times[0]??to);
  return {frames:count,gap,pauses,fps:span>=500?Math.min(60,count*1000/span):undefined};
}

export function clipWatch(report,notify) {
  const times=[];
  let protectUntil=0;
  function frame(now) {
    times.push(now);
    if (times.length>300) times.splice(0,60);
  }
  function mark(stopping=false) {
    const at=performance.now();
    protectUntil=at+1200;
    const before=intervalSummary(times,at-3000,at);
    if (!stopping) report({event:'clip_before',...before});
    const state={before,stopping};
    setTimeout(()=>{
      state.after=intervalSummary(times,at,at+3000);
      report({event:stopping?'clip_stop':'clip_after',...state.after});
      notify(state);
    },3050);
    return (success,ready)=>{
      state.delay=Math.round(performance.now()-at);
      state.ready=ready;
      state.failed=!success;
      report({event:success?(ready?'clip_ready':'clip_cold'):'clip_failed',gap:state.delay});
    };
  }
  return {frame,mark,protected:()=>performance.now()<protectUntil};
}
