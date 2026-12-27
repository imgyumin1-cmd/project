// Checks the card "분석이 틀렸나요?" under the video, end to end: a scene is moved by hand ("지금 화면"), "고친
// 장면으로 다시 분석" is pressed, and the whole movement round it must be found again: the way of the hips drawn up
// to the landing, the coach's words, the slow replay, the way back ("고친 것 모두 취소"), the saved analysis.
// The hard case is the one that failed until 2026-12-27: the first analysis had not seen the athlete during the
// jump and took something later for it, so there was nothing to go by at the place that was corrected.
// The pose engine is a stand-in that answers with the joints of tests/fixtures (operator's own clips) for the
// moment and the part of the picture it is given, on a grey clip.
//   node tools/fix-check.mjs [part of a case's name]     (needs ffmpeg and playwright with chromium; three cases at a
//                                                         time, PAR=1 for one after the other)
import {createRequire} from 'module';import http from 'http';import fs from 'fs';import path from 'path';import os from 'os';import {execFileSync} from 'child_process';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=path.resolve(process.env.SITE||path.join(path.dirname(new URL(import.meta.url).pathname),'..'));
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'fixcheck-')),VID=path.join(tmp,'blank.mp4'),TALL=path.join(tmp,'tall.mp4');
for(const [f,s] of [[VID,'1280x720'],[TALL,'720x1280']])execFileSync('ffmpeg',['-loglevel','error','-y','-f','lavfi','-i',`color=c=gray:s=${s}:r=30:d=8`,'-g','3','-pix_fmt','yuv420p',f]);   // (a key frame every .1 s: the page steps through the clip hundreds of times)
const GYM=`
// which part of the video a canvas shows: noted while the page draws it
const di=CanvasRenderingContext2D.prototype.drawImage;
CanvasRenderingContext2D.prototype.drawImage=function(img,...a){
  if(img instanceof HTMLVideoElement){let m=this.getTransform();
    if(a.length===2)m=m.translate(a[0],a[1]);
    else if(a.length===4)m=m.translate(a[0],a[1]).scale(a[2]/img.videoWidth,a[3]/img.videoHeight);
    else m=m.translate(a[4],a[5]).scale(a[6]/a[2],a[7]/a[3]).translate(-a[0],-a[1]);
    this.canvas.__map=m;this.canvas.__t=img.currentTime}
  return di.call(this,img,...a)};`;
const STUB=`
const load=async n=>{const R=await (await fetch('/tests/fixtures/'+n+'_recheck.json')).json(),J=x=>typeof x==='string'?JSON.parse(x):x;
  return J(R.fr).filter(f=>f[1]&&f[2]).map(f=>({t:f[0],p:Array.from({length:33},(_,i)=>({x:f[1][3*i]*1280,y:f[1][3*i+1]*720,v:f[1][3*i+2]})),w:Array.from({length:33},(_,i)=>({x:f[2][4*i],y:f[2][4*i+1],z:f[2][4*i+2],v:f[2][4*i+3]}))}))};
const SC=window.__scene,F=await load(SC.ev==='mb'?'mb_side':'lj_302cm_side');
// pan: how much of the way the camera goes along with the athlete (0 to 1)
if(SC.pan){const x=f=>(f.p[23].x+f.p[24].x)/2,x0=x(F[0]);for(const f of F){const d=SC.pan*(x(f)-x0);f.p=f.p.map(q=>({...q,x:q.x-d}))}}
const at=t=>F.reduce((a,b)=>Math.abs(b.t-t)<Math.abs(a.t-t)?b:a),inside=(q,t)=>q&&t>q[0]&&t<q[1];
// the athlete at a moment, as the page keeps it
window.__body=t=>{const f=at(t);return {p:f.p.map(q=>({x:q.x/1280,y:q.y/720,z:0,visibility:q.v})),w:f.w.map(q=>({x:q.x,y:q.y,z:q.z,visibility:q.v}))}};
const swap=i=>i===0?0:i<=3?i+3:i<=6?i-3:i%2?i+1:i-1;
// blind: not seen in the whole picture then. hide: not seen at all then
function sees(cv,whole){const M=cv.__map,t=cv.__t,k=Math.sqrt(Math.abs(M.a*M.d-M.b*M.c)),flip=M.a*M.d-M.b*M.c<0;window.__looks=(window.__looks||0)+1;
  if(inside(SC.hide,t)||whole&&inside(SC.blind,t))return {landmarks:[],worldLandmarks:[]};
  const q=at(t);let p=q.p.map(j=>({x:(M.a*j.x+M.c*j.y+M.e)/cv.width,y:(M.b*j.x+M.d*j.y+M.f)/cv.height,z:0,visibility:j.v})),w=q.w.map(j=>({x:(M.a*j.x+M.c*j.y)/k,y:(M.b*j.x+M.d*j.y)/k,z:j.z,visibility:j.v}));
  if(flip){p=p.map((_,i)=>p[swap(i)]);w=w.map((_,i)=>w[swap(i)])}
  if(p.filter(j=>j.x>=0&&j.x<=1&&j.y>=0&&j.y<=1).length<26)return {landmarks:[],worldLandmarks:[]};
  return {landmarks:[p],worldLandmarks:[w]}}
export class PoseLandmarker{
  static async createFromOptions(){return new PoseLandmarker()}
  detectForVideo(cv){return sees(cv,true)} detect(cv){return sees(cv,false)}
  async setOptions(){} close(){}
}`;
const types={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.json':'application/json','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);
  if(u==='/vision_bundle.mjs'){r.writeHead(200,{'content-type':'text/javascript'});r.end(STUB);return}
  if(u==='/pose.task'){r.writeHead(200,{'content-type':'application/octet-stream'});r.end(Buffer.alloc(64));return}
  const f=path.join(root,u==='/'?'index.html':u);
  fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})}).listen(0);
