// A delivery timestamp and a picture identity answer different questions.
// Keep only intervals and bounded evidence, never frames or track IDs.
export function cadence(origin) {
  const intervals=[], events=[];
  let first,last,previous,changed,count=0,repeated=0,holds=0,maxStill=0,maxGap=0,gapAt=0,laterGap=0;
  let late=0, gaps=0, stills=0, interrupted=false;
  function event(kind,start,ms) {
    if(events.length<24) events.push({kind,at:Math.round(start-(origin??first)),ms:Math.round(ms)});
  }
  function delivery(start,t) {
    const ms=t-start;
    if(ms>maxGap) { maxGap=ms; gapAt=start-(origin??first); }
    if(start-first>=2000) laterGap=Math.max(laterGap,ms);
    if(ms>=50 && ms<99.9) late++;
    if(ms>=99.9) {
      gaps++;
      interrupted=true;
      event('gap',start,ms);
    }
  }
  function picture(t) {
    const ms=t-changed;
    if(ms>=99.9) {
      holds++;
      if(!interrupted) { stills++; event('still',changed,ms); }
    }
    maxStill=Math.max(maxStill,ms);
    interrupted=false;
    changed=t;
  }
  return {
    frame(t,key) {
      if(!Number.isFinite(t) || t<last) return;
      if(count) {
        intervals.push(t-last);
        delivery(last,t);
        if(key!==undefined && previous===key) repeated++;
        else picture(t);
      } else {
        first=changed=t;
        if(origin!==undefined) { delivery(origin,t); interrupted=false; }
      }
      previous=key;
      last=t;
      count++;
    },
    finish(end=last) {
      if(count<2 && origin===undefined) throw Error('Sin vídeo medible');
      if(end>last || !count) delivery(last??origin,end);
      if(count) picture(end);
      const elapsed=end-(origin??first);
      if(!(elapsed>0)) throw Error('Sin vídeo medible');
      intervals.sort((a,b)=>a-b);
      const percentile=q=>Math.round(intervals[Math.ceil(q*intervals.length)-1]??0);
      const rate=n=>+(Math.max(0,n-(origin===undefined?1:0))*1000/elapsed).toFixed(2);
      return {count,repeated,fps:rate(count),effective:rate(count-repeated),seconds:+(elapsed/1000).toFixed(2),
        p50:percentile(.5),p95:percentile(.95),p99:percentile(.99),maxGap:Math.round(maxGap),
        gapAt:+(gapAt/1000).toFixed(2),laterGap:Math.round(laterGap),maxStill:Math.round(maxStill),
        holds,late,gaps,stills,events};
    }
  };
}

export function describe(label,s,moving=false) {
  const timing=s.count>1 ? [s.p50,s.p95,s.p99].join('/') : '—';
  const lines=[label+' · '+s.fps+' fps · p50/95/99 '+timing+' ms · máx. '+s.maxGap+' ms · retrasos de 50 a <100 ms '+s.late+' · cortes ≥100 ms '+s.gaps];
  if(s.repeated) lines.push(s.effective+' cambios/s · '+s.repeated+' repeticiones de '+(s.count-1)+' transiciones · '+
    (moving?'posibles congelaciones':'pausas visuales indeterminadas')+' con entrega continua ≥100 ms '+s.stills);
  for(const e of s.events) lines.push((e.kind==='gap'?'corte':'sin cambio')+' a '+(e.at/1000).toFixed(3)+' s durante '+e.ms+' ms');
  if(s.gaps+s.stills>s.events.length) lines.push('Detalle limitado a 24 eventos');
  return lines.join(' · ');
}

// VideoFrame timestamps are microseconds on a source-specific clock.
// Compare deltas only. A gap here cannot identify a particular USB component.
export function inputGaps(start) {
  const events=[];
  let last,previous;
  return {
    frame(now,timestamp) {
      const delivery=now-last,source=(timestamp-previous)/1000;
      if(events.length<24 && (delivery>=99.9 || source>=99.9)) {
        events.push({at:Math.round(last-start),delivery:Math.round(delivery),
          source:Number.isFinite(source) && source>=0?Math.round(source):null});
      }
      last=now;
      previous=timestamp;
    },
    events
  };
}
