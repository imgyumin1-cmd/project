// Checks the throws filmed from far away. In the whole picture, shown to the pose engine at 640 px, a
// thrower at the far end of a gym is a few dots who seems to stand still, while a coach near the camera is
// big and clear. When nobody throws there, the page must zoom in on the small people by itself (as if
// tapped), find the throw and coach that person. When nobody throws there either, it must say so and coach
// nobody. The pose engine is a stand-in: the throw kept in tests/fixtures, made small.
//   node tools/zoom-check.mjs            (needs ffmpeg and playwright with chromium)
import {createRequire} from 'module';import http from 'http';import fs from 'fs';import path from 'path';import os from 'os';import {execFileSync} from 'child_process';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'zoomcheck-')),blank=d=>{const f=path.join(tmp,`blank${d}.mp4`);execFileSync('ffmpeg',['-loglevel','error','-y','-f','lavfi','-i',`color=c=gray:s=1280x720:r=30:d=${d}`,'-g','5','-pix_fmt','yuv420p',f]);return f};
// one long enough to be skimmed first, one short enough to be looked at frame by frame at once
const LONG=blank(5),SHORT=blank(4.4);
const STUB=`
const R=await (await fetch('/tests/fixtures/mb_side_recheck.json')).json(),FR=typeof R.fr==='string'?JSON.parse(R.fr):R.fr;
const pts=(a,n)=>Array.from({length:a.length/n},(_,i)=>n===3?{x:a[3*i],y:a[3*i+1],z:0,visibility:a[3*i+2]}:{x:a[4*i],y:a[4*i+1],z:a[4*i+2],visibility:a[4*i+3]});
const ok=FR.filter(f=>f[1]&&f[2]).map(f=>({t:f[0],p:pts(f[1],3),w:pts(f[2],4)}));
const small=p=>p.map(q=>({...q,x:.7+(q.x-.75)*.24,y:.62+(q.y-.97)*.24})),beside=p=>p.map(q=>({...q,x:q.x-.6}));
// where the page zooms in: round the hips of the small person, who stands still in the whole picture
const still=small(ok[0].p),hx=(still[23].x+still[24].x)/2,hy=(still[23].y+still[24].y)/2,w=.62*720/1280,h=.62;
const X=Math.max(0,Math.min(1-w,hx-w/2)),Y=Math.max(0,Math.min(1-h,hy-h/2));
export class PoseLandmarker{
  static async createFromOptions(fs,o){return new PoseLandmarker()}
  detectForVideo(cv){
    if(cv.width/cv.height>1.5){window.__whole=(window.__whole||0)+1;return {landmarks:[beside(ok[0].p),still],worldLandmarks:[ok[0].w,ok[0].w]}}
    window.__close=(window.__close||0)+1;const t=document.getElementById('vid').currentTime;
    const f=window.__nobody?ok[0]:ok.reduce((a,b)=>Math.abs(b.t-t)<Math.abs(a.t-t)?b:a);
    return {landmarks:[small(f.p).map(q=>({...q,x:(q.x-X)/w,y:(q.y-Y)/h}))],worldLandmarks:[f.w]}}
  detect(){return {landmarks:[],worldLandmarks:[]}}
  async setOptions(){} close(){}
}`;
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);
  if(u==='/vision_bundle.mjs'){r.writeHead(200,{'content-type':'text/javascript'});r.end(STUB);return}
  if(u==='/pose.task'){r.writeHead(200,{'content-type':'application/octet-stream'});r.end(Buffer.alloc(64));return}
  const f=path.join(root,u==='/'?'index.html':u);
  fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':{'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.json':'application/json'}[path.extname(f)]||'application/octet-stream'});r.end(d)})}).listen(0);
const b=await chromium.launch();let bad=0,cases=0;
const check=(name,ok,msg)=>{cases++;if(ok)console.log(`  통과: ${name}`);else{bad++;console.log(`  틀림: ${name}: ${msg}`)}};
async function look(vid,nobody){
  const p=await (await b.newContext({serviceWorkers:'block',viewport:{width:390,height:844}})).newPage();p.on('pageerror',e=>console.log('  페이지 오류:',e.message));
  await p.addInitScript(n=>{window.__nobody=n},nobody);
  await p.goto(`http://localhost:${srv.address().port}/#debug`);
  await p.waitForFunction(()=>/준비 완료/.test(document.getElementById('st').textContent),null,{timeout:60000});
  await p.click('#evs button[data-ev="mb"]');await p.fill('#rec','10');await p.selectOption('#sex','남');await p.fill('#ht','172');await p.setInputFiles('#file',vid);
  await p.waitForFunction(()=>!document.getElementById('go').disabled,null,{timeout:60000});
  const run=async()=>{
    await p.evaluate(()=>{window.__whole=window.__close=0;window.__pec=null;document.getElementById('st').textContent=''});await p.click('#go');
    await p.waitForFunction(()=>/분석 완료|못했|찾지|문제|짧아/.test(document.getElementById('st').textContent),null,{timeout:240000});
    return p.evaluate(()=>{const d=window.__pec,k=d?.keys?.find(k=>/놓는/.test(k.n));return {st:document.getElementById('st').textContent,whole:window.__whole,close:window.__close,
      pick:document.getElementById('pick').getAttribute('aria-pressed'),res:document.body.classList.contains('has-res'),rel:k?d.fr[k.i].t:null,x:k?d.fr[k.i].p[23].x:null,keys:d?.keys?.map(k=>[k.n,+d.fr[k.i].t.toFixed(3)])}})};
  const out=[await run()];if(!nobody&&vid===LONG)out.push(await run());return out;
}
const [[a,again],[n],[q]]=await Promise.all([look(LONG,false),look(LONG,true),look(SHORT,false)]);
check('화면 전체에서 던지는 사람이 없으면 작게 나온 사람을 확대해서 던지기를 찾아요',/분석 완료/.test(a.st)&&a.whole>0&&a.close>0,`${a.st} (전체 ${a.whole}번, 확대 ${a.close}번)`);
check('옆에 크게 나온 사람이 아니라 던진 사람을 분석해요',a.x>.5,`가로 위치 ${a.x}`);
check('공 놓는 순간이 맞아요 (3.68초)',Math.abs(a.rel-3.683)<.07,`${a.rel}`);
check('확대한 사람이 화면에 "선수 지정됨"으로 보여요',a.pick==='true',a.pick);
check('같은 영상을 다시 분석하면 바로 그 사람만 보고 결과가 같아요',again.whole===0&&JSON.stringify(again.keys)===JSON.stringify(a.keys),`전체 ${again.whole}번, ${JSON.stringify(again.keys)} / ${JSON.stringify(a.keys)}`);
check('짧은 영상에서도 확대해서 찾아요',/분석 완료/.test(q.st)&&q.x>.5&&Math.abs(q.rel-3.683)<.07,`${q.st} ${q.rel}`);
check('아무도 던지지 않으면 결과를 지어내지 않고 알려요',/던지는 동작을 찾지 못했어요/.test(n.st)&&!n.res,`${n.st} (결과 화면 ${n.res})`);
check('못 찾으면 선수 지정을 도로 풀어요',n.pick==='false',n.pick);
await b.close();srv.close();fs.rmSync(tmp,{recursive:true,force:true});
console.log(`\n요약: ${cases}개 중 ${bad}개 실패`);process.exit(bad?1:0);
