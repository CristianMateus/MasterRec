import { createCameraEncoder } from './camera-frames.mjs';
import { header } from './local-recorder.mjs';

// A known-length Cluster containing one timestamp and one SimpleBlock.
// Copy the encoder output once, directly into the HTTP payload.
export function videoPacket(chunk, frame) {
  const data=new Uint8Array(23+chunk.byteLength);
  const view=new DataView(data.buffer);
  view.setUint32(0,0x1f43b675);
  view.setUint32(4,0x10000000+data.length-8);
  view.setUint16(8,0xe784);
  view.setUint32(10,Math.round(frame*1000/30));
  data[14]=0xa3;
  view.setUint32(15,0x10000000+chunk.byteLength+4);
  data[19]=0x81;
  data[22]=chunk.type==='key'?128:0;
  chunk.copyTo(data.subarray(23));
  return data;
}

// The native window consumes one Matroska cluster per frame. Skip work before
// encoding under backpressure, never discard an encoded reference frame.
export async function startGpuWindow({projector, request, current, ready, fail}) {
  const id = crypto.randomUUID();
  const canvas = projector.context.canvas;
  const width = canvas.width;
  let encoder, sequence=0, sending=false, opened=false, prefix;
  const queue=[];
  const stop = () => void request('gpu-frame?id='+id+'&stop=1','POST',{}).catch(()=>{});
  projector.dispose=()=>{
    encoder?.close();
    if (opened) stop();
  };
  projector.encode=()=>{
    try {
      if (queue.length<5 && (projector.ready || frame<6 || performance.now()-lastWarmup>250)) encoder?.encode(canvas);
    }
    catch (error) { queueMicrotask(()=>fail(error)); }
  };
  let frame=0, lastWarmup=0;
  function send(chunk,meta) {
    if (!current()) return;
    lastWarmup=performance.now();
    if (!frame && !meta?.decoderConfig?.description) return fail(Error('Falta la configuración H.264.'));
    if (!frame) prefix=header(width,canvas.height,meta.decoderConfig.description,false).arrayBuffer();
    queue.push(videoPacket(chunk,frame++));
    if (!sending) void drain().catch(fail);
  }
  async function drain() {
    sending=true;
    while (queue.length && current()) {
      // Send all complete frames accumulated during a slow write in one trip.
      // A backlog never costs an extra round trip per delayed frame.
      const init=prefix ? new Uint8Array(await prefix) : null;
      prefix=null;
      if (!current()) return;
      const packets=queue.splice(0);
      let data=packets[0];
      if (init || packets.length>1) {
        let offset=init?.length??0;
        data=new Uint8Array(packets.reduce((sum,p)=>sum+p.length,offset));
        if (init) data.set(init);
        for (const p of packets) { data.set(p,offset); offset+=p.length; }
      }
      const result=await request('gpu-frame?id='+id+'&seq='+sequence++,'POST',data);
      if (!current()) return;
      projector.paints+=packets.length;
      projector.measurable=result.measurable;
      if (result.ready && !projector.ready) ready();
    }
    sending=false;
  }
  const create = await createCameraEncoder(width);
  if (!current()) return;
  if (!create) throw Error('H.264 por hardware no disponible.');
  await request('gpu-window','POST',{id,width});
  opened=true;
  if (!current()) return stop();
  encoder=create(send,fail);
}
