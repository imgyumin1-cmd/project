// Makes the clip a participant sends (index.html fastClip) from the video file itself, beside the page: every
// frame of t0..t1 is read, cut to the picture without black bars, shrunk and written into a small MP4 without
// sound. Nothing has to play, so it takes a fraction of the video's length, keeps each frame's own time, and
// works where a browser refuses to play a video by itself (an iPhone saving battery).
// No tags are copied: place, phone model and title stay in the original file.
//
// Source of lib/clip-worker.js. Build it again after a change here, and raise the ?v= in fastClip, because
// phones keep the copy they have (sw.js):
//   npm i --no-save mediabunny@1.66.8 esbuild && node tools/clip-worker.build.mjs
import {Input,Output,BlobSource,BufferTarget,Mp4OutputFormat,MP4,QTFF,WEBM,MATROSKA,VideoSampleSink,CanvasSource,getFirstEncodableVideoCodec} from 'mediabunny';
// o: file, C (the part to keep, in the page's video pixels), vw, vh (the page's video size), cw, ch (the clip's
// size), t0, t1, fps, max (most frames a second, 0: all), bps
async function make(o){
  const T=performance.now(),tr=await new Input({source:new BlobSource(o.file),formats:[MP4,QTFF,WEBM,MATROSKA]}).getPrimaryVideoTrack();
  if(!tr)throw new Error('no picture track');
  if(!await tr.canDecode())throw new Error('cannot read '+tr.codec);
  // turned the way the page shows it; a different shape means the page and this file reader disagree
  const sx=await tr.getDisplayWidth()/o.vw,sy=await tr.getDisplayHeight()/o.vh;
  if(!(Math.abs(sx/sy-1)<.02))throw new Error('shape');
  const codec=await getFirstEncodableVideoCodec(['avc','vp9','vp8'],{width:o.cw,height:o.ch,bitrate:o.bps});
  if(!codec)throw new Error('cannot write');
  const cv=new OffscreenCanvas(o.cw,o.ch),cx=cv.getContext('2d',{alpha:false});
  const out=new Output({format:new Mp4OutputFormat({fastStart:'in-memory'}),target:new BufferTarget()}),src=new CanvasSource(cv,{codec,bitrate:o.bps,keyFrameInterval:2});
  out.addVideoTrack(src);await out.start();
  let a=null,b=0,n=0,next=-1,said=T;
  for await(const s of new VideoSampleSink(tr).samples(o.t0,o.t1)){
    const t=s.timestamp,d=s.duration||1/o.fps;
    if(t<o.t0-5e-4||t<next-5e-4){s.close();continue}
    if(a==null)a=t;b=t+d;if(o.max)next=next<0?t+1/o.max:Math.max(next+1/o.max,t+.5/o.max);
    s.draw(cx,o.C.x*sx,o.C.y*sy,o.C.w*sx,o.C.h*sy,0,0,o.cw,o.ch);s.close();
    await src.add(t-a,d);n++;
    if(performance.now()-said>200){said=performance.now();postMessage({p:(t-o.t0)/(o.t1-o.t0)})}
  }
  if(!n)throw new Error('no frames');
  await out.finalize();
  return {buf:out.target.buffer,t0:a,t1:Math.min(o.t1,b),n,codec,ms:Math.round(performance.now()-T)};
}
onmessage=e=>make(e.data).then(r=>postMessage(r,[r.buf]),x=>postMessage({err:String(x?.message||x)}));
postMessage({up:1});
