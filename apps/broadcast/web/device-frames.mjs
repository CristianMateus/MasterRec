// A 30 Hz source can deliver two frames on one tick and none on the next.
// Hold at most one spare frame. Both programs consume the same frame per tick.
export function deviceFrames() {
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
            observer?.(input,'delivery');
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
    observe(callback) {
      observer=callback;
      if(observer) for(const {input} of readers.values()) observer(input,'begin');
    },
    advance(open) {
      tick++;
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
