// Checks that an analysis looks at the same frames and gives the same answer however fast the phone is
// and however often it runs, and that the frame rate comes from the file itself.
//  - One made-up clip (a white box that crouches, jumps flat and lands) is analysed on a fast phone, on a
//    slow one (slow first answers, slow close-ups) and again on the same page. Every run must step to
//    the same frames, make the same close-ups (turned ones included) and end with the same result. The
//    pose engine is a stand-in that finds the box in the picture, so no real person is needed.
//  - fileFps reads 25, 30, 60 and 29.97 frames a second from MP4 and MOV files (index at the end or at
//    the start), and says 0 for a WebM and for a clip whose timeline is stretched on playback, so the
//    rate measured while playing is used there.
//   node tools/plan-check.mjs            (needs ffmpeg and playwright with chromium)
import {createRequire} from 'module';import http from 'http';import fs from 'fs';import path from 'path';import os from 'os';import {execFileSync} from 'child_process';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const src=fs.readFileSync(path.join(root,'index.html'),'utf8');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'plancheck-'));
let bad=0,cases=0;
const check=(name,ok,msg)=>{cases++;if(ok)console.log(`  통과: ${name}`);else{bad++;console.log(`  틀림: ${name}: ${msg}`)}};
const ff=(...a)=>execFileSync('ffmpeg',['-loglevel','error','-y',...a]);

// ---------- the frame rate from the file ----------
const m=src.match(/\nasync function fileFps\(file\)\{[\s\S]*?\n\}\n/);
if(!m){console.log('index.html에 fileFps가 없어요');process.exit(1)}
const fileFps=(dur)=>new Function('v',`${m[0]};return fileFps`)({duration:dur});
const FILES=[
  ['25장 MP4 (목차가 끝에)','a25.mp4',['-f','lavfi','-i','testsrc2=s=320x240:r=25:d=2','-c:v','libx264','-pix_fmt','yuv420p'],25],
  ['30장 MP4 (목차가 앞에)','a30.mp4',['-f','lavfi','-i','testsrc2=s=320x240:r=30:d=2','-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart'],30],
  ['60장 MP4','a60.mp4',['-f','lavfi','-i','testsrc2=s=320x240:r=60:d=2','-c:v','libx264','-pix_fmt','yuv420p'],60],
  ['29.97장 MOV','a2997.mov',['-f','lavfi','-i','testsrc2=s=320x240:r=30000/1001:d=2','-c:v','libx264','-pix_fmt','yuv420p'],30000/1001],
  ['WebM은 0 (재서 써요)','a.webm',['-f','lavfi','-i','testsrc2=s=320x240:r=30:d=2','-c:v','libvpx'],0],
];
for(const [name,f,args,want] of FILES){
  const p=path.join(tmp,f);ff(...args,p);
  const got=await fileFps(2)(new Blob([fs.readFileSync(p)]));
  check(`영상 파일에서 초당 장면 수 읽기: ${name}`,Math.abs(got-want)<.01,`${got} (맞는 값 ${want})`);
}
{const got=await fileFps(8)(new Blob([fs.readFileSync(path.join(tmp,'a30.mp4'))]));
 check('재생할 때 늘어나는 슬로모션 영상은 0 (재서 써요)',got===0,`${got}`);}

// ---------- the same frames on every phone and every run ----------
// 6 s, 30 frames a second: a white box stands, flies flat from 3.0 to 3.5 s and lands further on
// (two boxes laid over a grey picture: drawbox cannot move with time, overlay can)
const vid=path.join(tmp,'jump.mp4'),X='if(lt(t,3),150,if(lt(t,3.5),150+(t-3)*400,350))',lift='120*sin((t-3)*PI*2)';
ff('-f','lavfi','-i','color=c=0x202020:s=640x360:r=30:d=6','-f','lavfi','-i','color=c=white:s=40x120:r=30:d=6','-f','lavfi','-i','color=c=white:s=110x45:r=30:d=6',
  '-filter_complex',`[0][1]overlay=x='${X}':y='180-if(between(t,3,3.5),${lift},0)':enable='not(between(t,3.05,3.45))'[a];[a][2]overlay=x='${X}':y='255-${lift}':enable='between(t,3.05,3.45)'`,
  '-c:v','libx264','-pix_fmt','yuv420p',vid);