const b=await chromium.launch();
const TRUE={lj:{'가장 낮은 자세 (밀기 직전)':4.228,'도약 순간':4.429,'최고점':4.663,'착지':4.997,'착지 후 버티기':5.198},mb:{'공 놓는 순간':3.683,'팔로스루':4.183}};
async function open(miss,scene,{size=[390,664],clip=VID}={}){
  const p=await (await b.newContext({serviceWorkers:'block',viewport:{width:size[0],height:size[1]}})).newPage();
  p.on('pageerror',e=>miss.push('페이지 오류: '+e.message.slice(0,160)));if(process.env.LOG)p.on('console',m=>console.log('    ·',m.text().slice(0,500)));
  await p.addInitScript(GYM+`window.__scene=${JSON.stringify(scene)};`);
  // the store must never be reached from a check
  p.posts=0;await p.route(/script\.google(usercontent)?\.com/,r=>{p.posts++;r.abort()});
  await p.goto(`http://localhost:${srv.address().port}/#debug`);
  await p.waitForFunction(()=>/준비 완료/.test(document.getElementById('st').textContent),null,{timeout:60000});
  if(scene.ev==='mb')await p.click('#evs button[data-ev="mb"]');
  await p.fill('#rec',scene.ev==='mb'?'10':'250');await p.selectOption('#sex','남');await p.fill('#ht','172');await p.setInputFiles('#file',clip);
  await p.waitForFunction(()=>!document.getElementById('go').disabled,null,{timeout:60000});return p}
// The first analysis, as it goes wrong: what is taken for the movement comes "late" seconds after it, with the arms
// hanging, and nobody was seen where it really was
const wrong=(p,ev,late)=>p.evaluate(async([ev,late])=>{const a=2.36,fr=[];
  const body=s=>{const q=window.__body(s);if(late&&ev==='lj')for(const [k,z] of [['p',1],['w',2.2]])for(const i of [13,14,15,16,17,18,19,20,21,22]){const o=q[k][11+(i+1)%2],n=i<15?1:i<17?2:2.3;q[k][i]={...q[k][i],x:o.x+.004*n*z,y:o.y+.055*n*z,z:o.z}}return q};
  for(let t=a;t<7.7;t+=1/30){const s=t-late;fr.push(s<a?{t,p:null,w:null}:{t,...body(s)})}
  if(!fr[0].p)fr[0]={t:a,...body(a)};const r=await window.__inject(fr,ev,30);return Object.fromEntries(r.keys)},[ev,late]);
