// Checks what a participant's browser sends after an analysis, against a stand-in for the store (the real
// one is never reached): the joint numbers go first and the clip of the whole analyzed span after them, the
// numbers still go when no clip can be made, a send that fails waits on the device and goes on the next
// visit, leaving the opt-in deletes what was waiting, the clip still comes from a browser that, like iPhone
// Safari, loads no picture for a video off the page, and a visitor who joined under the old terms
// (movement only) still sends the movement only.
//   node tools/share-check.mjs            (uses tests/fixtures; needs ffmpeg and playwright with chromium)
import {createRequire} from 'module';import http from 'http';import fs from 'fs';import path from 'path';import os from 'os';import {execFileSync} from 'child_process';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const types={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm','.mp4':'video/mp4'};
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'sharecheck-'));
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);const f=path.join(root,u==='/'?'index.html':u);
  fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})}).listen(0);
const P=JSON.parse(fs.readFileSync(path.join(root,'tests/fixtures/lj_302cm_side.json'),'utf8'));
const A=typeof P.auto==='string'?JSON.parse(P.auto):P.auto,FR=typeof P.fr==='string'?JSON.parse(P.fr):P.fr;
const DUR=Math.ceil(FR[FR.length-1][0]+1),vid=path.join(tmp,'clip.mp4');
execFileSync('ffmpeg',['-loglevel','error','-y','-f','lavfi','-i',`testsrc2=s=${Math.round(A.vw/2)*2}x${Math.round(A.vh/2)*2}:r=30:d=${DUR}`,'-pix_fmt','yuv420p',vid]);
const fr=FR.map(([tt,pp,ww,u])=>({t:tt,...(u?{bad:1}:{}),p:pp?Array.from({length:pp.length/3},(_,i)=>({x:pp[3*i],y:pp[3*i+1],z:0,visibility:pp[3*i+2]})):null,
  w:ww?Array.from({length:ww.length/4},(_,i)=>({x:ww[4*i],y:ww[4*i+1],z:ww[4*i+2],visibility:ww[4*i+3]})):null}));
const b=await chromium.launch();let bad=0,cases=0;const DAY=864e5;
const JOINED={on:true,age:true,asked:true,at:Date.now()-DAY,v:2};
// like iPhone Safari: a video that is not on the page never says its first picture is there (no 'loadeddata')
const IPHONE=`(()=>{const D=Object.getOwnPropertyDescriptor(HTMLElement.prototype,'onloadeddata');
Object.defineProperty(HTMLElement.prototype,'onloadeddata',{configurable:true,get(){return D.get.call(this)},set(f){D.set.call(this,typeof f==='function'?function(e){if(this.isConnected)return f.call(this,e)}:f)}});
const A=EventTarget.prototype.addEventListener;EventTarget.prototype.addEventListener=function(t,f,o){if(t==='loadeddata'&&this instanceof HTMLMediaElement&&f){const g=f;f=function(e){if(this.isConnected)return typeof g==='function'?g.call(this,e):g.handleEvent(e)}}return A.call(this,t,f,o)}})()`;
const queue=p=>p.evaluate(()=>new Promise(res=>{const q=indexedDB.open('pec-out',1);q.onupgradeneeded=()=>q.result.createObjectStore('q',{keyPath:'key'});
  q.onsuccess=()=>{const db=q.result,r=db.transaction('q','readonly').objectStore('q').getAll();r.onsuccess=()=>{res(r.result.map(x=>({kind:x.kind,n:x.n,blob:!!x.blob})));db.close()}};q.onerror=()=>res(null)}));