// the stand-in pose engine: the white box becomes a body, upright or lying flat as the box is
const STUB=`
const W=window;W.__det={video:0,image:0};
const busy=ms=>{const t=performance.now();while(performance.now()-t<ms){}};
function box(cv){const w=cv.width,h=cv.height,d=cv.getContext('2d').getImageData(0,0,w,h).data;let x0=w,y0=h,x1=-1,y1=-1,n=0;
  for(let y=0;y<h;y+=2)for(let x=0;x<w;x+=2){const i=(y*w+x)*4;if(d[i]>200&&d[i+1]>200&&d[i+2]>200){n++;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}}
  return n>12?{x0:x0/w,y0:y0/h,x1:x1/w,y1:y1/h}:null}
const S=[.05,.03,.03,.03,.03,.03,.03,.04,.04,.07,.07,.2,.2,.35,.35,.5,.5,.52,.52,.52,.52,.51,.51,.55,.55,.75,.75,.95,.95,.97,.97,.98,.98];
const O=[0,-.05,-.05,-.05,.05,.05,.05,-.1,.1,-.03,.03,-.25,.25,-.3,.3,-.3,.3,-.32,.32,-.32,.32,-.3,.3,-.15,.15,-.15,.15,-.15,.15,-.17,.17,-.1,.1];
function answer(cv){const b=box(cv);if(!b)return {landmarks:[],worldLandmarks:[]};
  const up=(b.y1-b.y0)*cv.height>=(b.x1-b.x0)*cv.width;
  const at=(s,o)=>up?{x:(b.x0+b.x1)/2+o*(b.x1-b.x0),y:b.y0+s*(b.y1-b.y0)}:{x:b.x1-s*(b.x1-b.x0),y:(b.y0+b.y1)/2+o*(b.y1-b.y0)};
  const p=S.map((s,j)=>({...at(s,O[j]),z:0,visibility:.95}));
  const hx=(p[23].x+p[24].x)/2,hy=(p[23].y+p[24].y)/2;
  return {landmarks:[p],worldLandmarks:[p.map(q=>({x:(q.x-hx)*2,y:(q.y-hy)*2,z:0,visibility:.95}))]}}
export class PoseLandmarker{
  static async createFromOptions(fs,o){const L=new PoseLandmarker();L.mode=o.runningMode;return L}
  detectForVideo(cv,ts){W.__det.video++;if(W.__det.video<=4)busy(W.__slowWarm||0);return answer(cv)}
  detect(cv){W.__det.image++;busy(W.__slowImg||0);return answer(cv)}
  async setOptions(){} close(){}
}`;
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);
  if(u==='/vision_bundle.mjs'){r.writeHead(200,{'content-type':'text/javascript'});r.end(STUB);return}
  if(u==='/pose.task'){r.writeHead(200,{'content-type':'application/octet-stream'});r.end(Buffer.alloc(64));return}
  const f=path.join(root,u==='/'?'index.html':u);
  fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':{'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript'}[path.extname(f)]||'application/octet-stream'});r.end(d)})}).listen(0);
// every place the analysed video is sent to
const SEEKS=`(()=>{const D=Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype,'currentTime');
  Object.defineProperty(HTMLMediaElement.prototype,'currentTime',{configurable:true,get(){return D.get.call(this)},set(t){if(this.id==='vid'&&window.__seeks)window.__seeks.push(Math.round(t*1e4)/1e4);D.set.call(this,t)}})})()`;
const b=await chromium.launch();
async function analyse(p){
  await p.evaluate(()=>{window.__seeks=[];window.__det.video=window.__det.image=0;window.__pec=null;document.getElementById('st').textContent=''});
  const t0=Date.now();await p.click('#go');
  await p.waitForFunction(()=>/분석 완료|못했|찾지|문제|짧아/.test(document.getElementById('st').textContent),null,{timeout:600000});
  const r=await p.evaluate(()=>({st:document.getElementById('st').textContent,seeks:window.__seeks.slice(),det:{...window.__det},
    keys:window.__pec?window.__pec.keys.map(k=>[k.n,+window.__pec.fr[k.i].t.toFixed(3)]):null,main:window.__pec?.main?.val??null}));
  r.secs=(Date.now()-t0)/1000;return r;
}
async function phone(slow){
  const ctx=await b.newContext({serviceWorkers:'block',viewport:{width:390,height:844}});
  await ctx.addInitScript(([s,w,i])=>{eval(s);window.__slowWarm=w;window.__slowImg=i},[SEEKS,slow?1500:0,slow?450:0]);
  const p=await ctx.newPage();p.on('pageerror',e=>console.log('  페이지 오류:',e.message));
  await p.goto(`http://localhost:${srv.address().port}/#debug`);
  await p.waitForFunction(()=>/준비 완료/.test(document.getElementById('st').textContent),null,{timeout:60000});
  await p.click('#evs button[data-ev="lj"]');await p.fill('#rec','250');await p.selectOption('#sex','남');await p.fill('#ht','172');await p.setInputFiles('#file',vid);
  await p.waitForFunction(()=>!document.getElementById('go').disabled,null,{timeout:60000});
  return {ctx,p};
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const say=r=>`장면 ${r.seeks.length}번 이동, 자세 찾기 ${r.det.video}번, 확대 ${r.det.image}번, ${r.secs.toFixed(0)}초: ${r.st.slice(0,50)}`;
const F=await phone(false),fast=await analyse(F.p);console.log('  빠른 폰:',say(fast));
const again=await analyse(F.p);console.log('  같은 페이지 다시:',say(again));
const S2=await phone(true),slow=await analyse(S2.p);console.log('  느린 폰:',say(slow));
check('분석이 끝까지 가서 확대해서 다시 보기까지 해요',fast.det.image>0&&fast.seeks.length>100,say(fast));
check('확대해서 볼 때 누운 몸은 돌려서도 봐요',fast.det.image>new Set(fast.seeks).size/2,`확대 ${fast.det.image}번`);
for(const [name,r] of [['느린 폰',slow],['같은 페이지에서 다시',again]]){
  check(`${name}: 같은 장면들을 같은 순서로 봐요`,same(r.seeks,fast.seeks),`장면 ${r.seeks.length}번 (빠른 폰 ${fast.seeks.length}번), 처음 다른 곳: ${r.seeks.findIndex((t,i)=>t!==fast.seeks[i])}`);
  check(`${name}: 확대해서 다시 보는 횟수가 같아요`,r.det.image===fast.det.image&&r.det.video===fast.det.video,`자세 찾기 ${r.det.video}/${fast.det.video}, 확대 ${r.det.image}/${fast.det.image}`);
  check(`${name}: 결과가 같아요`,r.st.replace(/\d+장을 분석/,'')===fast.st.replace(/\d+장을 분석/,'')&&same(r.keys,fast.keys)&&r.main===fast.main,`${r.st} / ${fast.st}`);
}
await b.close();srv.close();fs.rmSync(tmp,{recursive:true,force:true});
console.log(`\n요약: ${cases}개 중 ${bad}개 실패`);
process.exit(bad?1:0);
