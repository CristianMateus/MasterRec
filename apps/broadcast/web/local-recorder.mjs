// A small live Matroska stream for FFmpeg. No seek table or duration is
// needed on the pipe. FFmpeg finalizes and indexes the file as before.
const bytes=(...values)=>Uint8Array.of(...values);
function number(value,min=1) {
  const result=[];
  do { result.unshift(value & 255); value=Math.floor(value/256); } while (value || result.length<min);
  return Uint8Array.from(result);
}
function element(id,...parts) {
  const payload=new Blob(parts);
  let width=1;
  while (payload.size>=2**(7*width)-1) width++;
  return new Blob([number(id),number(2**(7*width)+payload.size,width),payload]);
}
const uint=(id,value)=>element(id,number(value));
export function header(width,height,description,withAudio=true) {
  const rate=new DataView(new ArrayBuffer(8));
  rate.setFloat64(0,48000);
  const ebml=element(0x1a45dfa3,uint(0x4286,1),uint(0x42f7,1),uint(0x42f2,4),uint(0x42f3,8),
    element(0x4282,'matroska'),uint(0x4287,4),uint(0x4285,2));
  const info=element(0x1549a966,uint(0x2ad7b1,1000000),element(0x4d80,'MasterRec'),element(0x5741,'MasterRec'));
  const video=element(0xae,uint(0xd7,1),uint(0x73c5,1),uint(0x83,1),element(0x86,'V_MPEG4/ISO/AVC'),
    element(0x63a2,description),uint(0x23e383,33333333),element(0xe0,uint(0xb0,width),uint(0xba,height)));
  const audio=element(0xae,uint(0xd7,2),uint(0x73c5,2),uint(0x83,2),element(0x86,'A_PCM/INT/LIT'),
    element(0xe1,element(0xb5,rate),uint(0x9f,2),uint(0x6264,16)));
  return new Blob([ebml,bytes(0x18,0x53,0x80,0x67,0xff),info,element(0x1654ae6b,video,withAudio?audio:'')]);
}

export function cluster(packets) {
  packets.sort((a,b)=>a.ms-b.ms);
  const start=packets[0].ms;
  // A single allocation for all SimpleBlocks, including the 10 ms audio packets.
  const blocks=new Uint8Array(packets.reduce((n,p)=>n+9+p.data.length,0));
  const view=new DataView(blocks.buffer);
  let at=0;
  for (const {id,ms,key,data} of packets) {
    blocks[at]=0xa3;
    view.setUint32(at+1,0x10000000+4+data.length);
    blocks[at+5]=128+id;
    view.setInt16(at+6,ms-start);
    blocks[at+8]=key?128:0;
    blocks.set(data,at+9);
    at+=9+data.length;
  }
  return element(0x1f43b675,uint(0xe7,start),blocks);
}

export async function localRecorder(canvas,audioTrack,bitrate) {
  if (!stereo(audioTrack)) return null;
  const recorder=await prepareRecorder(canvas,bitrate);
  return recorder?.bindAudio(audioTrack) ?? null;
}

function stereo(track) {
  const settings=track?.getSettings();
  return settings?.sampleRate===48000 && settings.channelCount===2;
}