const sentCodes=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('pec.sent')||'[]'));
// one context = one device; mode: 'ok' answers like the store, 'down' as if there were no signal
async function device(saved,init){
  const ctx=await b.newContext({serviceWorkers:'block',viewport:{width:390,height:844}});
  const S={posts:[],mode:'ok',ctx};
  await ctx.route(/script\.google(usercontent)?\.com/,r=>{
    if(S.mode==='down')return r.abort('internetdisconnected');
    const q=JSON.parse(r.request().postData()||'{}');S.posts.push(q);
    r.fulfill({status:200,headers:{'access-control-allow-origin':'*','content-type':'application/json'},body:JSON.stringify({ok:true,id:q.id})});
  });
  await ctx.addInitScript(([s,init])=>{window.__shareTest=true;if(s&&!localStorage.getItem('pec.share'))localStorage.setItem('pec.share',s);if(init)eval(init)},[saved?JSON.stringify(saved):'',init||'']);
  return S;
}
async function open(S){
  const p=await S.ctx.newPage();p.on('pageerror',e=>console.log('  page error:',e.message));
  await p.goto(`http://localhost:${srv.address().port}/#debug`);
  await p.waitForFunction(()=>/준비 완료/.test(document.getElementById('st').textContent),null,{timeout:120000});
  return p;
}
async function analyze(p){
  await p.click(`#evs button[data-ev="${P.ev}"]`);await p.setInputFiles('#file',vid);
  await p.waitForFunction(()=>!document.getElementById('go').disabled,null,{timeout:60000});
  return p.evaluate(([fr,e,f])=>window.__inject(fr,e,f),[fr,P.ev,P.fps]);
}
const until=async(f,ms=60000)=>{const end=Date.now()+ms;while(Date.now()<end){if(await f())return true;await new Promise(r=>setTimeout(r,250))}return false};
const magic=b64=>{const x=Buffer.from(b64.slice(0,24),'base64');return x.subarray(0,4).toString('hex')==='1a45dfa3'?'webm':x.subarray(4,8).toString()==='ftyp'?'mp4':'?'};
async function check(name,fn){
  cases++;const miss=[];
  try{await fn(miss)}catch(e){miss.push('오류: '+e.message)}
  console.log(`# ${name}: ${miss.length?'틀림: '+miss.join(' / '):'통과'}`);if(miss.length)bad++;
}
await check('참여자 분석 → 관절 숫자 먼저, 그다음 분석한 구간 전체 영상',async miss=>{
  const S=await device(JOINED),p=await open(S);await analyze(p);
  if(!await until(()=>S.posts.length>=2))miss.push(`보낸 것이 ${S.posts.length}개예요 (2개여야 해요)`);
  const [d,c]=S.posts;
  if(!(d?.action==='fb'&&d.kind==='auto'))miss.push('처음 보낸 것이 관절 숫자가 아니에요: '+d?.action+'/'+d?.kind);
  if(!(d?.agree&&d.age14&&d.fr?.length>10&&d.clip===true))miss.push('관절 숫자 내용이 이상해요');
  if(c?.action!=='clip')miss.push('두 번째로 영상을 보내지 않았어요');
  else{
    if(!(c.t0<=.3&&c.t1>=DUR-.4))miss.push(`영상이 분석한 구간 전체가 아니에요 (${c.t0}~${c.t1}초, 영상 ${DUR}초)`);
    if(magic(c.b64)!==c.mime.split('/')[1])miss.push(`영상 형식이 ${c.mime}이라는데 내용은 ${magic(c.b64)}예요`);
    if(Math.min(c.cw,c.ch)>480)miss.push(`영상이 480픽셀보다 커요 (${c.cw}x${c.ch})`);
    if(Buffer.from(c.b64,'base64').length>7.5e6)miss.push('영상이 너무 커요');
    if(c.id!==d.id||c.h!==d.h)miss.push('영상과 관절 숫자의 분석 번호나 삭제 코드가 달라요');
  }
  if(!await until(async()=>/분석 개선용 데이터와 영상을 보냈어요\.$/.test(await p.textContent('#st')),5000))miss.push('보냈다는 안내가 없어요: '+(await p.textContent('#st')).slice(-40));
  const sc=await sentCodes(p);if(!(sc[0]?.doc&&sc[0]?.clip&&sc[0]?.code))miss.push('삭제 코드가 저장되지 않았어요: '+JSON.stringify(sc[0]));
  if((await queue(p))?.length)miss.push('보낸 뒤에도 기기에 남아 있어요');
  // 「고친 내용 보내기」: the fixes go, the clip is not sent twice
  await p.fill('#fbMemo','착지가 늦어요');await p.click('#fbSend');
  await until(()=>S.posts.length>=3,15000);await p.waitForTimeout(1000);
  const f=S.posts[2];if(!(f?.action==='fb'&&f.kind==='fix'&&f.id===d.id))miss.push('고친 내용이 가지 않았어요');
  if(S.posts.filter(x=>x.action==='clip').length!==1)miss.push('영상을 두 번 보냈어요');
  await S.ctx.close();
});
await check('영상을 만들 수 없는 브라우저 → 관절 숫자는 그대로 가요',async miss=>{
  const S=await device(JOINED,"window.MediaRecorder=function(){throw new Error('no recorder')};MediaRecorder.isTypeSupported=()=>true"),p=await open(S);await analyze(p);
  if(!await until(()=>S.posts.length>=1,20000)){miss.push('아무것도 보내지 않았어요');await S.ctx.close();return}
  await p.waitForTimeout(3000);
  if(!(S.posts[0].action==='fb'&&S.posts[0].kind==='auto'))miss.push('관절 숫자가 가지 않았어요');
  if(S.posts.some(x=>x.action==='clip'))miss.push('영상이 갔어요 (만들 수 없어야 해요)');
  if(!/분석 개선용 데이터를 보냈어요\.$/.test(await p.textContent('#st')))miss.push('보냈다는 안내가 없어요');
  await S.ctx.close();
});
await check('아이폰처럼 화면 밖 영상의 첫 장면을 미리 불러오지 않는 브라우저 → 영상까지 가요',async miss=>{
  const S=await device(JOINED,IPHONE),p=await open(S);await analyze(p);
  if(!await until(()=>S.posts.length>=2,40000))miss.push(`보낸 것이 ${S.posts.length}개예요 (관절 숫자와 영상, 2개여야 해요)`);
  if(!S.posts.some(x=>x.action==='clip'))miss.push('영상이 가지 않았어요');
  await S.ctx.close();
});
await check('신호가 없을 때 → 기기에 두었다가 다음에 열 때 보내요',async miss=>{
  const S=await device(JOINED);S.mode='down';let p=await open(S);await analyze(p);
  if(!await until(async()=>(await queue(p))?.length===2,60000)){miss.push('못 보낸 것이 기기에 남지 않았어요: '+JSON.stringify(await queue(p)));await S.ctx.close();return}
  const q=await queue(p);if(!q.some(x=>x.kind==='clip'&&x.blob)||!q.some(x=>x.kind==='auto'))miss.push('남은 것이 이상해요: '+JSON.stringify(q));
  await p.close();S.mode='ok';p=await open(S);
  if(!await until(()=>S.posts.length>=2,20000))miss.push(`다시 열었는데 ${S.posts.length}개만 보냈어요`);
  if(!S.posts.some(x=>x.action==='clip')||!S.posts.some(x=>x.action==='fb'))miss.push('다시 보낸 것에 영상이나 관절 숫자가 빠졌어요');
  if(!await until(async()=>(await queue(p))?.length===0,5000))miss.push('보낸 뒤에도 기기에 남아 있어요');
  const sc=await sentCodes(p);if(!(sc[0]?.doc&&sc[0]?.clip))miss.push('다시 보낸 것의 삭제 코드가 저장되지 않았어요');
  await S.ctx.close();
});
await check('참여를 그만두면 → 기다리던 것도 지우고 보내지 않아요',async miss=>{
  const S=await device(JOINED);S.mode='down';let p=await open(S);await analyze(p);
  if(!await until(async()=>(await queue(p))?.length===2,60000)){miss.push('못 보낸 것이 기기에 남지 않았어요');await S.ctx.close();return}
  await p.click('#joinChg');await p.click('#joinNo');
  if(!await until(async()=>(await queue(p))?.length===0,5000))miss.push('참여를 그만뒀는데 기기에 남아 있어요');
  await p.close();S.mode='ok';p=await open(S);await p.waitForTimeout(7000);
  if(S.posts.length)miss.push(`그만뒀는데 ${S.posts.length}개를 보냈어요`);
  await S.ctx.close();
});
await check('예전 조건(동작 구간만)으로 참여한 사람 → 1월 19일 전까지는 동작 구간만',async miss=>{
  const S=await device({on:true,age:true,asked:true,at:Date.now()-3*DAY}),p=await open(S);const r=await analyze(p);
  if(!/1월 19일부터/.test(await p.textContent('#joinS')))miss.push('바뀐다는 안내가 없어요');
  if(!await until(()=>S.posts.some(x=>x.action==='clip'))){miss.push('영상을 보내지 않았어요');await S.ctx.close();return}
  const c=S.posts.find(x=>x.action==='clip'),ks=r.keys.map(k=>k[1]),k0=Math.min(...ks),k1=Math.max(...ks);
  if(!(Math.abs(c.t0-(k0-.5))<.3&&c.t1<=Math.min(k1+.5,k0-.5+8)+.05&&c.t1-c.t0<=8.05))miss.push(`동작 구간(${(k0-.5).toFixed(2)}~${(k1+.5).toFixed(2)}초)이 아니에요: ${c.t0}~${c.t1}초`);
  await S.ctx.close();
});
console.log(`\n요약: ${cases}개 중 ${bad}개 실패`);
await b.close();srv.close();fs.rmSync(tmp,{recursive:true,force:true});process.exit(bad?1:0);
