// Checks what a participant's browser sends after an analysis, against a stand-in for the store (the real one
// is never reached): the joint numbers go first and the clip of the whole analyzed span after them, the
// numbers still go when no clip can be made, a send that fails waits on the device and goes on the next
// visit, leaving the opt-in or deleting the analysis from the library deletes what was waiting and cuts off
// what was on its way, and a visitor who joined under the old terms (movement only) still sends the movement
// only. The clip has every frame of the video at its own time and nothing else from the file (sound, place,
// phone). A visitor who closes the page right after the result, or opens another video, does not take the
// clip along: it is made on the next visit from the library, unless the visitor left the opt-in or deleted
// that analysis meanwhile. Without the quick clip maker (lib/clip-worker.js) the recorder does it, also in a
// browser that, like iPhone Safari, loads no picture for a video off the page. From 2027-01-03 each new
// analysis is counted, with nothing but whether it takes part, and not on a device where that is switched
// off. From the same day an analysis without a result is sent too, only by those who joined under the terms
// that say so.
//   node tools/share-check.mjs [n/m]      (uses tests/fixtures; needs ffmpeg and playwright with chromium;
//                                          n/m: only the n-th of m parts, to run the parts side by side)
import {createRequire} from 'module';import http from 'http';import fs from 'fs';import path from 'path';import os from 'os';import {execFileSync} from 'child_process';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const types={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm','.mp4':'video/mp4'};
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'sharecheck-'));
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);const f=path.join(root,u==='/'?'index.html':u);
  fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})}).listen(0);
const P=JSON.parse(fs.readFileSync(path.join(root,'tests/fixtures/lj_302cm_side.json'),'utf8'));
const A=typeof P.auto==='string'?JSON.parse(P.auto):P.auto,FR=typeof P.fr==='string'?JSON.parse(P.fr):P.fr;
const DUR=Math.ceil(FR[FR.length-1][0]+1),vid=path.join(tmp,'clip.mp4');
// a phone's video: with sound, the place and the phone's name in the file
execFileSync('ffmpeg',['-loglevel','error','-y','-f','lavfi','-i',`testsrc2=s=${Math.round(A.vw/2)*2}x${Math.round(A.vh/2)*2}:r=30:d=${DUR}`,'-f','lavfi','-i',`sine=440:d=${DUR}`,'-pix_fmt','yuv420p','-shortest',
  '-metadata','location=+37.5665+126.9780/','-metadata','com.apple.quicktime.model=iPhone 15','-movflags','use_metadata_tags',vid]);
const vid2=path.join(tmp,'other.mp4');execFileSync('ffmpeg',['-loglevel','error','-y','-f','lavfi','-i','color=c=gray:s=640x360:r=30:d=2','-pix_fmt','yuv420p',vid2]);
const fr=FR.map(([tt,pp,ww,u])=>({t:tt,...(u?{bad:1}:{}),p:pp?Array.from({length:pp.length/3},(_,i)=>({x:pp[3*i],y:pp[3*i+1],z:0,visibility:pp[3*i+2]})):null,
  w:ww?Array.from({length:ww.length/4},(_,i)=>({x:ww[4*i],y:ww[4*i+1],z:ww[4*i+2],visibility:ww[4*i+3]})):null}));
const b=await chromium.launch();let bad=0,cases=0;const DAY=864e5;
const JOINED={on:true,age:true,asked:true,at:Date.now()-DAY,v:3};
// like iPhone Safari: a video that is not on the page never says its first picture is there (no 'loadeddata')
const IPHONE=`(()=>{const D=Object.getOwnPropertyDescriptor(HTMLElement.prototype,'onloadeddata');
Object.defineProperty(HTMLElement.prototype,'onloadeddata',{configurable:true,get(){return D.get.call(this)},set(f){D.set.call(this,typeof f==='function'?function(e){if(this.isConnected)return f.call(this,e)}:f)}});
const A=EventTarget.prototype.addEventListener;EventTarget.prototype.addEventListener=function(t,f,o){if(t==='loadeddata'&&this instanceof HTMLMediaElement&&f){const g=f;f=function(e){if(this.isConnected)return typeof g==='function'?g.call(this,e):g.handleEvent(e)}}return A.call(this,t,f,o)}})()`;
// no quick clip maker, so the recorder has to do it
const SLOW='delete window.VideoEncoder;';
const queue=p=>p.evaluate(()=>new Promise(res=>{const q=indexedDB.open('pec-out',1);q.onupgradeneeded=()=>q.result.createObjectStore('q',{keyPath:'key'});
  q.onsuccess=()=>{const db=q.result,r=db.transaction('q','readonly').objectStore('q').getAll();r.onsuccess=()=>{res(r.result.map(x=>({kind:x.kind,n:x.n,blob:!!x.blob})));db.close()}};q.onerror=()=>res(null)}));
