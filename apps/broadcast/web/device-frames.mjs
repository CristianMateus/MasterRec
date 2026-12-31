// A 30 Hz source can deliver two frames on one tick and none on the next.
// Hold at most one spare frame. Both programs consume the same frame per tick.
export function deviceFrames() {
  let peakRead=0, peakSource=0;
  // Compare consecutive frames within each reader. Keep maxima separately:
  // a delayed read and a timestamp jump may occur on successive frames.
  function arrival(entry,timestamp) {
    const now=performance.now();
    if(entry.lastRead!==undefined) {
      peakRead=Math.max(peakRead,now-entry.lastRead);
      if(Number.isFinite(timestamp) && Number.isFinite(entry.lastTimestamp))
        peakSource=Math.max(peakSource,(timestamp-entry.lastTimestamp)/1000);
    }
    entry.lastRead=now;
    entry.lastTimestamp=timestamp;
  }
  const readers=new Map(), failed=new WeakSet();
  let observer, tick=0, enabled=false;
  function release(media,entry) {
    readers.delete(media);
    observer?.(entry.input,'end');
    entry.reader.cancel().catch(()=>{});
    entry.track.stop();
    entry.current?.close();
    for (const frame of entry.queue) frame.close();
    entry.queue.length=0;
  }
  function attach(media,input) {
    const track=input.clone();
    try {
      const reader=new MediaStreamTrackProcessor({track,maxBufferSize:2}).readable.getReader();
      const entry={track,input,reader,queue:[],seen:tick};
      readers.set(media,entry);
      observer?.(input,'begin');
      void (async()=>{
        try {
          while (readers.get(media)===entry) {
            const {done,value}=await reader.read();
            if (done) break;
            if (readers.get(media)!==entry) { value.close(); break; }
            arrival(entry,value.timestamp);
            observer?.(input,'delivery',value.timestamp);
            if (entry.queue.length===2) entry.queue.shift().close();
            entry.queue.push(value);
          }
        } finally {
          if (readers.get(media)===entry) { failed.add(input); release(media,entry); }
        }
      })().catch(()=>{});
      return entry;
    } catch { track.stop(); failed.add(input); }
  }
  return {
    takeGaps() {
      const result=peakRead>=99.9 || peakSource>=99.9 ?
        {readMs:Math.round(peakRead),sourceMs:Math.round(peakSource)} : undefined;
      peakRead=peakSource=0;
      return result;
    },
    observe(callback) {
      observer=callback;
      if(observer) for(const {input} of readers.values()) observer(input,'begin');
    },
    advance(open) {
      tick++;
      if(!open) peakRead=peakSource=0;
      enabled=open && typeof MediaStreamTrackProcessor!=='undefined';
      for (const [media,entry] of readers) {
        if (!enabled || entry.seen<tick-1 || entry.input.readyState==='ended') { release(media,entry); continue; }
        if (entry.queue.length) {
          entry.current?.close();
          entry.current=entry.queue.shift();
        }
      }
    },
    get(media) {
      if (!enabled) return media;
      const input=media.srcObject?.getVideoTracks?.()[0];
      if (!input || failed.has(input) || input.readyState!=='live') return media;
      let entry=readers.get(media);
      if (entry && input!==entry.input) { release(media,entry); entry=null; }
      entry??=attach(media,input);
      if (!entry) return media;
      entry.seen=tick;
      const frame=entry.current;
      if (!frame || frame.displayWidth!==media.videoWidth || frame.displayHeight!==media.videoHeight) return media;
      if (observer && entry.observed!==tick) {
        entry.observed=tick;
        observer(input,'used',frame.timestamp);
      }
      return frame;
    }
  };
}