const seek=(p,t)=>p.evaluate(t=>new Promise(r=>{const v=document.getElementById('vid');v.pause();if(Math.abs(v.currentTime-t)<.002)return r();v.addEventListener('seeked',()=>r(),{once:true});v.currentTime=t}),t);
const card=p=>p.evaluate(()=>{const d=window.__cur(),a=d?.vis?.air,T=[...document.querySelectorAll('#fbKeys>div')].map(d=>[d.querySelector('span').textContent,parseFloat(d.querySelector('b').textContent),d.querySelector('b').classList.contains('kept')]);
  return {msg:document.getElementById('fbSt').innerText,keys:Object.fromEntries(T.map(([n,t])=>[n,t])),kept:T.filter(x=>x[2]).map(x=>x[0]),res:document.body.classList.contains('has-res'),ask:document.getElementById('player').classList.contains('pick'),
    unseen:a?d.fr.slice(a[0],a[1]+1).filter(f=>!f.p).length:null,air:a?a[1]-a[0]+1:0,said:d?.coach?.length||0,undo:!document.getElementById('fbUndo').classList.contains('hidden')}});
const busy=()=>document.getElementById('fbApply').disabled||!document.getElementById('load').classList.contains('hidden')||/분석하는 중/.test(document.getElementById('fbSt').textContent);
// scenes put to moments of the clip with real clicks, then the button; waits until the page has answered
async function fix(p,list){
  if(!await p.evaluate(()=>document.getElementById('fbBox').open)){await p.click('#fbBox summary');await p.waitForTimeout(400)}
  for(const [n,t] of list){await seek(p,t);const j=await p.evaluate(n=>[...document.querySelectorAll('#fbKeys>div')].findIndex(d=>d.querySelector('span').textContent===n),n);await p.click(`#fbKeys button[data-j="${j}"]`)}
  await p.evaluate(()=>{window.__looks=0});await p.click('#fbApply');return answered(p)}
async function answered(p){await p.waitForTimeout(150);await p.waitForFunction(`!(${busy})()`,null,{timeout:150000}).catch(()=>{});const c=await card(p);c.stuck=await p.evaluate(`(${busy})()`);c.looks=await p.evaluate(()=>window.__looks);return c}
const near=(c,want,miss,tol=.06)=>{for(const [n,t] of Object.entries(want))if(!(Math.abs(c.keys[n]-t)<=tol))miss.push(`${n} ${c.keys[n]}초 (${t}초여야 함)`)};
const done=(c,miss)=>{if(c.stuck)miss.push('답이 안 나오고 멈췄어요: '+c.msg.slice(0,60));else if(!/장면으로 (다시 )?분석했어요/.test(c.msg))miss.push('안내: '+c.msg.slice(0,120));
  if(c.air&&c.unseen)miss.push(`떠 있는 ${c.air}장 가운데 ${c.unseen}장에서 몸을 못 찾았어요`)};
// the dashed way of the hips on the picture, from the take-off to the landing: how much of the stretch has it
const way=async p=>{await seek(p,await p.evaluate(()=>{const d=window.__cur();return d.fr[d.vis.air[1]].t}));await p.waitForTimeout(250);
  return p.evaluate(()=>{const c=document.getElementById('ov'),d=window.__cur(),[a,b]=d.vis.air,k=c.width/d.s.W,x0=Math.min(d.s.hipX[a],d.s.hipX[b])*k,x1=Math.max(d.s.hipX[a],d.s.hipX[b])*k,I=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let on=0,n=0;
    for(let x=Math.ceil(x0);x<x1;x++){n++;for(let y=0;y<c.height;y++){const o=(y*c.width+x)*4;if(I[o+3]>150&&Math.abs(I[o]-143)<26&&Math.abs(I[o+1]-180)<26&&I[o+2]>225){on++;break}}}return {n,part:on/n}})};
const single=async(miss,names)=>{const p=await open(miss,{ev:'lj',blind:[3.9,5.6]});
  for(const n of names){await wrong(p,'lj',1.25);const m=[],c=await fix(p,[[n,TRUE.lj[n]]]);done(c,m);near(c,{'도약 순간':4.429,'착지':4.997},m,.075);near(c,{[n]:TRUE.lj[n]},m,.035);if(m.length)miss.push(`「${n}」만 고침: ${m.join(', ')}`)}
  return p};