const sentCodes=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('pec.sent')||'[]'));
// one context = one device; mode: 'ok' answers like the store, 'down' as if there were no signal, 'held' as if
// the line were so slow that nothing arrives while the visitor watches
// quick: false holds the clip maker back for ever, as if the clip took longer than the visitor stays
async function device(saved,init){
  const ctx=await b.newContext({serviceWorkers:'block',viewport:{width:390,height:844}});
  const S={posts:[],mode:'ok',quick:true,ctx,held:[],cut:0};
  ctx.on('requestfailed',r=>{if(/script\.google/.test(r.url())&&/ABORTED/.test(r.failure()?.errorText||''))S.cut++});
  await ctx.route(/clip-worker\.js/,r=>S.quick?r.continue():null);
  await ctx.route(/script\.google(usercontent)?\.com/,r=>{
    if(S.mode==='down')return r.abort('internetdisconnected');
    if(S.mode==='held'){S.held.push(r);return}
    const q=JSON.parse(r.request().postData()||'{}');S.posts.push(q);
    r.fulfill({status:200,headers:{'access-control-allow-origin':'*','content-type':'application/json'},body:JSON.stringify({ok:true,id:q.id})});
  });
  await ctx.addInitScript(([s,init])=>{window.__shareTest=true;if(s&&!localStorage.getItem('pec.share'))localStorage.setItem('pec.share',s);if(init)eval(init)},[saved?JSON.stringify(saved):'',init||'']);
  return S;
}
async function open(S){
  const p=await S.ctx.newPage();p.on('pageerror',e=>console.log('  page error:',e.message));
  if(S.now)await p.clock.setFixedTime(S.now);
  await p.goto(`http://localhost:${srv.address().port}/#debug`);
  await p.waitForFunction(()=>/준비 완료/.test(document.getElementById('st').textContent),null,{timeout:120000});
  return p;
}
async function analyze(p){
  await p.click(`#evs button[data-ev="${P.ev}"]`);await p.setInputFiles('#file',vid);
  await p.waitForFunction(()=>!document.getElementById('go').disabled,null,{timeout:60000});
  return p.evaluate(([fr,e,f])=>window.__inject(fr,e,f),[fr,P.ev,P.fps]);
}
// a real analysis of a video in which there is nobody
async function analyzeGray(p){
  await p.setInputFiles('#file',vid2);await p.waitForFunction(()=>!document.getElementById('go').disabled,null,{timeout:30000});
  await p.fill('#rec','250');await p.selectOption('#sex','남');await p.fill('#ht','172');await p.click('#go');
}
const until=async(f,ms=60000)=>{const end=Date.now()+ms;while(Date.now()<end){if(await f())return true;await new Promise(r=>setTimeout(r,250))}return false};
const magic=b64=>{const x=Buffer.from(b64.slice(0,24),'base64');return x.subarray(0,4).toString('hex')==='1a45dfa3'?'webm':x.subarray(4,8).toString()==='ftyp'?'mp4':'?'};
const [part,parts]=(process.argv[2]||'1/1').split('/').map(Number);let nth=0;
async function check(name,fn){
  if(nth++%parts!==part-1)return;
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
    const f=path.join(tmp,'sent.mp4');fs.writeFileSync(f,Buffer.from(c.b64,'base64'));
    const probe=(f,...a)=>execFileSync('ffprobe',['-v','error',...a,'-of','csv=p=0',f]).toString().trim();
    const times=f=>probe(f,'-select_streams','v:0','-show_entries','frame=pts_time').split('\n').map(parseFloat),T0=times(vid).filter(t=>t>=c.t0-.001),T1=times(f);
    if(T0.length!==T1.length||T0.some((t,i)=>Math.abs(t-c.t0-T1[i])>.002))miss.push(`영상의 장면이 원본과 달라요 (${T0.length}장 → ${T1.length}장)`);
    if(probe(f,'-show_entries','stream=codec_type')!=='video')miss.push('영상 말고 다른 것(소리)이 들어 있어요');
    if(/37\.5665|iPhone/.test(fs.readFileSync(f,'latin1')))miss.push('원본 파일의 위치나 기기 이름이 영상에 남아 있어요');
  }
  if(!await until(async()=>/분석 개선용 데이터와 영상을 보냈어요\.$/.test(await p.textContent('#st')),5000))miss.push('보냈다는 안내가 없어요: '+(await p.textContent('#st')).slice(-40));
  const sc=await sentCodes(p);if(!(sc[0]?.doc&&sc[0]?.clip&&sc[0]?.code))miss.push('삭제 코드가 저장되지 않았어요: '+JSON.stringify(sc[0]));
  if((await queue(p))?.length)miss.push('보낸 뒤에도 기기에 남아 있어요');
  // 「고친 내용 보내기」: the fixes go, the clip is not sent twice
  await p.click('#fbBox summary');await p.fill('#fbMemo','착지가 늦어요');await p.click('#fbSend');
  await until(()=>S.posts.length>=3,15000);await p.waitForTimeout(1000);
  const f=S.posts[2];if(!(f?.action==='fb'&&f.kind==='fix'&&f.id===d.id))miss.push('고친 내용이 가지 않았어요');
  if(S.posts.filter(x=>x.action==='clip').length!==1)miss.push('영상을 두 번 보냈어요');
  await S.ctx.close();
});
await check('영상을 만들 수 없는 브라우저 → 관절 숫자는 그대로 가요',async miss=>{
  const S=await device(JOINED,SLOW+"window.MediaRecorder=function(){throw new Error('no recorder')};MediaRecorder.isTypeSupported=()=>true"),p=await open(S);await analyze(p);
  if(!await until(()=>S.posts.length>=1,20000)){miss.push('아무것도 보내지 않았어요');await S.ctx.close();return}
  await p.waitForTimeout(3000);
  if(!(S.posts[0].action==='fb'&&S.posts[0].kind==='auto'))miss.push('관절 숫자가 가지 않았어요');
  if(S.posts.some(x=>x.action==='clip'))miss.push('영상이 갔어요 (만들 수 없어야 해요)');
  if(!/분석 개선용 데이터를 보냈어요\.$/.test(await p.textContent('#st')))miss.push('보냈다는 안내가 없어요');
  await S.ctx.close();
});
await check('빠른 방법이 없고, 아이폰처럼 화면 밖 영상의 첫 장면을 미리 불러오지 않는 브라우저 → 영상까지 가요',async miss=>{
  const S=await device(JOINED,SLOW+IPHONE),p=await open(S);await analyze(p);
  if(!await until(()=>S.posts.length>=2,40000))miss.push(`보낸 것이 ${S.posts.length}개예요 (관절 숫자와 영상, 2개여야 해요)`);
  if(!S.posts.some(x=>x.action==='clip'))miss.push('영상이 가지 않았어요');
  await S.ctx.close();
});
await check('신호가 없을 때 → 기기에 두었다가 다음에 열 때 보내요',async miss=>{
  const S=await device(JOINED);S.mode='down';let p=await open(S);await analyze(p);
  if(!await until(async()=>{const q=await queue(p);return q?.length===2&&q.some(x=>x.kind==='clip'&&x.blob)},60000)){miss.push('못 보낸 것이 기기에 남지 않았어요: '+JSON.stringify(await queue(p)));await S.ctx.close();return}
  const q=await queue(p);if(!q.some(x=>x.kind==='clip'&&x.blob)||!q.some(x=>x.kind==='auto'))miss.push('남은 것이 이상해요: '+JSON.stringify(q));
  await p.close();S.mode='ok';p=await open(S);
  if(!await until(()=>S.posts.length>=2,20000))miss.push(`다시 열었는데 ${S.posts.length}개만 보냈어요`);
  if(!S.posts.some(x=>x.action==='clip')||!S.posts.some(x=>x.action==='fb'))miss.push('다시 보낸 것에 영상이나 관절 숫자가 빠졌어요');
  if(!await until(async()=>(await queue(p))?.length===0,5000))miss.push('보낸 뒤에도 기기에 남아 있어요');
  const sc=await sentCodes(p);if(!(sc[0]?.doc&&sc[0]?.clip))miss.push('다시 보낸 것의 삭제 코드가 저장되지 않았어요');
  await S.ctx.close();
});
// the visitor is gone before the clip is ready
async function leftEarly(miss,S){
  S.quick=false;const p=await open(S);await analyze(p);
  if(!await until(()=>S.posts.length>=1,20000))miss.push('관절 숫자가 가지 않았어요');
  if(!await until(async()=>(await queue(p))?.some(x=>x.kind==='todo'),5000))miss.push('만들 영상을 적어 두지 않았어요: '+JSON.stringify(await queue(p)));
  if(!/이 화면을 켜 두세요/.test(await p.textContent('#sendT')))miss.push('영상을 보내는 중이라는 안내가 없어요');
  await until(()=>p.evaluate(()=>new Promise(res=>{const q=indexedDB.open('pec-lib',1);q.onsuccess=()=>{const db=q.result,r=db.transaction('items','readonly').objectStore('items').getAll();r.onsuccess=()=>{res(r.result.length===1&&!!r.result[0].video);db.close()}}})),10000);
  if(S.posts.some(x=>x.action==='clip'))miss.push('영상이 벌써 갔어요 (못 가게 막아 둔 시험이에요)');
  await p.close();S.quick=true;return S.posts[0];
}
await check('결과를 보자마자 화면을 닫은 사람 → 다음에 열 때 라이브러리의 영상으로 만들어 보내요',async miss=>{
  const S=await device(JOINED),d=await leftEarly(miss,S),p=await open(S);
  if(!await until(()=>S.posts.some(x=>x.action==='clip'),30000)){miss.push('다시 열었는데 영상이 가지 않았어요: '+JSON.stringify(await queue(p)));await S.ctx.close();return}
  const c=S.posts.find(x=>x.action==='clip');
  if(c.id!==d.id||c.h!==d.h)miss.push('분석 번호나 삭제 코드가 달라요');
  if(!(c.t0<=.3&&c.t1>=DUR-.4&&c.vw===Math.round(A.vw/2)*2))miss.push(`영상 구간이나 크기가 달라요 (${c.t0}~${c.t1}초, ${c.vw}x${c.vh})`);
  if(!await until(async()=>(await queue(p))?.length===0,5000))miss.push('보낸 뒤에도 기기에 남아 있어요');
  if(!await until(async()=>(await sentCodes(p))[0]?.clip,5000))miss.push('삭제 코드가 저장되지 않았어요');
  if(!/보냈어요/.test(await p.textContent('#sendT')))miss.push('보냈다는 안내가 없어요');
  await S.ctx.close();
});
await check('화면을 닫은 뒤 그 분석을 라이브러리에서 지우거나 참여를 그만두면 → 영상을 만들지도 보내지도 않아요',async miss=>{
  for(const how of ['지우기','그만두기']){
    const S=await device(JOINED);await leftEarly(miss,S);S.quick=false;let p=await open(S);
    if(how==='지우기'){p.on('dialog',x=>x.accept());await p.click('#menuBtn');await p.click('#libBtn');await p.click('[data-del]')}
    else{await p.click('#joinChg');await p.click('#joinNo')}
    if(!await until(async()=>(await queue(p))?.length===0,8000))miss.push(how+': 만들 영상이 기기에 남아 있어요');
    await p.close();S.quick=true;p=await open(S);await p.waitForTimeout(8000);
    if(S.posts.some(x=>x.action==='clip'))miss.push(how+': 영상을 보냈어요');
    await S.ctx.close();
  }
});
await check('결과가 나오자마자 다른 영상을 열어 분석한 사람 → 앞 영상도 가요 (빠른 방법, 녹화 방법 둘 다)',async miss=>{
  await Promise.all(['',SLOW].map(async init=>{
    const S=await device(JOINED,init),p=await open(S);await analyze(p);
    // and analyses it at once: the first clip waits for that
    await analyzeGray(p);
    if(!await until(()=>S.posts.some(x=>x.action==='clip'),60000)){miss.push((init?'녹화':'빠른')+' 방법: 앞 영상이 가지 않았어요');await S.ctx.close();return}
    const c=S.posts.find(x=>x.action==='clip');if(!(c.t0<=.3&&c.t1>=DUR-.6))miss.push(`앞 영상의 구간이 아니에요 (${c.t0}~${c.t1}초)`);
    await S.ctx.close();
  }));
});
await check('폰이 영상을 스스로 틀지 못하게 막을 때(배터리 절약) → 그래도 가요. 녹화 방법뿐이면 다음에 다시 해 봐요',async miss=>{
  const NOPLAY="HTMLMediaElement.prototype.play=function(){return Promise.reject(new DOMException('low power','NotAllowedError'))};";
  const S=await device(JOINED,NOPLAY),p=await open(S);await analyze(p);
  if(!await until(()=>S.posts.some(x=>x.action==='clip'),30000))miss.push('영상이 가지 않았어요');
  await S.ctx.close();
  const S2=await device(JOINED,SLOW+NOPLAY),p2=await open(S2);await analyze(p2);
  if(!await until(async()=>(await queue(p2))?.some(x=>x.kind==='todo'&&x.n===1),30000))miss.push('녹화를 못 했는데 다음에 할 일로 남지 않았어요: '+JSON.stringify(await queue(p2)));
  await S2.ctx.close();
});
await check('참여를 그만두면 → 기다리던 것도 지우고 보내지 않아요',async miss=>{
  const S=await device(JOINED);S.mode='down';let p=await open(S);await analyze(p);
  if(!await until(async()=>{const q=await queue(p);return q?.length===2&&q.some(x=>x.kind==='clip'&&x.blob)},60000)){miss.push('못 보낸 것이 기기에 남지 않았어요');await S.ctx.close();return}
  await p.click('#joinChg');await p.click('#joinNo');
  if(!await until(async()=>(await queue(p))?.length===0,5000))miss.push('참여를 그만뒀는데 기기에 남아 있어요');
  await p.close();S.mode='ok';p=await open(S);await p.waitForTimeout(7000);
  if(S.posts.length)miss.push(`그만뒀는데 ${S.posts.length}개를 보냈어요`);
  await S.ctx.close();
});
await check('보내는 도중에 참여를 그만두거나 라이브러리에서 그 분석을 지우면 → 보내던 것을 끊고, 기기에 아무것도 남기지 않아요',async miss=>{
  await Promise.all(['그만두기','지우기'].map(async how=>{
    const S=await device(JOINED);S.mode='held';let p=await open(S);p.on('dialog',x=>x.accept());await analyze(p);
    const acts=()=>S.held.map(r=>JSON.parse(r.request().postData()||'{}').action);
    if(!await until(()=>acts().includes('clip'))){miss.push(how+': 영상을 보내기 시작하지 않았어요');await S.ctx.close();return}
    const n=S.held.length;
    if(how==='지우기'){await p.click('#menuBtn');await p.click('#libBtn');await p.click('[data-del]')}else{await p.click('#joinChg');await p.click('#joinNo')}
    if(!await until(()=>S.cut>=n,3000))miss.push(`${how}: 보내던 ${n}개 가운데 ${S.cut}개만 끊었어요`);
    // the line breaks now: what fails to go out must not come back to the device
    for(const r of S.held)await r.abort('internetdisconnected').catch(()=>{});
    await p.waitForTimeout(1500);const q=await queue(p);if(q?.length!==0)miss.push(`${how}: 기기에 ${q?.length}개가 남아 있어요`);
    if(!(await sentCodes(p)).some(x=>x.code))miss.push(how+': 이미 도착했을지도 모르는데 삭제 코드를 남기지 않았어요');
    // the next visit, taking part again under the same terms: nothing from before goes out
    await p.evaluate(s=>localStorage.setItem('pec.share',s),JSON.stringify(JOINED));await p.close();S.mode='ok';p=await open(S);await p.waitForTimeout(7000);
    if(S.posts.length)miss.push(`${how}: 다음에 열었더니 전의 것을 ${S.posts.length}개 보냈어요`);
    await S.ctx.close();
  }));
});
await check('예전 조건(동작 구간만)으로 참여한 사람 → 1월 19일 전까지는 동작 구간만',async miss=>{
  const S=await device({on:true,age:true,asked:true,at:Date.now()-3*DAY}),p=await open(S);const r=await analyze(p);
  if(!/1월 19일부터/.test(await p.textContent('#joinS')))miss.push('바뀐다는 안내가 없어요');
  if(!await until(()=>S.posts.some(x=>x.action==='clip'))){miss.push('영상을 보내지 않았어요');await S.ctx.close();return}
  const c=S.posts.find(x=>x.action==='clip'),ks=r.keys.map(k=>k[1]),k0=Math.min(...ks),k1=Math.max(...ks);
  if(!(Math.abs(c.t0-(k0-.5))<.3&&c.t1<=Math.min(k1+.5,k0-.5+8)+.05&&c.t1-c.t0<=8.05))miss.push(`동작 구간(${(k0-.5).toFixed(2)}~${(k1+.5).toFixed(2)}초)이 아니에요: ${c.t0}~${c.t1}초`);
  await S.ctx.close();
});
await check('2027년 1월 3일부터 분석한 횟수 세기 → 참여함·안 함만 보내고, 그 전이나 끈 기기에서는 세지 않아요',async miss=>{
  const from=Date.parse('2027-01-03T00:00:00+09:00'),no={on:false,age:false,asked:true,at:from-DAY,v:2};
  const counts=S=>S.posts.filter(x=>x.action==='count').map(x=>JSON.stringify(x)).join(' ');
  const run=async(name,saved,now,off)=>{
    const S=await device(saved);S.now=now;
    if(off){   // switched off on the privacy page, and still off after 「완전 초기화」
      const p=await S.ctx.newPage();await p.clock.setFixedTime(now);await p.goto(`http://localhost:${srv.address().port}/privacy.html`);
      await p.click('#cntBtn');if(!/껐어요/.test(await p.textContent('#cntSt')))miss.push('껐다는 안내가 없어요');await p.close();
      const w=await open(S);w.on('dialog',x=>x.accept());await w.click('#menuBtn');await Promise.all([w.waitForEvent('framenavigated'),w.click('#wipeBtn')]);
      await w.evaluate(s=>localStorage.setItem('pec.share',s),JSON.stringify(saved));await w.close();
    }
    const p=await open(S),line=await p.textContent('#joinS');await analyze(p);return {name,S,p,line,wait:ms=>p.waitForTimeout(ms)};
  };
  await Promise.all([
    run('전날',no,from-1000).then(async({S,p,line,wait})=>{
      if(!/1월 3일부터 분석한 횟수만/.test(line))miss.push('전날: 미리 알리는 말이 없어요: '+line);
      await wait(2500);if(S.posts.length)miss.push(`전날: 참여하지 않았는데 보냈어요: ${JSON.stringify(S.posts).slice(0,120)}`);await S.ctx.close()}),
    run('그날',no,from).then(async({S,p,line,wait})=>{
      if(/1월 3일부터/.test(line)||!/분석한 횟수만/.test(line))miss.push('그날: 센다는 말이 없어요: '+line);
      if(!await until(()=>S.posts.length,5000))miss.push('그날: 세지 않았어요');
      // the saved analysis opened again is not a new one; a second analysis is
      await p.click('#menuBtn');await p.click('#libBtn');await p.click('[data-open]');await wait(2000);
      if(counts(S)!=='{"action":"count","join":false}'||S.posts.length!==1)miss.push(`그날: 보낸 것이 「분석 1번, 참여 안 함」이 아니에요: ${JSON.stringify(S.posts).slice(0,200)}`);
      await analyze(p);if(!await until(()=>S.posts.length===2,5000))miss.push(`그날: 두 번째 분석을 세지 않았어요 (${S.posts.length})`);await S.ctx.close()}),
  ]);
  await Promise.all([
    run('참여',{...JOINED,at:from-DAY},from).then(async({S})=>{
      if(!await until(()=>S.posts.length>=3))miss.push(`참여: 보낸 것이 ${S.posts.length}개예요 (3개여야 해요)`);
      if(counts(S)!=='{"action":"count","join":true}')miss.push('참여: 「분석 1번, 참여함」이 아니에요: '+counts(S));await S.ctx.close()}),
    run('끔',no,from,true).then(async({S,p,line,wait})=>{
      if(/횟수/.test(line))miss.push('끔: 껐는데 센다고 해요: '+line);
      await wait(2500);if(S.posts.length)miss.push(`끔: 껐는데 보냈어요: ${JSON.stringify(S.posts).slice(0,120)}`);await S.ctx.close()}),
  ]);
});
await check('결과를 못 낸 분석 → 2027년 1월 3일부터, 그렇게 보낸다는 조건으로 참여한 사람 것만',async miss=>{
  const from=Date.parse('2027-01-03T00:00:00+09:00');
  const run=async(name,saved,now,how)=>{
    const S=await device(saved);S.now=now;if(how==='그만두기')S.quick=false;const p=await open(S);await analyzeGray(p);
    await p.waitForFunction(()=>/못했|찾지|문제/.test(document.getElementById('st').textContent)&&!document.getElementById('go').disabled,null,{timeout:120000});
    if(how==='보내기'){
      if(!await until(()=>S.posts.length>=2,30000))miss.push(`${name}: 보낸 것이 ${S.posts.length}개예요 (까닭과 영상, 2개여야 해요)`);
      const [d,c]=S.posts;
      if(!(d?.action==='fb'&&d.kind==='auto'&&/찾지 못했|안 보여|보이지/.test(d.auto?.err||'')&&d.auto.keys.length===0&&Array.isArray(d.fr)&&d.agree&&d.age14))miss.push(name+': 까닭을 보내지 않았어요: '+JSON.stringify(d).slice(0,200));
      if(!(c?.action==='clip'&&c.id===d.id&&c.h===d.h&&c.t0<=.1&&c.t1>=1.8))miss.push(name+': 영상을 보내지 않았거나 구간이 달라요');
      if(!await until(async()=>(await sentCodes(p))[0]?.clip,5000))miss.push(name+': 삭제 코드가 저장되지 않았어요');
    }else if(how==='그만두기'){
      if(!await until(()=>S.posts.length>=1,20000))miss.push(name+': 까닭을 보내지 않았어요');
      await p.click('#joinChg');await p.click('#joinNo');S.quick=true;await p.waitForTimeout(4000);
      if((await queue(p))?.length)miss.push(name+': 기기에 남은 것이 있어요');await p.close();const w=await open(S);await w.waitForTimeout(7000);
      if(S.posts.some(x=>x.action==='clip'))miss.push(name+': 그만뒀는데 영상을 보냈어요');
    }else{await p.waitForTimeout(6000);if(S.posts.length)miss.push(`${name}: 보냈어요: ${JSON.stringify(S.posts).slice(0,160)}`)}
    await S.ctx.close();
  };
  const v=(on,n)=>({on,age:on,asked:true,at:from-2*DAY,v:n});
  await Promise.all([run('새 조건, 1월 3일',v(true,3),from,'보내기'),run('새 조건, 전날',v(true,3),from-1000)]);
  await Promise.all([run('전 조건, 1월 3일',v(true,2),from),run('참여 안 함, 1월 3일',v(false,3),from),run('영상을 만드는 동안 그만두기',v(true,3),from,'그만두기')]);
});
console.log(`\n요약: ${cases}개 중 ${bad}개 실패`);
await b.close();srv.close();fs.rmSync(tmp,{recursive:true,force:true});process.exit(bad?1:0);