// The standby encoder only sees a black frame. Audio is attached after REC.
export async function prepareRecorder(canvas,bitrate) {
  if (typeof VideoEncoder==='undefined' || typeof MediaStreamTrackProcessor==='undefined' ||
      typeof AudioData==='undefined') return null;
  const {width,height}=canvas;
  const config={codec:'avc1.4d0028',width,height,bitrate,framerate:30,latencyMode:'realtime',
    hardwareAcceleration:'prefer-hardware',avc:{format:'avc'}};
  const recorder=new EventTarget();
  recorder.state='inactive';
  let encoder, reader, description, start, failure, firstAudio, timer, audioLoop, audioTrack;
  let lastKey=-Infinity, lastVideo=-1, packets=[], sentHeader=false, closed=false;
  const fail=error=>{
    failure??=error;
    if (recorder.state==='recording') recorder.dispatchEvent(new ErrorEvent('error',{error}));
  };
  function send(final=false) {
    if (!description || lastVideo<0 || !packets.length) return;
    const cutoff=final?Infinity:lastVideo-60;
    const ready=packets.filter(p=>p.ms<=cutoff);
    if (!ready.length) return;
    packets=packets.filter(p=>p.ms>cutoff);
    const data=new Blob([sentHeader?'':header(width,height,description),cluster(ready)]);
    sentHeader=true;
    recorder.dispatchEvent(new BlobEvent('dataavailable',{data}));
  }
  function close() {
    closed=true;
    clearInterval(timer);
    reader?.cancel().catch(()=>{});
    if (encoder && encoder.state!=='closed') encoder.close();
  }
  recorder.close=close;
  recorder.bindAudio=track=>{
    if (closed || failure || !stereo(track)) { close(); return null; }
    audioTrack=track;
    return recorder;
  };
  try {
    if (!(await VideoEncoder.isConfigSupported(config)).supported) return null;
    encoder=new VideoEncoder({error:fail,output(chunk,meta){
      if (meta?.decoderConfig?.description) description=meta.decoderConfig.description;
      if (start===undefined || closed) return;
      const data=new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      lastVideo=Math.round(chunk.timestamp/1000);
      packets.push({id:1,ms:lastVideo,key:chunk.type==='key',data});
    }});
    encoder.configure(config);
    // Wait for the hardware session and AVC configuration before starting either clock.
    const surface=new OffscreenCanvas(width,height);
    surface.getContext('2d',{alpha:false}).fillRect(0,0,width,height);
    const blank=new VideoFrame(surface,{timestamp:0});
    try { encoder.encode(blank,{keyFrame:true}); } finally { blank.close(); }
    let timeout;
    try {
      await Promise.race([encoder.flush(),new Promise((_,reject)=>{
        timeout=setTimeout(()=>reject(Error('El codificador no responde')),5000);
      })]);
    } finally { clearTimeout(timeout); }
    if (!description || failure) throw Error('Sin configuración H.264');
  } catch { close(); return null; }
  recorder.requestFrame=(source=canvas)=>{
    if (recorder.state!=='recording' || failure) return;
    try {
      if (encoder.encodeQueueSize>8) throw Error('El codificador local se saturó.');
      const timestamp=Math.round((performance.now()-start)*1000);
      const keyFrame=timestamp-lastKey>=1000000;
      const frame=new VideoFrame(source,{timestamp});
      try { encoder.encode(frame,{keyFrame}); } finally { frame.close(); }
      if (keyFrame) lastKey=timestamp;
    } catch (error) { fail(error); }
  };
  recorder.start=()=>{
    if (failure) throw failure;
    // Open the audio reader only at start so no pre-roll from the microphone is saved.
    reader=new MediaStreamTrackProcessor({track:audioTrack,maxBufferSize:8}).readable.getReader();
    start=performance.now();
    recorder.state='recording';
    timer=setInterval(()=>send(),250);
    audioLoop=(async()=>{
      while (recorder.state==='recording') {
        const {value,done}=await reader.read();
        if (done) {
          if (recorder.state==='recording') throw Error('Se interrumpió la pista de audio de la grabación.');
          break;
        }
        try {
          if (value.numberOfChannels!==2 || value.sampleRate!==48000) throw Error('Formato de audio incompatible');
          firstAudio??=value.timestamp;
          const ms=Math.round((value.timestamp-firstAudio)/1000);
          const options={planeIndex:0,format:'s16'};
          const data=new Uint8Array(value.allocationSize(options));
          value.copyTo(data,options);
          packets.push({id:2,ms,key:true,data});
          if (packets.length>500) throw Error('El vídeo dejó de entregar fotogramas.');
        } finally { value.close(); }
      }
    })().catch(fail);
  };
  // Retain only a flushed encoder. A new take starts with a keyframe,
  // a new Matroska header and a newly bound audio track.
  let reusable=false;
  recorder.rearm=()=>{
    if (!reusable || closed || failure || encoder.state!=='configured') return false;
    reusable=false;
    reader=audioLoop=audioTrack=start=firstAudio=undefined;
    lastKey=-Infinity;
    lastVideo=-1;
    packets=[];
    sentHeader=false;
    return true;
  };
  recorder.stop=(keep=false)=>{
    recorder.state='inactive';
    clearInterval(timer);
    void (async()=>{
      try {
        await reader.cancel();
        await audioLoop;
        await encoder.flush();
        send(true);
        if (failure) throw failure;
        reusable=keep===true;
      } catch(error) { recorder.dispatchEvent(new ErrorEvent('error',{error})); }
      finally { if (!reusable) close(); recorder.dispatchEvent(new Event('stop')); }
    })();
  };
  return recorder;
}

// WebCodecs accepts the clean projector canvas directly. MediaRecorder and
// mixed streaming sessions still consume their own capture surface.
export function directRecordingSource(session, clean) {
  if (!clean || session.mode !== 'record' || session.intro || !session.recorder.requestFrame) return null;
  const {width, height} = session.context.canvas;
  return clean.width === width && clean.height === height ? clean : null;
}