const C={
 '도약 순간만 고치면 못 봤던 점프를 다시 찾아 끝까지 분석해요':async miss=>{
  const p=await open(miss,{ev:'lj',blind:[3.9,5.6]}),k0=await wrong(p,'lj',1.25);if(!(k0['도약 순간']>5.4))miss.push('시험의 처음 분석이 이상해요 '+JSON.stringify(k0));
  const c=await fix(p,[['도약 순간',4.43]]);done(c,miss);near(c,TRUE.lj,miss);if(c.said<10)miss.push(`코치 말이 ${c.said}개뿐이에요`);if(!(c.looks>60))miss.push('영상을 다시 보지 않았어요');
  if(!/코치 말도 \d+개 바뀌었어요/.test(c.msg))miss.push('바뀐 코치 말을 알려 주지 않아요: '+c.msg.slice(0,160));
  // the movement plays by itself, slowly, and stands still just after the landing
  const at=await p.waitForFunction(()=>{const v=document.getElementById('vid');return v.paused&&v.currentTime>5.1?v.currentTime:0},null,{timeout:20000}).then(h=>h.jsonValue()).catch(()=>0);if(!(at>5.1&&at<5.6))miss.push(`고친 뒤 다시 보여 주지 않아요 (${at}초)`);
  const w=await way(p);if(!(w.n>60&&w.part>.35))miss.push(`궤적이 착지까지 안 그려져요 (${w.n}칸 가운데 ${(w.part*100).toFixed(0)}%)`);
  if(process.env.SHOT)await p.screenshot({path:process.env.SHOT});
  // another scene on top of it: from the pictures there are, and both stay. (And another setting is changed
  // in the very moment in which the correction is being saved: neither may undo the other)
  await p.evaluate(()=>{const s=document.getElementById('fbSt'),o=new MutationObserver(()=>{if(!/다시 분석했어요/.test(s.innerText))return;o.disconnect();const r=document.getElementById('sex');r.value='여';r.dispatchEvent(new Event('change',{bubbles:true}))});o.observe(s,{childList:true,characterData:true,subtree:true})});
  const d=await fix(p,[['착지',5.03]]);done(d,miss);near(d,{'도약 순간':4.43,'착지':5.03},miss,.035);if(d.looks)miss.push('두 번째는 영상을 다시 볼 필요가 없어요');if(d.kept.sort().join()!=='도약 순간,착지')miss.push('고침 표시: '+d.kept);
  // saved: opened again from the library, it is the corrected one, and the way back is still there
  const kept=()=>p.evaluate(()=>new Promise(res=>{const q=indexedDB.open('pec-lib');q.onsuccess=()=>{const g=q.result.transaction('items').objectStore('items').getAll();g.onsuccess=()=>{q.result.close();res(g.result.map(x=>[Object.keys(x.fix||{}).sort().join(),x.who?.sex]).join('|'))}}}));
  let was='';for(let i=0;i<50&&was!=='도약 순간,착지,여';i++){was=await kept();await p.waitForTimeout(100)}if(was!=='도약 순간,착지,여')miss.push('라이브러리에 저장된 것: '+was);
  await p.reload();await p.waitForFunction(()=>/준비 완료/.test(document.getElementById('st').textContent),null,{timeout:60000});
  if(!await p.evaluate(()=>document.getElementById('fbBox').classList.contains('hidden')))miss.push('영상이 없는데 고치기 칸이 보여요');
  await p.click('#menuBtn');await p.click('#libBtn');await p.click('#libL [data-open]');await p.waitForFunction(()=>/불러왔어요|않았어요|못했어요/.test(document.getElementById('st').textContent),null,{timeout:60000});
  const e=await card(p);near(e,{'도약 순간':4.43,'착지':5.03},miss,.035);if(!e.undo)miss.push('다시 연 분석에서 처음 분석으로 돌아갈 수 없어요');
  await p.click('#fbBox summary');await p.waitForTimeout(400);await p.click('#fbUndo');await p.waitForFunction(()=>/처음 분석 결과로/.test(document.getElementById('fbSt').textContent),null,{timeout:60000}).catch(()=>miss.push('취소가 안 돼요'));
  const f=await card(p);near(f,k0,miss,.006);if(f.kept.length||f.undo)miss.push('취소했는데 고친 표시가 남아요');if(p.posts)miss.push('참여하지 않았는데 무언가 보냈어요');return p},
 '착지나 최고점만 고쳐도 같은 점프를 찾아요':miss=>single(miss,['착지','최고점']),
 '가장 낮은 자세나 버티기만 고쳐도 같은 점프를 찾아요':miss=>single(miss,['가장 낮은 자세 (밀기 직전)','착지 후 버티기']),
 '메디신볼: 공 놓는 순간을 고쳐요':async miss=>{
  const p=await open(miss,{ev:'mb',blind:[3.2,4.4]}),k0=await wrong(p,'mb',1.3);if(!(k0['공 놓는 순간']>4.7))miss.push('시험의 처음 분석이 이상해요 '+JSON.stringify(k0));
  const c=await fix(p,[['공 놓는 순간',3.683]]);done(c,miss);near(c,TRUE.mb,miss);if(c.said<6)miss.push(`코치 말이 ${c.said}개뿐이에요`);
  const d=await fix(p,[['팔로스루',4.0]]);done(d,miss);near(d,{'공 놓는 순간':3.683,'팔로스루':4.0},miss,.04);return p},
 '맞지 않는 시간은 받지 않고 까닭을 말해요':async miss=>{
  const p=await open(miss,{ev:'lj'});await p.click('#fbBox summary').catch(()=>{});const k0=await wrong(p,'lj',0);
  let c=await fix(p,[]);if(!/영상을 맞는 순간에 멈추고/.test(c.msg))miss.push('아무것도 안 골랐을 때: '+c.msg.slice(0,80));
  c=await fix(p,[['도약 순간',4.9],['착지',4.5]]);if(!/「도약 순간」.*「착지」.*뒤에 와야 해요/.test(c.msg))miss.push('순서가 거꾸로일 때: '+c.msg.slice(0,80));near(c,{'가장 낮은 자세 (밀기 직전)':k0['가장 낮은 자세 (밀기 직전)']},miss,.006);
  await p.waitForTimeout(700);if(!await p.evaluate(()=>{const r=document.getElementById('fbSt').getBoundingClientRect(),s=document.getElementById('stage').getBoundingClientRect();return r.top>=s.bottom-1&&r.bottom<=innerHeight+1}))miss.push('안내가 화면에 안 보여요');
  // nobody jumps at that moment: said so, and the right moment still works afterwards
  c=await fix(p,[['도약 순간',2.9],['착지',3.3]]);if(c.stuck||!/움직임이 안 보였어요|찾지 못했어요/.test(c.msg))miss.push('안 뛰는 순간을 골랐을 때: '+c.msg.slice(0,120));
  c=await fix(p,[['도약 순간',4.43],['착지',5]]);done(c,miss);near(c,TRUE.lj,miss);return p},
 '고친 순간에 학생이 안 보이면 눌러 달라고 하고, 멈추지 않아요':async miss=>{
  const p=await open(miss,{ev:'lj',hide:[4.3,5.15]}),k0=await wrong(p,'lj',1.25);let c=await fix(p,[['도약 순간',4.43]]);
  c.ask=await p.waitForFunction(()=>document.getElementById('player').classList.contains('pick'),null,{timeout:4000}).then(()=>true).catch(()=>false);
  if(c.stuck||!c.ask||!/눌러 주/.test(c.msg))miss.push(`안내: ${c.msg.slice(0,120)} (누르기 ${c.ask})`);
  // pointed at where they still stand
  const q=await p.evaluate(()=>{const v=document.getElementById('vid'),b=window.__body(v.currentTime).p,r=v.getBoundingClientRect();return [r.left+r.width*(b[11].x+b[23].x)/2,r.top+r.height*(b[11].y+b[23].y)/2]});await p.mouse.click(...q);c=await answered(p);
  if(c.stuck)miss.push('누른 뒤 멈췄어요: '+c.msg.slice(0,80));if(!c.res)miss.push('결과가 사라졌어요');
  if(!/잘 안 보여서|그대로예요/.test(c.msg))miss.push('누른 뒤 안내: '+c.msg.slice(0,120));return p},
 '카메라가 선수를 따라간 영상도 조금씩 고칠 수 있어요':async miss=>{
  // hardly any way in the picture: no reason to say that nobody jumps there, nor to look at the clip again
  const p=await open(miss,{ev:'lj',pan:.62}),k0=await wrong(p,'lj',0);let c=await fix(p,[['착지',+(k0['착지']+.05).toFixed(3)]]);
  done(c,miss);near(c,{...k0,'착지':k0['착지']+.05},miss,.04);if(c.looks)miss.push('영상을 다시 볼 필요가 없어요');if(/안 보였어요/.test(c.msg))miss.push('안내: '+c.msg.slice(0,160));
  const pace=await p.evaluate(()=>{const d=window.__cur(),I=d.num.i,u=[];for(let i=I.to;i<I.la;i++)u.push((d.s.hipX[i+1]-d.s.hipX[i])/(d.s.t[i+1]-d.s.t[i]));u.sort((a,b)=>a-b);return Math.abs(u[u.length>>1])/d.sc.bodyPx});
  if(!(pace<.9))miss.push('시험의 카메라가 충분히 안 따라갔어요 '+pace.toFixed(2));
  c=await fix(p,[['도약 순간',+(k0['도약 순간']+.03).toFixed(3)]]);done(c,miss);near(c,{'도약 순간':k0['도약 순간']+.03,'착지':k0['착지']+.05},miss,.04);if(c.looks)miss.push('두 번째도 영상을 다시 볼 필요가 없어요');return p},
 '처음 분석이 뛰는 동안 학생을 놓쳐도 스스로 따라가서 찾아요':async miss=>{
  // not seen in the whole picture from the squat to the landing (a phone, 2026-12-27), or never again after the squat
  let p;for(const blind of [[4.1,8],[4.1,5.15]]){if(p)await p.context().close();
   p=await open(miss,{ev:'lj',blind});await p.click('#go');await p.waitForFunction(()=>/분석 완료|못했어요|못 찾|없어요/.test(document.getElementById('st').textContent)&&!document.getElementById('go').disabled,null,{timeout:150000}).catch(()=>miss.push('분석이 끝나지 않아요'));
   const c=await card(p),m=[];if(!c.res||c.ask)m.push('결과 없이 물어봐요: '+(await p.textContent('#st')).slice(0,60));else{near(c,TRUE.lj,m);if(c.unseen)m.push(`떠 있는 ${c.air}장 가운데 ${c.unseen}장에서 몸을 못 찾았어요`);if(c.said<10)m.push(`코치 말이 ${c.said}개뿐이에요`)}
   if(m.length)miss.push(`${blind.join('~')}초에 안 보임: ${m.join(', ')}`)}
  // two people taken for one: until halfway through the push somebody who stands a quarter of a body height further back
  const one=await p.evaluate(()=>{const d=window.__cur(),I=d.num.i,t=d.fr[Math.round((I.cr+I.to)/2)].t,x=.25*d.sc.bodyPx/document.getElementById('vid').videoWidth*Math.sign(d.s.hipX[I.la]-d.s.hipX[I.to]);
    return [window.__one(d),window.__one({...d,fr:d.fr.map(f=>f.p&&f.t<t?{...f,p:f.p.map(q=>({...q,x:q.x-x}))}:f)})]});
  if(!one[0])miss.push('한 사람의 점프인데 두 사람이라고 해요');if(one[1])miss.push('두 사람을 섞었는데 모르고 지나가요');
  return p},
 '점프를 못 찾은 영상도 직접 골라서 분석해요':async miss=>{
  const p=await open(miss,{ev:'lj',blind:[2,8]});await p.click('#go');await p.waitForFunction(()=>/못했어요|못 찾|없어요/.test(document.getElementById('st').textContent)&&document.getElementById('load').classList.contains('hidden'),null,{timeout:150000}).catch(()=>miss.push('분석이 끝나지 않아요'));
  await p.waitForTimeout(500);if(await p.evaluate(()=>document.body.classList.contains('has-res')))miss.push('시험의 처음 분석이 결과를 냈어요');
  const t=await p.innerText('#fbBox');if(!/뛰는 순간을 직접 골라도 돼요/.test(t))miss.push('직접 고르는 칸이 없어요: '+t.slice(0,60));
  const c=await fix(p,[['도약 순간',4.43]]);done(c,miss);near(c,TRUE.lj,miss);if(!c.res)miss.push('결과 화면이 안 나와요');if(c.undo)miss.push('돌아갈 처음 분석이 없는데 취소가 보여요');
  if(!await p.waitForFunction(async()=>{const d=await new Promise(r=>{const q=indexedDB.open('pec-lib',1);q.onsuccess=()=>r(q.result)}),a=await new Promise(r=>{const q=d.transaction('items').objectStore('items').getAll();q.onsuccess=()=>r(q.result)});d.close();return a.length===1&&a[0].fix?.['도약 순간']>4},null,{timeout:8000}).catch(()=>0))miss.push('라이브러리에 저장되지 않았어요');return p},
 '고치기 칸은 영상 바로 아래에 있고, 고치는 동안 영상이 계속 보여요':async miss=>{
  let last;for(const [size,clip,n] of [[[390,664],VID,'폰'],[[390,664],TALL,'폰, 세로 영상'],[[320,568],TALL,'작은 폰, 세로 영상'],[[1280,800],VID,'컴퓨터']]){
   const p=last=await open(miss,{ev:'lj'},{size,clip});await wrong(p,'lj',0);
   const g=await p.evaluate(()=>{const q=i=>document.getElementById(i).getBoundingClientRect(),c=q('ctrl'),f=q('fbBox');return {gap:f.top-c.bottom,h:document.querySelector('#fbBox summary').offsetHeight,open:document.getElementById('fbBox').open}});
   if(g.open||g.gap<0||g.gap>24||g.h<44)miss.push(`${n}: 영상 조작 단추 바로 아래가 아니에요 ${JSON.stringify(g)}`);
   await p.click('#fbBox summary');await p.waitForTimeout(900);
   const see=()=>p.evaluate(()=>{const s=document.getElementById('player').getBoundingClientRect(),nav=document.querySelector('nav').getBoundingClientRect().bottom,row=[...document.querySelectorAll('#fbKeys button[data-j]')].filter(e=>{const r=e.getBoundingClientRect(),q=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return r.height>=43.5&&q===e}).length,W=document.documentElement;
     return {video:s.top>=nav-2&&s.bottom<=innerHeight,row,wide:W.scrollWidth-W.clientWidth}});
   const a=await see();if(!a.video||a.row<1||a.wide)miss.push(`${n}, 열었을 때: ${JSON.stringify(a)}`);
   await p.evaluate(()=>{const r=document.getElementById('fbApply').getBoundingClientRect();scrollBy({top:r.bottom-innerHeight+20,behavior:'instant'})});await p.waitForTimeout(250);
   const c=await see();if(!c.video||c.row<2)miss.push(`${n}, 아래로 내렸을 때: ${JSON.stringify(c)}`);
   if(process.env.SHOTS)await p.screenshot({path:`${process.env.SHOTS}_${size[0]}_${clip===TALL?'tall':'wide'}.png`});
   // while something is typed the video makes room (the keyboard covers half of a phone)
   await p.focus('#fbMemo');if(await p.evaluate(()=>getComputedStyle(document.getElementById('stage')).position)!=='relative')miss.push(`${n}: 글을 적을 때 영상이 자리를 비켜 주지 않아요`);
   if(clip!==VID||size[0]>390)await p.context().close()}
  return null}
};
const only=process.argv[2],todo=Object.entries(C).filter(([n])=>!only||n.includes(only)),N=todo.length;let bad=0;
await Promise.all(Array.from({length:+process.env.PAR||3},async()=>{while(todo.length){const [n,f]=todo.shift(),miss=[];let p;const T=Date.now();try{p=await f(miss)}catch(e){miss.push('중단: '+e.message.split('\n')[0].slice(0,200))}
  if(miss.length)bad++;console.log((miss.length?`  틀림: ${n}: ${miss.join(' / ')}`:`  통과: ${n}`)+` (${((Date.now()-T)/1000).toFixed(0)}초)`);await p?.context().close()}}));
await b.close();srv.close();fs.rmSync(tmp,{recursive:true,force:true});
console.log(`\n요약: ${N}개 중 ${bad}개 실패`);process.exit(bad?1:0);
