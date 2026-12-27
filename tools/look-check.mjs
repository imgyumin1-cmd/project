// 「내 영상에서 보기」: does the button next to a remark lead to the moment it is about, in the athlete's own clip, and do
// the lines there say what the coach says?
//   node tools/look-check.mjs                    everything (uses tests/fixtures; needs ffmpeg and playwright with chromium)
//   node tools/look-check.mjs 팔                 only the faults and the parts of the page whose name contains the word
//   OUT=<folder> node tools/look-check.mjs 팔    also writes these pictures, with a figure drawn over the blank clip:
//                                                look at them after changing a line or a word (seeMarks, SEEN)
// Every fault of coach-check.mjs is put into the good movements, once as filmed and once mirrored. The clip is blank but
// for stripes that spell the number of the frame, so that the check can tell which frame is really on the screen.
// Exit code 1 if something is wrong.
import {createRequire} from 'module';import http from 'http';import fs from 'fs';import path from 'path';import os from 'os';import {execFileSync} from 'child_process';
import {R,load,wrong,measure,LJ,MB} from './faults.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=path.resolve(process.env.SITE||path.join(path.dirname(new URL(import.meta.url).pathname),'..')),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'look-')),OUT=process.env.OUT,word=process.argv[2]||'';if(OUT)fs.mkdirSync(OUT,{recursive:true});
let bad=0;const tell=(n,miss)=>{if(miss.length)bad++;console.log(`${miss.length?'틀림':'맞음'}  ${n}${miss.length?'\n        '+[...new Set(miss)].slice(0,12).join('\n        '):''}`)};
// nobody is ever found by this engine: the analyses here come from the fixtures' joints
const STUB='export const FilesetResolver={forVisionTasks:async()=>({})};export const PoseLandmarker={createFromOptions:async()=>({detectForVideo:()=>({landmarks:[],worldLandmarks:[]}),detect:()=>({landmarks:[],worldLandmarks:[]}),close(){},setOptions:async()=>{}})};export class DrawingUtils{}';
const types={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm','.mp4':'video/mp4','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);if(u==='/vision_bundle.mjs'){r.writeHead(200,{'content-type':'text/javascript'});r.end(STUB);return}
  fs.readFile(path.join(root,u==='/'?'index.html':u),(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(u)]||(u==='/'?'text/html':'application/octet-stream')});r.end(d)})}).listen(0);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});   // the 302 cm athlete is 3D
const FPS=30,BITS=10;
function clip(m){ // stripe k is light where bit k of the frame's number is set (never as dark as a black bar)
  const dur=Math.ceil(m.fr.at(-1).t+1.5),f=path.join(tmp,`${m.W}x${m.H}_${dur}.mp4`);
  if(!fs.existsSync(f))execFileSync('ffmpeg',['-loglevel','error','-y','-f','lavfi','-i',`color=c=gray:s=${BITS*2}x16:r=${FPS}:d=${dur},format=yuv420p,geq=lum='80+110*mod(floor(N/pow(2,floor(X/2))),2)':cb=128:cr=128,scale=${Math.round(m.W/2)*2}:${Math.round(m.H/2)*2}:flags=neighbor,setsar=1`,'-g','15','-pix_fmt','yuv420p',f]);return f}
// flip: as the engine would read the same clip mirrored, so the left arm is a right one then
const PAIR=j=>j===0?0:j<4?j+3:j<7?j-3:j%2?j+1:j-1;
const joints=(m,fr,flip)=>fr.map(f=>{const a=x=>x&&(flip?x.map((_,j)=>x[PAIR(j)]):x);return {t:f.t,...(f.bad?{bad:1}:{}),p:f.p?a(f.p).map(q=>({x:(flip?m.W-q[0]:q[0])/m.W,y:q[1]/m.H,z:0,visibility:q[2]})):null,w:f.w?a(f.w).map(q=>({x:(flip?-1:1)*q[0],y:q[1],z:q[2],visibility:q[3]})):null}});
async function open(m,miss,{w=390,h=844,calm,before,model}={}){
  const phone=Math.min(w,h)<700,p=await (await b.newContext({serviceWorkers:'block',viewport:{width:w,height:h},deviceScaleFactor:phone?2:1,isMobile:phone,hasTouch:phone,reducedMotion:calm?'reduce':'no-preference'})).newPage();
  p.on('pageerror',e=>miss.push('page error: '+e.message));p.on('console',c=>(/^see /.test(c.text())||!model&&/302 cm athlete/.test(c.text()))&&miss.push(c.text().slice(0,200)));if(model)await p.route('**/model.js*',model);
  await p.addInitScript(BITS=>{ // every picture of the clip that is painted for the view (seeV) or a button (288 x 288): which frame it is
    const o=CanvasRenderingContext2D.prototype.drawImage,c=document.createElement('canvas');c.width=BITS;c.height=1;const g=c.getContext('2d',{willReadFrequently:true});window.__shown=[];
    CanvasRenderingContext2D.prototype.drawImage=function(im,...a){const q=this.canvas;if(q.id==='seeV'&&im?.id!=='vid')(window.__drawn=window.__drawn||[]).push({t:window.__see.now.t,e:window.__see.now.e});if(im?.id==='vid'&&(q.id==='seeV'||q.width===288&&q.height===288)){o.call(g,im,0,0,BITS,1);const D=g.getImageData(0,0,BITS,1).data;let n=0;for(let i=0;i<BITS;i++)if(D[4*i]>135)n|=1<<i;window.__shown.push({n,pic:q.id!=='seeV',e:q.id==='seeV'?window.__now?.():0})}return o.call(this,im,...a)};
    window.__urls=new Set();const mk=URL.createObjectURL,rm=URL.revokeObjectURL;URL.createObjectURL=x=>{const u=mk.call(URL,x);if(x.type==='image/jpeg')window.__urls.add(u);return u};URL.revokeObjectURL=u=>{window.__urls.delete(u);rm.call(URL,u)}},BITS);
  if(before)await p.addInitScript(before);
  await p.goto(`http://localhost:${srv.address().port}/#debug`);await p.waitForFunction(()=>/준비 완료/.test(document.getElementById('st').textContent),null,{timeout:60000});
  await p.evaluate(()=>{let e=0;window.__now=()=>e;const s=window.__see;/* how far the lines are in as a picture is painted */Object.defineProperty(window,'__e',{get:()=>s.now?.e??0});window.__now=()=>window.__e});
  await video(p,m);return p}
async function video(p,m){await p.evaluate(e=>document.querySelector(`#evs button[data-ev="${e}"]`).click(),m.ev);await p.evaluate(e=>{for(const [k,x] of [['rec',e==='lj'?'210':'7'],['sex','여'],['ht','163']])document.getElementById(k).value=x},m.ev);
  await p.setInputFiles('#file',clip(m));await p.waitForFunction(()=>!document.getElementById('go').disabled,null,{timeout:60000})}
const LJF=['lj_302cm_side_recheck.json','lj_leaves_frame_recheck.json'],MBF='mb_side_recheck.json';
// ---------- the lines ----------
const NAME={to:'도약 순간',la:'착지',cr:'가장 낮은 자세 (밀기 직전)',kn:'준비 (가장 낮은 자세)',rel:'공 놓는 순간'};
const RELS={ // when the picture must be, in seconds from take-off (to), landing (la), the lowest point (cr, kn) or the release (rel)
 lj:{depth:['cr',-.2,.2],chest:['to',-.7,.02],pause:['cr',-.1,.5],back:['to',-1.6,-.1],front:['to',-.1,.1],power:['to',-.6,.1],beat:['to',-.5,0],center:['to',-.12,.02],angle:['to',-.02,.15],push:['to',-.11,.11],legs:['la',-.35,.02],'together.armsUp':['la',-.12,.1],together:['la',-.6,.1],fold:['la',-.12,.12],reach:['la',-.1,.1],hand:['la',-.02,1.2]},
 mb:{legs:['kn',-.2,.2],over:['rel',-1.5,-.05],order:['rel',-.8,.07],body:['rel',-.12,.12],angle:['rel',-.1,.1],arm:['rel',-.1,.1],head:['rel',-.12,.12],'feet.lift':['rel',-.5,.1],'feet.after':['rel',.05,1.2],'feet.slide':['rel',-.6,.6]}};
// Where the green part lies, seen from what is there now: turned forward and up (+) or back and down (-) round the point
// both start from, higher (up), lower (down), further on (fwd), the same way but longer (long)
const WAY={lj:{'back.small':'-','front.low':'+','power.weak':'+','beat.early':'-','beat.late':'+','chest.up':'-','fold.open':'-','fold.high':'-','together.armsUp':'-','together.armsFirst':'+','together.armsLate':'-','depth.shallow':'down','depth.deep':'up','legs.behind':'fwd','reach.under':'fwd','angle.high':'-','angle.low':'+'},
 mb:{'legs.still':'down','head.down':'+','angle.high':'-','angle.low':'+','arm.bent':'long','feet.lift':'down'}};
const dn=(a,b,D)=>Math.atan2((b[0]-a[0])*D,b[1]-a[1])*R,turn=(a,b)=>{let d=b-a;d-=360*Math.round(d/360);return d},len=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function sense(o,m,s){ // what is wrong with the picture of one remark, in words
  const key=`${o.id}.${o.why}`,D=s.D,B=s.B,out=[],it=k=>o.items.filter(q=>q.k===k),me=it('me')[0]?.p,go=it('go')[0]?.p,way=WAY[m.ev][key],n=`${key}: `;
  if(!o.items.length)return [n+'선이 하나도 없어요'];
  if(way){
    if(it('fan').length){const f=it('fan')[0],e=it('arr')[0].b,mid=[(f.a[0]+f.b[0])/2,(f.a[1]+f.b[1])/2],d=turn(dn(f.c,e,D),dn(f.c,mid,D));if(!(way==='+'?d>1:d<-1))out.push(n+`좋은 방향이 반대쪽에 있어요 (${d.toFixed(0)}도)`)}
    else if(way==='long'){if(len(go[0],go.at(-1))-len(me[0],me.at(-1))<.01*B)out.push(n+'되어야 할 팔이 지금보다 길지 않아요')}
    else if(way==='+'||way==='-'){const d=turn(dn(me[0],me.at(-1),D),dn(go[0],go.at(-1),D));if(!(way==='+'?d>3:d<-3))out.push(n+`초록 선이 반대쪽에 있어요 (${d.toFixed(0)}도)`)}
    else{const a=way==='fwd'||key==='feet.lift'?me.at(-1):me[0],g=go.at(-1),d=way==='fwd'?(g[0]-a[0])*D:way==='down'?g[1]-a[1]:a[1]-g[1];if(!(d>.01*B))out.push(n+`초록 선이 반대쪽에 있어요 (${(d/B).toFixed(2)})`)}
  }else if(o.id==='center'){const c=it('ctr')[0].c,d=(q)=>(q-c.X)*D;if(o.why==='fwd'?!(d(c.b)<0):!(d(c.a)>0))out.push(n+'중심이 딱 좋은 자리 안에 그려져 있어요')}
  else if(o.id==='push'||o.id==='body'){const r=it('ring')[0].p,i=me.findIndex(q=>len(q,r)<1),bend=(a,b,c)=>Math.abs(turn(dn(b,a,1),dn(b,c,1)));if(!(i>0&&i<me.length-1&&bend(me[i-1],me[i],me[i+1])<172))out.push(n+'굽은 관절에 동그라미가 없어요');if(!(bend(go[0],go[1],go[2])>=120))out.push(n+'되어야 할 선이 곧지 않아요')}
  else if(o.id==='hand'){const r=it('ring')[0].p,q=it('me')[0].p;if(!((q[0][0]-r[0])*D>.05*B)||len(q[0],q[1])<.05*B)out.push(n+'닿은 곳이 발 뒤에 없어요')}
  else if(o.id==='order'){const q=it('num');if(q.map(x=>x.w).join('')!=='123'||!(q[0].p[1]>q[1].p[1]&&q[1].p[1]>q[2].p[1]))out.push(n+'1, 2, 3이 아래에서 위로 가지 않아요')}
  else if(o.id==='pause'){if(!(o.stop?.[1]-o.stop?.[0]>=.03)||o.stop[1]<o.t-.05||o.stop[0]>o.t+.05)out.push(n+'멈춘 시간이 없어요')}
  else if(o.id==='over'){if(len(it('arr')[0].a,it('arr')[0].b)<.08*B)out.push(n+'손과 공 자리가 같아요')}
  else if(o.id==='feet'){if(len(it('dot')[0].p,go.at(-1))<.05*B)out.push(n+'발이 처음 자리에 있어요')}
  else if(o.st!=='good')out.push(n+'점검 표에 없는 지적이에요 (look-check.mjs의 WAY)');
  const [ref,x0,x1]=RELS[m.ev][key]||RELS[m.ev][o.id]||[],t=o.t-s.keys.find(k=>k[0]===NAME[ref])?.[1];if(!(t>=x0-1e-6&&t<=x1+1e-6))out.push(n+`다른 순간이에요 (${t.toFixed(2)}초)`);
  if(!(o.t-o.t0>=.25&&o.t-o.t0<=1.6)||!(o.rate>=.2&&o.rate<=.5))out.push(n+`다시 보기가 ${(o.t-o.t0).toFixed(2)}초, ${o.rate}배예요`);
  // what is drawn as the athlete's own body lies on it, in the very picture it stops at. (Which way the body flies off is
  // drawn from where it was at take-off, the line of a landing on the hands lies on the floor.)
  if(!(m.ev==='lj'&&o.id==='angle'||o.id==='center')){const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2],q=o.body,on=[...q,...[[7,8],[11,12],[15,16],[19,20],[23,24],[27,28]].map(([a,b])=>mid(q[a],q[b]))];on.push(mid(on[35],on[36]));
    const own=[...(o.id==='hand'?[]:it('me').flatMap(x=>x.p)),...[...it('dot'),...it('ring')].filter(x=>x.q==='me').map(x=>x.p),...it('num').map(x=>x.p)],off=Math.max(...own.map(a=>Math.min(...on.map(b=>len(a,b)))));if(!(off<.012*B))out.push(n+`지금 자세의 선이 멈춘 장면의 몸에서 벗어나 있어요 (${(off/B).toFixed(2)})`)}
  if(!o.when||o.id!=='center'&&!['me','go'].every(k=>o.words.some(w=>w.q===k))||o.words.some(w=>!w.t||/undefined|NaN/.test(w.t)))out.push(n+'글이 비었어요');
  return out}
async function lines(file,cases,tag,part=''){
  const miss=[],m=load(file),p=await open(m,miss,{w:1000,h:900});
  if(OUT)await p.evaluate(()=>{ // a figure made of the analysed joints stands in for the athlete
    const o=CanvasRenderingContext2D.prototype.drawImage;CanvasRenderingContext2D.prototype.drawImage=function(im,...a){if(im?.id!=='vid'||a.length!==4||!window.__k){return o.call(this,im,...a)}
      const [X,Y,W,H]=a,p=window.__see.of.fr[window.__k].p,d=window.__see.of,q=i=>[X+p[i].x*W,Y+p[i].y*H],B=d.sc.bodyPx*W/d.s.W,L=(w,c,...j)=>{this.beginPath();j.forEach((i,n)=>{const r=Array.isArray(i)?[(q(i[0])[0]+q(i[1])[0])/2,(q(i[0])[1]+q(i[1])[1])/2]:q(i);n?this.lineTo(...r):this.moveTo(...r)});this.lineCap=this.lineJoin='round';this.strokeStyle=c;this.lineWidth=w*B;this.stroke()};
      this.fillStyle='#808080';this.fillRect(X,Y,W,H);const N=d.s.side!=='R',odd=[11,13,15,23,25,27,29,31],even=odd.map(i=>i+1);
      for(const [s,c] of [[N?even:odd,'#5d6470'],[N?odd:even,'#aab0bb']]){L(.075,c,s[3],s[4],s[5]);L(.05,c,s[5],s[6],s[7]);L(.05,c,s[0],s[1],s[2])}L(.15,'#8d94a1',[11,12],[23,24]);{const s=N?odd:even;L(.05,'#aab0bb',s[0],s[1],s[2])}
      const h=[(q(7)[0]+q(8)[0])/2,(q(7)[1]+q(8)[1])/2];this.beginPath();this.arc(h[0],h[1],.068*B,0,7);this.fillStyle='#c3c8d1';this.fill()}});
  const go=(fr,flip,pic)=>p.evaluate(async([fr,e,f,pic])=>{
    const S=window.__see;let d;try{d=S.marks(fr,e,f)}catch(x){return {err:x.message}}
    const list=S.list.map(({x,m})=>({id:x.id,why:x.why,st:x.st,lv:x.lv,i:m.i,t:d.s.t[m.i],t0:d.s.t[m.a],rate:m.rate,when:m.when,stop:m.stop,items:m.items,words:m.words,body:d.fr[m.i].p.map(q=>[q.x*d.s.W,q.y*d.s.H])}));
    await document.fonts.load('800 16px "Pretendard Variable"',list.flatMap(o=>o.words.map(w=>w.t)).join('')+'123중심딱좋음앞뒤');
    // the words at three sizes: a phone, a very small one, a computer
    S.list.forEach((o,j)=>{if(o.x.st==='good')return;list[j].say=[[390,390,2],[320,256,2],[600,620,1]].map(([w,h,u])=>{const c=document.createElement('canvas');c.width=w*u;c.height=h*u;window.__k=o.m.i;const r=S.paint(o,c.getContext('2d'),u);if(pic&&w===390)list[j].png=c.toDataURL('image/png');return {w:w*u,h:h*u,b:r}})});
    return {num:{look:d.num.look},keys:d.keys.map(k=>[k.n,d.fr[k.i].t]),D:d.num.dir||1,B:d.sc.bodyPx,list}},[joints(m,fr,flip),m.ev,m.fps,pic]);
  measure(m,await go(m.fr));let n=0;
  for(const [name,want,fault] of cases){if(word&&!name.includes(word))continue;
    const fr=wrong(m,fault),r=await go(fr,false,OUT),say=x=>miss.push(`${name} → ${x}`);if(r.err){say(r.err);continue}
    const ids=want.split(' ').filter(w=>w[0]!=='!').map(w=>w.split(':')[0]);if(ids.length&&!r.list.some(o=>ids.includes(`${o.id}/${o.why}`)))say('지적에 버튼이 없어요: '+ids.join(' '));
    for(const o of r.list){if(o.st==='good')continue;n++;sense(o,m,r).forEach(say);
      for(const {w,h,b} of o.say){if(!b)continue;b.forEach((x,i)=>{if(x.x<0||x.y<0||x.x+x.w>w||x.y+x.h>h)say(`${o.id}.${o.why}: 글이 그림 밖으로 나가요 (${x.t})`);for(const y of b.slice(0,i))if(x.x<y.x+y.w&&x.x+x.w>y.x&&x.y<y.y+y.h&&x.y+x.h>y.y)say(`${o.id}.${o.why}: 글끼리 겹쳐요 (${x.t}, ${y.t})`)})}
      if(OUT&&o.png)fs.writeFileSync(path.join(OUT,`${tag}_${name.replace(/ /g,'_')}_${o.id}.${o.why}.png`),Buffer.from(o.png.split(',')[1],'base64'))}
    // the same movement the other way round gives the same picture the other way round. (Not tried where a leg is thrown
    // forward within .05 s: that is right on the edge of what the page takes for a real foot. No filmed jump or throw,
    // 19 of them, was read differently mirrored, 2026-12-27.)
    if(name==='다리가 뒤에 남았다가 닿으면서 앉음')continue;
    const f=await go(fr,true);if(f.err){say('거울: '+f.err);continue}
    const flat=(o,x)=>JSON.stringify(o.items,(k,q)=>Array.isArray(q)&&q.length===2&&typeof q[0]==='number'?[Math.round(x(q[0])),Math.round(q[1])]:k==='c'&&q?.X!=null?Object.fromEntries(Object.entries(q).map(([a,z])=>[a,'XlabR'.includes(a)||a==='r'?Math.round(x(z)):a==='D'?0:Math.round(z)])):typeof q==='number'?Math.round(q):q);
    for(const o of r.list){const g=f.list.find(q=>q.id===o.id);if(!g||g.why!==o.why){if(o.st!=='good')say(`${o.id}.${o.why}: 거울로 뒤집으면 지적이 달라요`);continue}
      if(g.i!==o.i||flat(o,x=>x)!==flat(g,x=>m.W-x)){const A=JSON.parse(flat(o,x=>x)),Z=JSON.parse(flat(g,x=>m.W-x)),far=(a,z)=>typeof a==='number'?Math.abs(a-z)>.012*r.B:a&&typeof a==='object'?!z||Object.keys(a).some(k=>far(a[k],z[k])):a!==z;if(g.i!==o.i||far(A,Z))say(`${o.id}.${o.why}: 거울로 뒤집으면 그림이 달라요`)}}}
  await p.context().close();return [`${file.replace('_recheck.json','')}${part}: 지적 ${n}개의 순간과 선, 글이 코치의 말과 맞고, 거울로 뒤집어도 같아요`,miss]}
// ---------- the page ----------
const A=load(LJF[0]),fault=(...n)=>(m,k)=>n.forEach(w=>LJ.find(c=>c[0]===w)[2](m,k));
const MANY=fault('중심이 앞으로 많이 쏠림','팔을 조금만 휘두름','몸이 안 접힘');
async function shown(miss,o){ // the page with a jump that has a lot wrong with it
  const m=structuredClone(A),p=await open(m,miss,o);
  measure(m,await p.evaluate(([fr,e,f])=>{const d=window.__see.marks(fr,e,f);return {num:{look:d.num.look},keys:d.keys.map(k=>[k.n,d.fr[k.i].t])}},[joints(m,m.fr),m.ev,m.fps]));
  p.fr=joints(m,wrong(m,MANY));p.m=m;await p.evaluate(()=>{window.__shown.length=0});
  await p.evaluate(([fr,e,f])=>window.__inject(fr,e,f).then(()=>0),[p.fr,m.ev,m.fps]);return p}
const list=p=>p.evaluate(()=>window.__see.list.map(({x,m,pic,u})=>({id:x.id,n:x.n,say:x.say,how:x.how,st:x.st,pic,u:!!u,when:m.when,i:m.i,t:window.__see.of.s.t[m.i],t0:window.__see.of.s.t[m.a],rate:m.rate})));
// the number of the frame that is on the screen at time t (a time right between two may show either)
const isAt=(n,t)=>n===Math.floor(t*FPS+.05)||n===Math.floor(t*FPS-.05);
const stopped=p=>p.waitForFunction(()=>window.__see.now?.e===1,null,{timeout:20000}),frames=p=>p.evaluate(()=>window.__shown.splice(0)),press=(p,s)=>p.evaluate(s=>document.querySelector(s).click(),s);
const vid=p=>p.evaluate(()=>{const v=document.getElementById('vid');return {t:v.currentTime,rate:v.playbackRate,paused:v.paused}});
const cases={
 '누르면 그 순간 조금 앞에서부터 천천히 나오고, 딱 그 장면에서 멈춰서 선을 그려요':async miss=>{
  const p=await shown(miss),o=(await list(p)).find(x=>x.st!=='good'),top=p.locator('#topFix [data-see]').first();await frames(p);
  await top.scrollIntoViewIfNeeded();const id=await top.getAttribute('data-see'),x=(await list(p)).find(q=>q.id===id);
  for(const [what,go] of [['단추',()=>top.tap()],['다시 보기',()=>p.locator('#seeA').tap()],['그림',()=>p.locator('#seeV').tap()]]){
    await frames(p);const s=Date.now();await go();await p.waitForFunction(()=>window.__see.now&&window.__see.now.e<1,null,{timeout:5000}).catch(()=>0);const mid=await vid(p);await stopped(p);const ms=Date.now()-s,f=await frames(p),run=f.filter(q=>!q.e),end=f.filter(q=>q.e),v=await vid(p);
    if(run.length<5||run[0].n<Math.floor(x.t0*FPS)-1||run[0].n>x.t0*FPS+.35*FPS)miss.push(`${what}: 그 순간 앞부터 나오지 않아요 (${run.map(q=>q.n).join(' ')}, ${(x.t0*FPS).toFixed(1)}부터)`);
    if(run.some((q,i)=>i&&q.n<run[i-1].n)||run.some(q=>q.n>Math.floor(x.t*FPS+.05)))miss.push(`${what}: 장면이 앞뒤로 튀거나 그 순간을 지나쳐요 (${run.map(q=>q.n).join(' ')})`);
    if(!end.length||!end.every(q=>isAt(q.n,x.t)))miss.push(`${what}: 다른 장면에서 멈춰요 (${end.at(-1)?.n}, 맞는 장면 ${(x.t*FPS).toFixed(1)})`);
    if(Math.abs(mid.rate-x.rate)>1e-6||!v.paused||Math.abs(v.t-x.t)>.02)miss.push(`${what}: 느리게 나오지 않거나 멈추지 않아요 (${JSON.stringify(mid)} ${JSON.stringify(v)})`);
    if(ms>((x.t-x.t0)/x.rate+3.5)*1000)miss.push(`${what}: 너무 오래 걸려요 (${ms}ms)`)}
  return p},
 '지적마다 단추가 있고, 단추의 사진과 이름, 글, 멈춘 장면이 모두 그 지적이에요':async miss=>{
  const p=await shown(miss),L=await list(p),pics=(await frames(p)).filter(q=>q.pic),want=L.filter(x=>x.pic).sort((a,c)=>a.i-c.i);
  if(L.filter(x=>x.st!=='good').length<4||!L.some(x=>x.id==='center'))miss.push('시험할 지적이 모자라요: '+L.map(x=>x.id).join(' '));
  if(pics.length!==want.length||!want.every((x,i)=>isAt(pics[i].n,x.t)))miss.push(`단추 사진이 다른 장면이에요 (${pics.map(q=>q.n).join(' ')} / ${want.map(x=>(x.t*FPS).toFixed(1)).join(' ')})`);
  const fix=await p.evaluate(()=>[...document.querySelectorAll('#steps .cq')].map(c=>({n:c.querySelector('.h b').textContent,b:c.querySelectorAll('.seeb').length,img:c.querySelector('.seeb img')?.naturalWidth||0,name:c.querySelector('.seeb')?.innerText.replace(/\s+/g,' ').trim(),all:c.querySelector('.seeb')?.textContent})));
  for(const c of fix){const x=L.find(q=>q.n===c.n);if(c.b!==1||c.img!==288||!c.name.includes(x?.when)||!c.all.includes(x?.n))miss.push(`「${c.n}」 카드의 단추가 이상해요: ${JSON.stringify(c)}`)}
  if(fix.length!==L.filter(x=>x.st!=='good').length)miss.push('고칠 점 카드와 지적의 수가 달라요');
  // every button of the results opens its own remark
  const all=await p.evaluate(()=>[...document.querySelectorAll('#topFix [data-see],#ctr [data-see],#steps [data-see]')].map((e,i)=>{e.dataset.k=i;return [i,e.dataset.see,e.closest('#topFix,#ctr,#steps').id]}));
  for(const c of ['topFix','ctr','steps'])if(!all.some(a=>a[2]===c))miss.push(c+'에 단추가 없어요');
  const see=()=>p.evaluate(()=>({t:document.getElementById('seeT').textContent,say:document.getElementById('seeSay').textContent,how:document.getElementById('seeHow').textContent,when:document.getElementById('seeWhen').textContent,n:document.getElementById('seeN').textContent}));
  const right=async(x,what)=>{await stopped(p);const s=await see(),f=(await frames(p)).at(-1);if(s.t!==x.n||s.say!==x.say||s.how!==x.how||!s.when.includes(x.when)||!s.when.includes(x.t.toFixed(2)))miss.push(`${what}: 「${x.n}」인데 ${JSON.stringify(s)}`);if(!isAt(f.n,x.t))miss.push(`${what}: 「${x.n}」인데 다른 장면이에요`)};
  await p.emulateMedia({reducedMotion:'reduce'});
  for(const [k,id,card] of all){await press(p,`[data-k="${k}"]`);await right(L.find(x=>x.id===id),card);await press(p,'#seeClose');await p.waitForFunction(()=>!window.__see.now)}
  // from one to the next and back
  await press(p,'#steps [data-see]');const j=L.findIndex(x=>x.id===all.find(a=>a[2]==='steps')[1]);for(let i=j;i>0;i--)await press(p,'#seeP');
  for(let i=0;i<L.length;i++){await right(L[i],'다음');const s=await see();if(s.n!==`${i+1} / ${L.length}`)miss.push('몇 번째인지 틀려요: '+s.n);if(await p.isDisabled('#seeP')!==!i||await p.isDisabled('#seeX')!==(i===L.length-1))miss.push('이전/다음 단추가 처음이나 끝에서 이상해요');if(i<L.length-1)await press(p,'#seeX')}
  await press(p,'#seeP');await right(L.at(-2),'이전');return p},
 '손으로 넘겨 보면 그 장면이 나오고, 그 순간으로 오면 선이 다시 나와요':async miss=>{
  const p=await shown(miss),x=(await list(p)).find(q=>q.id==='fold')||(await list(p)).find(q=>q.st!=='good');await press(p,`#steps [data-see="${x.id}"]`);await stopped(p);await frames(p);
  const T=await p.evaluate(()=>[...window.__see.of.s.t]),to=k=>p.evaluate(k=>{const r=document.getElementById('seeR');r.value=k;r.dispatchEvent(new Event('input',{bubbles:true}))},k),at=k=>p.waitForFunction(k=>{const s=window.__see.now,t=window.__see.of.s.t;return Math.abs(s.t-t[k])<1e-6&&!document.getElementById('vid').seeking},k,{timeout:5000}).then(()=>1,()=>0);
  const [lo,hi]=await p.evaluate(()=>[+document.getElementById('seeR').min,+document.getElementById('seeR').max]);if(!(lo<x.i-5&&hi>=x.i))miss.push(`넘겨 볼 수 있는 폭이 이상해요 ${lo}~${hi}, 그 순간 ${x.i}`);
  for(const k of [lo,x.i-7,hi]){await to(k);if(!await at(k))miss.push(`${k}번째로 안 가요`);await p.waitForTimeout(60);const f=(await frames(p)).at(-1);if(!isAt(f?.n,T[k])||f.e)miss.push(`넘겼는데 다른 장면이거나 선이 남아요 (${f?.n}, ${(T[k]*FPS).toFixed(1)}, ${f?.e})`)}
  // a quick swipe: where the finger stops counts
  await p.evaluate(([a,z])=>{const r=document.getElementById('seeR');for(let k=a;k<=z;k++){r.value=k;r.dispatchEvent(new Event('input',{bubbles:true}))}},[lo,lo+9]);if(!await at(lo+9))miss.push('빨리 넘기면 손을 뗀 곳에서 안 멈춰요');
  await to(x.i);await stopped(p).catch(()=>miss.push('그 순간으로 돌아와도 선이 안 나와요'));
  // let go one frame beside the moment: it is meant
  await to(x.i-1);await at(x.i-1);await p.evaluate(()=>document.getElementById('seeR').dispatchEvent(new PointerEvent('pointerup',{bubbles:true})));await p.waitForFunction(i=>+document.getElementById('seeR').value===i&&window.__see.now.e===1,x.i,{timeout:5000}).catch(()=>miss.push('그 순간 바로 옆에서 손을 떼면 안 붙어요'));
  await p.focus('#seeR');await p.keyboard.press('ArrowLeft');if(!await at(x.i-1))miss.push('키보드로 한 장씩 안 넘어가요');await p.keyboard.press('ArrowRight');await stopped(p).catch(()=>miss.push('키보드로 돌아와도 선이 안 나와요'));
  const val=await p.getAttribute('#seeR','aria-valuetext');if(!/초$/.test(val||''))miss.push('화면 읽어 주는 기기에 시간이 안 나와요: '+val);return p},
 '닫으면 누르던 자리로 돌아와요 (닫기, 키보드, 바깥 누르기, 뒤로 가기)':async miss=>{
  const p=await shown(miss,{w:1280,h:860}),btn=p.locator('#steps .seeb').last(),id=await btn.getAttribute('data-see'),x=(await list(p)).find(q=>q.id===id);await p.selectOption('#rate','0.5');await p.emulateMedia({reducedMotion:'reduce'});
  await btn.scrollIntoViewIfNeeded();await p.waitForTimeout(500);
  for(const [how,close] of [['닫기',()=>p.click('#seeClose')],['Esc',()=>p.keyboard.press('Escape')],['바깥',()=>p.mouse.click(8,8)],['뒤로',()=>p.evaluate(()=>history.back())],['뒤로',()=>p.evaluate(()=>history.back())]]){
    const y=await p.evaluate(()=>scrollY);await btn.click();await stopped(p);await close();await p.waitForFunction(()=>!document.getElementById('seeDlg').open,null,{timeout:4000}).catch(()=>miss.push(how+': 안 닫혀요'));await p.waitForTimeout(250);
    const r=await p.evaluate(()=>({y:scrollY,f:document.activeElement?.dataset?.see,s:history.state,n:window.__see.now,res:document.body.classList.contains('has-res'),url:location.href})),v=await vid(p);
    if(Math.abs(r.y-y)>2||r.f!==id)miss.push(`${how}: 누르던 자리가 아니에요 (${y} → ${r.y}, ${r.f})`);if(r.s||r.n||!r.res||!/#debug$/.test(r.url))miss.push(`${how}: 뒤처리가 덜 됐어요 ${JSON.stringify(r)}`);
    if(!v.paused||v.rate!==.5||Math.abs(v.t-x.t)>.02)miss.push(`${how}: 위 영상이 그 순간에 서 있지 않아요 ${JSON.stringify(v)}`)}
  // closed and opened again at once, twice
  for(let i=0;i<2;i++){await btn.click();await stopped(p);await p.evaluate(()=>{const c=document.getElementById('seeClose');c.click();document.querySelector('#steps .seeb').click()});await p.waitForTimeout(400);
    if(!await p.evaluate(()=>document.getElementById('seeDlg').open&&history.state?.see))miss.push('닫자마자 다시 누르면 저절로 닫혀요');else{await p.evaluate(()=>history.back());await p.waitForTimeout(200);if(await p.evaluate(()=>document.getElementById('seeDlg').open||!!history.state))miss.push('다시 연 다음 뒤로 가기가 안 돼요')}}
  // closed in the middle of the replay: nothing goes on behind it
  await p.emulateMedia({reducedMotion:'no-preference'});await btn.click();await p.waitForTimeout(400);await p.click('#seeClose');await p.waitForTimeout(300);await frames(p);await p.waitForTimeout(700);const v=await vid(p);if((await frames(p)).length||!v.paused||Math.abs(v.t-x.t)>.02)miss.push('보던 중에 닫으면 뒤에서 계속 나와요 '+JSON.stringify(v));return p},
 '재생이 막혔거나 장면을 알려 주지 않는 폰에서도 그 순간까지 보여 줘요':async miss=>{
  let p;for(const [n,before] of [['재생 거부',()=>{HTMLMediaElement.prototype.play=()=>Promise.reject(new DOMException('no','NotAllowedError'))}],['재생해도 멈춰 있음',()=>{HTMLMediaElement.prototype.play=()=>Promise.resolve()}],['장면을 안 알려 줌',()=>{delete HTMLVideoElement.prototype.requestVideoFrameCallback}]]){
    await p?.context().close();p=await shown(miss,{before});const x=(await list(p)).find(q=>q.st!=='good');await frames(p);await press(p,`#steps [data-see="${x.id}"]`);
    if(!await stopped(p).then(()=>1,()=>0)){miss.push(n+': 끝까지 안 가요');continue}
    const f=await frames(p),run=f.filter(q=>!q.e);if(run.length<5||run.some((q,i)=>i&&q.n<run[i-1].n))miss.push(`${n}: 움직임이 안 보여요 (${run.map(q=>q.n).join(' ')})`);if(!isAt(f.at(-1).n,x.t))miss.push(`${n}: 다른 장면에서 멈춰요 (${f.at(-1).n}, 맞는 장면 ${(x.t*FPS).toFixed(1)})`)}
  return p},
 '움직임 줄이기를 켠 기기에서는 곧바로 그 순간을 보여 줘요':async miss=>{
  const p=await shown(miss,{calm:true}),x=(await list(p)).find(q=>q.st!=='good');await frames(p);const s=Date.now();await press(p,`#steps [data-see="${x.id}"]`);await stopped(p);const f=(await frames(p)).filter(q=>q.n>=0);
  if(f.some(q=>!q.e&&q!==f[0])||!isAt(f.at(-1).n,x.t))miss.push('움직임이 나오거나 다른 장면이에요 '+JSON.stringify(f));if(Date.now()-s>2500)miss.push('늦게 나와요');
  // asked for by hand it does play, also while the 302 cm athlete is being fetched behind it (the page may stand still for a moment then)
  const s2=Date.now();await press(p,'#seeA');if(!await p.waitForFunction(()=>window.__see.now?.e<1,null,{timeout:5000}).then(()=>1,()=>0))miss.push('「다시 보기」를 눌러도 시작하지 않아요');if(Date.now()-s2>2500)miss.push('「다시 보기」가 늦게 시작해요');
  await stopped(p);const n=(await frames(p)).filter(q=>q.n>=0).at(-1)?.n;if(!isAt(n,x.t))miss.push('「다시 보기」가 다른 장면에서 끝나요 '+n);
  // … and once the athlete is there, picture after picture
  await p.waitForFunction(()=>window.__see.now?.best,null,{timeout:10000}).catch(()=>miss.push('302cm 선수가 안 와요'));await press(p,'#seeA');await p.waitForFunction(()=>window.__see.now?.e<1,null,{timeout:5000}).catch(()=>0);
  await stopped(p);const m=(await frames(p)).filter(q=>q.n>=0&&!q.e).length;if(m<5)miss.push(`「다시 보기」를 눌러도 안 움직여요 (${m}장)`);return p},
 '분석하는 동안에는 기다려 달라고 하고, 새 분석이 안 돼도 앞 결과의 단추는 그대로 돼요':async miss=>{
  const p=await shown(miss),x=(await list(p)).find(q=>q.st!=='good'),s=`#steps [data-see="${x.id}"]`,small=()=>p.evaluate(s=>document.querySelector(s+' small').textContent,s);
  await p.evaluate(()=>{document.getElementById('from').value='0.5';document.getElementById('to').value='1.3'});
  await press(p,'#go');await p.waitForFunction(()=>!document.getElementById('load').classList.contains('hidden'),null,{timeout:10000});await press(p,s);await press(p,s);
  if(await p.evaluate(()=>document.getElementById('seeDlg').open)||!/분석이 끝난 뒤에/.test(await small()))miss.push('분석 중에 눌렀는데: '+await small());
  await p.waitForFunction(()=>!document.getElementById('go').disabled&&document.getElementById('load').classList.contains('hidden'),null,{timeout:90000});await p.waitForTimeout(2600);
  if(await small()!==x.when)miss.push('단추의 글이 안 돌아와요: '+await small());
  if(!await p.evaluate(()=>document.body.classList.contains('has-res')))return p;
  await frames(p);await press(p,s);if(!await stopped(p).then(()=>1,()=>0))miss.push('분석이 안 된 뒤에 앞 결과의 단추가 안 돼요');else if(!isAt((await frames(p)).at(-1).n,x.t))miss.push('앞 결과인데 다른 장면이에요');return p},
 '나중에 키를 바꾸거나, 저장한 분석을 열거나, 새로 만들어도 단추가 맞아요':async miss=>{
  const p=await shown(miss),good=async what=>{await p.waitForFunction(()=>[...document.querySelectorAll('.seeb img')].every(i=>i.complete),null,{timeout:8000}).catch(()=>0);
    const r=await p.evaluate(()=>[...document.querySelectorAll('#steps .cq')].map(c=>[c.querySelector('.h b').textContent,c.querySelector('.seeb img')?.naturalWidth||0,c.querySelector('[data-see]')?.dataset.see])),L=await list(p);
    if(!r.length||r.some(([n,w,id])=>w!==288||L.find(x=>x.id===id)?.n!==n))miss.push(`${what}: 단추가 빠졌거나 사진이 깨졌어요 ${JSON.stringify(r)}`);
    await frames(p);const x=L.find(q=>q.st!=='good');await p.emulateMedia({reducedMotion:'reduce'});await press(p,`#steps [data-see="${x.id}"]`);if(!await stopped(p).then(()=>1,()=>0))miss.push(what+': 안 열려요');else if(!isAt((await frames(p)).at(-1).n,x.t))miss.push(what+': 다른 장면이에요');await press(p,'#seeClose');await p.waitForTimeout(150)};
  await good('처음');
  for(const h of ['150','181']){await p.fill('#ht',h);await p.dispatchEvent('#ht','change')}await p.waitForTimeout(1500);await good('키를 바꾼 뒤');
  await p.waitForFunction(()=>document.getElementById('libN').textContent==='1',null,{timeout:20000});await press(p,'#newBtn2');await p.waitForTimeout(200);
  const left=await p.evaluate(()=>[window.__see.list.length,window.__urls.size]);if(left[0]||left[1])miss.push('새로 만들기 뒤에 사진이 남아 있어요: '+left);
  await press(p,'#menuBtn');await press(p,'#libBtn');await p.waitForSelector('#libDlg[open]');await p.locator('#libL [data-open]').first().click();await p.waitForFunction(()=>/라이브러리에서 불러왔어요/.test(document.getElementById('st').textContent),null,{timeout:60000});await good('저장한 분석');
  // another video: nothing of the old one is left
  await video(p,p.m);const n=await p.evaluate(()=>[window.__see.list.length,document.body.classList.contains('has-res')]);if(n[0]||n[1])miss.push('새 영상을 골랐는데 앞 분석이 남아요: '+n);return p},
 '작은 폰, 눕힌 폰, 컴퓨터에서 그림과 글이 화면 안에 다 나와요':async miss=>{
  const p=await shown(miss,{calm:true}),L=(await list(p)).filter(x=>x.st!=='good');
  // the name of a button is one line at every width, with the picture and the sign beside it (or the sign on the picture)
  for(const w of [320,344,360,375,384,390,402,412,430,480,568,600,700,768,844,900,1000,1024,1100,1280,1440,1920]){await p.setViewportSize({width:w,height:800});await p.waitForTimeout(40);
    const odd=await p.evaluate(()=>[...document.querySelectorAll('.seeb')].flatMap(e=>{const r=document.createRange();r.selectNodeContents(e.querySelector('b'));const q=[...r.getClientRects()],g=s=>e.querySelector(s).getBoundingClientRect(),i=g('img'),y=g('svg'),t=r.getBoundingClientRect(),out=[];
      if(new Set(q.map(x=>Math.round(x.top))).size!==1)out.push('이름이 여러 줄');if(t.left<i.right+4||t.right>e.getBoundingClientRect().right-4||y.left<t.right+2&&y.right>i.right)out.push('글이 사진이나 표시와 겹쳐요');if(Math.abs(i.width-i.height)>1||i.width<70)out.push('사진이 찌그러져요');return out}));if(odd.length)miss.push(`폭 ${w}: 단추가 이상해요 (${[...new Set(odd)]})`)}
  for(const [w,h] of [[320,568],[360,740],[375,553],[390,844],[568,320],[844,390],[768,1024],[1280,720],[1920,1080]]){await p.setViewportSize({width:w,height:h});await p.waitForTimeout(80);
    const btns=await p.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,...[...document.querySelectorAll('.seeb')].flatMap(b=>{const r=b.getBoundingClientRect();return [b.scrollWidth-b.clientWidth,Math.max(0,r.right-innerWidth),r.height<44?99:0]})]);if(btns.some(q=>q>1))miss.push(`${w}×${h}: 단추가 화면 밖으로 나가요 ${btns}`);
    await press(p,`#steps [data-see="${L[0].id}"]`);
    for(let j=0;j<L.length;j++){await p.waitForFunction(()=>window.__see.now.on===window.__see.now.own);await stopped(p);await p.waitForTimeout(60);
      const r=await p.evaluate(()=>{const g=e=>{const r=document.getElementById(e).getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]},d=document.getElementById('seeDlg'),b=document.getElementById('seeB');
        return {d:g('seeDlg'),v:g('seeV'),say:g('seeSay'),b:g('seeB'),c:[document.getElementById('seeV').width,document.getElementById('seeV').height,devicePixelRatio],out:['seeClose','seeA','seeP','seeX','seeR'].filter(e=>{const q=g(e);return q[0]<-1||q[1]<-1||q[2]>innerWidth+1||q[3]>innerHeight+1||q[3]-q[1]<43}),wide:Math.max(d.scrollWidth-d.clientWidth,b.scrollWidth-b.clientWidth),said:window.__see.now.said?.map(x=>[x.x,x.y,x.x+x.w,x.y+x.h])||[],t:document.getElementById('seeT').textContent}});
      const n=`${w}×${h} 「${r.t}」`;if(r.out.length||r.wide>1||r.d[0]<-1||r.d[2]>w+1||r.d[3]>h+1)miss.push(`${n}: 화면 밖으로 나가거나 너무 작아요 ${r.out} ${r.wide}`);
      if(Math.min(r.v[2]-r.v[0],r.v[3]-r.v[1])<Math.min(w,h)*.44)miss.push(`${n}: 그림이 너무 작아요 ${r.v.map(Math.round)}`);
      // the reason is there without scrolling (on the smallest screens at least its first line)
      if(r.say[1]+22>r.b[3])miss.push(`${n}: 이유가 안 보여요`);
      if(Math.abs(r.c[0]-(r.v[2]-r.v[0])*r.c[2])>2||Math.abs(r.c[1]-(r.v[3]-r.v[1])*r.c[2])>2)miss.push(`${n}: 그림이 흐리거나 찌그러져요 ${r.c}`);if(r.said.some(q=>q[0]<0||q[1]<0||q[2]>r.c[0]||q[3]>r.c[1]))miss.push(`${n}: 그림 안의 글이 잘려요`);
      // what lies under the switch, first of the own clip, then of the 302 cm athlete
      const under=()=>p.evaluate(()=>{const s=window.__see.now,c=document.getElementById('seeV'),W=document.getElementById('seeW'),q=W.getBoundingClientRect(),r=c.getBoundingClientRect(),n=[(q.left-r.left)*devicePixelRatio,(q.top-r.top)*devicePixelRatio,(q.right-r.left)*devicePixelRatio,(q.bottom-r.top)*devicePixelRatio],k=c.width/s.z.w,d=s.on.d,out=[];if(!q.width)return ['단추가 없어요'];if(q.left<r.left||q.right>r.right)out.push('단추가 그림 밖');
        for(const x of s.said||[]){if(x.x<n[2]&&x.x+x.w>n[0]&&x.y<n[3]&&x.y+x.h>n[1])out.push(x.t);if(x.x<0||x.y<0||x.x+x.w>c.width||x.y+x.h>c.height)out.push('잘린 글 '+x.t)}if(d.fr[s.m.i].p.some(j=>{const X=(j.x*d.s.W-s.z.x)*k,Y=(j.y*d.s.H-s.z.y)*k;return X>n[0]&&X<n[2]&&Y>n[1]&&Y<n[3]}))out.push('몸');return out});
      let u=await under();if(u.length)miss.push(`${n}: 전환 단추 밑에 가려요 (${u})`);await press(p,'#seeUs');if(!await p.waitForFunction(()=>window.__see.now.on===window.__see.now.best&&window.__see.now.e===1,null,{timeout:15000}).then(()=>1,()=>0))miss.push(n+': 302cm 선수가 안 나와요');else if((u=await under()).length)miss.push(`${n}: 302cm 선수가 전환 단추 밑에 가려요 (${u})`);
      if(!await p.isDisabled('#seeX'))await press(p,'#seeX')}
    await press(p,'#seeClose');await p.waitForTimeout(60)}
  return p},
};
// ---------- the 302 cm athlete ----------
const J3=await import(path.join(root,'jump302.js'));
// its joints as the engine would report them, 60 pictures a second, after a second of standing still
function athlete(){const W=1464,H=1152,k=300,fr=[];
  for(let i=0;i<=(1+J3.END)*60;i++){const t=i/60,q=J3.poseAt(Math.max(0,t-1)),P=[],Z=[],r=q.root,put=(n,a,dx=0)=>{P[n]={x:(220+(a[0]+dx)*k)/W,y:(1010-a[1]*k)/H,z:0,visibility:1};Z[n]={x:a[0]+dx-r[0],y:r[1]-a[1],z:-(a[2]||0),visibility:1}};
    for(let n=0;n<11;n++)put(n,q.head,n===7||n===8?0:.08);[['sh',11],['el',13],['wr',15],['hip',23],['kn',25],['an',27],['he',29],['to',31]].forEach(([s,n])=>{put(n,q['L'+s]);put(n+1,q['R'+s])});
    for(const [s,n] of [['L',17],['R',18]])for(const j of [n,n+2,n+4])put(j,q[s+'wr'].map((x,c)=>x+(x-q[s+'el'][c])*.3));fr.push({t,p:P,w:Z})}
  return fr}
Object.assign(cases,{
 '302cm 선수는 지적마다 그 지적의 순간에 멈추고, 그 자세는 코치가 보기에도 좋은 자세예요':async miss=>{
  const p=await open(A,miss,{w:1000,h:900});if(OUT)await p.evaluate(()=>window.__pic=true);
  const r=await p.evaluate(async fr=>{const S=window.__see,M=await import('/model.js?v=1'),d=S.marks(fr,'lj',60),bend=(a,b,c)=>{const u=[a.x-b.x,a.y-b.y],v=[c.x-b.x,c.y-b.y];return Math.acos((u[0]*v[0]+u[1]*v[1])/Math.hypot(...u)/Math.hypot(...v))*180/Math.PI};
    await document.fonts.load('800 16px "Pretendard Variable"',Object.values(M.SHOW).map(q=>q.say).join('')+'이 방향으로 떠올라요중심딱좋음앞뒤');
    const out=[];for(const key of Object.keys(M.SHOW))for(const D of [1,-1]){const c=M.clip(D),[id,why]=key.split('.'),m=M.marks(c,{x:{id,why},m:{alt:why}},S.span),q=c.fr[m.i].p,o={key,D,t:c.s.t[m.i],t0:c.s.t[m.a],rate:m.rate,knee:bend(q[24],q[26],q[28]),n:m.items.length,words:m.words.map(w=>w.t),off:[],say:[]};
      // the athlete alone: is the body where the lines are going to be?
      const cv=document.createElement('canvas');cv.width=cv.height=600;const g=cv.getContext('2d',{willReadFrequently:true}),z={x:q[24].x-440,y:q[24].y-440,w:880,h:880};M.show(g,z,o.t,D,1);
      for(const it of m.items)for(const [x,y] of it.k==='me'?it.p:it.k==='dot'&&id!=='angle'?[it.p]:[]){const X=(x-z.x)*600/880,Y=(y-z.y)*600/880,px=g.getImageData(Math.round(X)-7,Math.round(Y)-7,15,15).data;let ink=0;for(let i=0;i<px.length;i+=4)if(px[i]>150&&px[i+1]>150)ink++;if(ink<20)o.off.push([Math.round(X),Math.round(Y),ink])}
      for(const [w,h,u,top] of [[390,299,2,.15],[320,256,2,.18],[600,620,1,.08]]){const cv=document.createElement('canvas');cv.width=w*u;cv.height=h*u;o.say.push({w:w*u,h:h*u,b:S.paint({m},cv.getContext('2d'),u,c,top)});if(window.__pic&&w===390&&D>0)o.png=cv.toDataURL('image/png')}out.push(o)}
    return {out,keys:d.keys.map(k=>[k.n,d.fr[k.i].t-1]),coach:d.coach.map(x=>[x.id,x.st,x.why,x.v,x.to])}},athlete());
  // depth: a body of one shape sits a little deeper at the very lowest than the athlete did (77 degrees, the clip reads
  // 85). What is shown is the moment on the way down with the clip's own depth
  const poor=r.coach.filter(c=>c[1]!=='good'&&c[0]!=='depth');if(r.coach.length<14||poor.length)miss.push('선수의 동작에 지적이 있어요: '+JSON.stringify(poor.length?poor:r.coach));
  const ids=new Set(r.out.map(o=>o.key.split('.')[0]));for(const c of r.coach)if(!ids.has(c[0]))miss.push(c[0]+': 선수의 순간이 없어요');
  for(const o of r.out){const say=x=>miss.push(`${o.key}${o.D<0?' (왼쪽으로)':''}: ${x}`),id=o.key.split('.')[0],[ref,x0,x1]=RELS.lj[o.key]||RELS.lj[id],t=o.t-r.keys.find(k=>k[0]===NAME[ref])[1];if(!(t>=x0-1e-6&&t<=x1+1e-6))say(`다른 순간이에요 (${t.toFixed(2)}초)`);
    if(id==='depth'&&!(o.knee>=82&&o.knee<=95))say(`무릎이 ${o.knee.toFixed(0)}도예요`);if(!o.n||id!=='center'&&!o.words.length)say('선이나 글이 없어요');if(o.off.length)say('선이 선수의 몸에서 벗어나 있어요 '+JSON.stringify(o.off));if(!(o.t-o.t0>=.25&&o.t-o.t0<=1))say('다시 보기의 길이가 이상해요');
    for(const {w,h,b} of o.say)b.forEach((x,i)=>{if(x.x<0||x.y<0||x.x+x.w>w||x.y+x.h>h)say(`글이 그림 밖으로 나가요 (${x.t}, ${w}×${h})`)});if(OUT&&o.png)fs.writeFileSync(path.join(OUT,`302_${o.key}.png`),Buffer.from(o.png.split(',')[1],'base64'))}
  return p},
 '「302cm 선수」를 누르면 같은 순간까지 선수가 천천히 움직이고, 「내 모습」과 바로바로 바꿔 볼 수 있어요':async miss=>{
  const p=await shown(miss),L=(await list(p)).filter(x=>x.st!=='good'),x=L.find(q=>q.id==='back')||L[0],drawn=()=>p.evaluate(()=>(window.__drawn||[]).splice(0));await p.locator('#seeUs').waitFor({state:'attached'});
  const now=()=>p.evaluate(()=>{const s=window.__see.now,g=e=>document.getElementById(e);return {us:s.on===s.best,e:s.e,t:s.t,at:s.on.d.s.t[s.m.i],t0:s.on.d.s.t[s.m.a],rate:s.m.rate,a:s.on.a,b:s.on.b,me:g('seeMe').getAttribute('aria-pressed'),tab:g('seeUs').getAttribute('aria-pressed'),busy:g('seeUs').getAttribute('aria-busy'),say:g('seeSay').textContent,how:g('seeHow').textContent,when:g('seeWhen').textContent,chip:getComputedStyle(g('seeC')).visibility,lab:g('seeV').getAttribute('aria-label'),min:+g('seeR').min,max:+g('seeR').max,val:+g('seeR').value}});
  const us=(s=true)=>p.waitForFunction(s=>{const q=window.__see.now;return q&&(q.on===q.best)===s&&q.e===1},s,{timeout:15000}).then(()=>1,()=>0),run=(f,n,what)=>{const r=f.filter(q=>!q.e);if(r.length<5||r[0].t>n.t0+.12||r.some((q,i)=>i&&q.t<r[i-1].t-1e-9)||r.at(-1).t>n.at+1e-6)miss.push(`${what}: 선수가 그 순간까지 차례로 움직이지 않아요 (${r.map(q=>q.t.toFixed(2)).slice(0,30)}, ${n.t0.toFixed(2)}~${n.at.toFixed(2)})`)};
  await press(p,`#steps [data-see="${x.id}"]`);await stopped(p);let n=await now();if(n.us||n.me!=='true'||n.tab!=='false')miss.push('처음부터 선수가 나와요');await p.waitForFunction(()=>window.__see.now.best,null,{timeout:15000}).catch(()=>miss.push('선수를 못 불러와요'));
  await frames(p);await drawn();let s=Date.now();await p.locator('#seeUs').tap();if(!await us())miss.push('선수가 끝까지 안 나와요');let ms=Date.now()-s;n=await now();run(await drawn(),n,'처음');
  if(ms<(n.at-n.t0)/n.rate*1000-50||ms>((n.at-n.t0)/n.rate+3)*1000)miss.push(`선수가 너무 빠르거나 느려요 (${ms}ms, ${((n.at-n.t0)/n.rate*1000).toFixed(0)}ms)`);
  if(n.tab!=='true'||n.me!=='false'||!/302cm/.test(n.say)||n.how!==x.how||n.when!==x.when||n.chip!=='hidden'||!/302cm/.test(n.lab)||Math.abs(n.t-n.at)>1e-6||n.min!==n.a||n.max!==n.b)miss.push('선수를 볼 때의 글이나 단추가 이상해요 '+JSON.stringify(n));if((await frames(p)).length)miss.push('선수를 보는데 내 영상이 그려져요');let q=await vid(p);if(!q.paused||Math.abs(q.t-x.t)>.02)miss.push('선수를 보는데 내 영상이 움직여요');
  // back and forth: both stand there at once
  s=Date.now();await press(p,'#seeMe');if(!await us(false))miss.push('내 모습으로 안 돌아와요');ms=Date.now()-s;let f=await frames(p);if(f.some(q=>q.e!==1)||!isAt(f.at(-1)?.n,x.t)||ms>900)miss.push(`내 모습으로 바로 안 돌아와요 (${ms}ms, ${JSON.stringify(f.slice(0,4))})`);n=await now();if(n.say!==x.say||n.chip!=='visible'||!n.when.includes(x.t.toFixed(2))||/302/.test(n.lab)||n.me!=='true')miss.push('돌아온 뒤 글이 내 것이 아니에요 '+JSON.stringify(n));
  await drawn();s=Date.now();await press(p,'#seeUs');await us();if((await drawn()).some(q=>q.e!==1)||Date.now()-s>900)miss.push('두 번째에는 선수가 바로 안 나와요');
  // played again, moved by hand: the athlete, not the clip behind
  await frames(p);await drawn();await p.locator('#seeA').tap();await p.waitForFunction(()=>window.__see.now.e<1);await us();run(await drawn(),await now(),'다시 보기');n=await now();const move=k=>p.evaluate(k=>{const r=document.getElementById('seeR');r.value=k;r.dispatchEvent(new Event('input',{bubbles:true}))},k);
  for(const k of [n.min,n.max]){await move(k);await p.waitForTimeout(120);const g=await now();if(g.val!==k||g.e||Math.abs(g.t-(.5+k/60))>1e-6)miss.push('넘겨도 선수가 안 따라와요 '+JSON.stringify(g))}await p.evaluate(()=>{const s=window.__see.now,r=document.getElementById('seeR');r.value=s.m.i;r.dispatchEvent(new Event('input',{bubbles:true}))});if(!await us())miss.push('그 순간으로 돌아와도 선수의 선이 안 나와요');q=await vid(p);if((await frames(p)).length||Math.abs(q.t-x.t)>.02)miss.push('선수를 넘기는데 내 영상이 움직여요');
  // the next remark begins with the own clip, and the athlete runs once for it too
  const go=await p.isDisabled('#seeX')?'#seeP':'#seeX';await press(p,go);if(!await us(false))miss.push('다음 지적이 내 모습으로 시작하지 않아요');if((await frames(p)).filter(q=>!q.e).length<3)miss.push('다음 지적이 움직이지 않아요');await drawn();await press(p,'#seeUs');await us();run(await drawn(),await now(),'다음 지적');
  await press(p,'#seeClose');await p.waitForTimeout(200);const y=(await list(p))[(await list(p)).findIndex(q=>q.id===x.id)+(go==='#seeX'?1:-1)];q=await vid(p);if(!q.paused||Math.abs(q.t-y.t)>.02)miss.push('선수를 보다가 닫으면 위 영상이 그 순간에 없어요 '+JSON.stringify(q));
  // pressed while the own clip is still running
  await press(p,`#steps [data-see="${x.id}"]`);await p.waitForTimeout(500);n=await now();if(n.us||n.e)miss.push('다시 열면 내 모습이 움직여야 해요');await press(p,'#seeUs');await p.waitForTimeout(80);await frames(p);await us();if((await frames(p)).length||!(await vid(p)).paused)miss.push('도중에 바꾸면 내 영상이 뒤에서 계속 나와요');await press(p,'#seeMe');await us(false);if(!isAt((await frames(p)).at(-1)?.n,x.t))miss.push('도중에 바꾼 뒤 내 모습이 그 순간이 아니에요');
  return p},
 '302cm 선수를 늦게 불러오면 기다렸다가 나오고, 못 불러오는 기기에서는 내 영상만 보여 줘요':async miss=>{
  let p;const us=()=>p.evaluate(()=>{const s=window.__see.now;return {us:!!s&&s.on===s.best,e:s?.e,busy:document.getElementById('seeUs').getAttribute('aria-busy'),gone:document.getElementById('seeW').classList.contains('hidden'),top:s?.top}}),wait=(f,...a)=>p.waitForFunction(f,...a,{timeout:15000}).then(()=>1,()=>0);
  p=await shown(miss,{calm:true,model:async r=>{await new Promise(q=>setTimeout(q,2500));await r.continue()}});const x=(await list(p)).find(q=>q.st!=='good');await press(p,`#steps [data-see="${x.id}"]`);await stopped(p);
  await press(p,'#seeUs');let u=await us();if(u.us||u.busy!=='true')miss.push('불러오는 동안 표시가 없어요 '+JSON.stringify(u));await press(p,'#seeMe');await wait(()=>window.__see.now.best);await p.waitForTimeout(150);u=await us();if(u.us||u.busy)miss.push('기다리다 그만뒀는데 선수가 나와요 '+JSON.stringify(u));await press(p,'#seeUs');if(!await wait(()=>window.__see.now.on===window.__see.now.best&&window.__see.now.e===1))miss.push('늦게 불러온 선수가 안 나와요');await p.context().close();
  for(const [what,o] of [['파일을 못 받음',{model:r=>r.abort()}],['3D가 안 되는 기기',{model:r=>r.continue(),before:()=>{const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){return /webgl/.test(t)?null:g.call(this,t,...a)}}}]]){
    p=await shown(miss,{calm:true,...o});await press(p,`#steps [data-see="${x.id}"]`);await stopped(p);if(!await wait(()=>document.getElementById('seeW').classList.contains('hidden')))miss.push(what+': 단추가 남아 있어요');await p.waitForTimeout(100);u=await us();if(u.us||u.e!==1||u.top)miss.push(`${what}: 내 영상이 이상해요 ${JSON.stringify(u)}`);
    await press(p,'#seeClose');await p.waitForTimeout(150);await frames(p);await press(p,`#steps [data-see="${x.id}"]`);await stopped(p);if(!(await us()).gone||!isAt((await frames(p)).at(-1)?.n,x.t))miss.push(what+': 다시 열면 이상해요');if(what!=='3D가 안 되는 기기')await p.context().close()}
  return p},
 '메디신볼에는 302cm 선수 단추가 없어요':async miss=>{
  const m=load(MBF),p=await open(m,miss,{calm:true});measure(m,await p.evaluate(([fr,e,f])=>{const d=window.__see.marks(fr,e,f);return {num:{look:d.num.look},keys:d.keys.map(k=>[k.n,d.fr[k.i].t])}},[joints(m,m.fr),m.ev,m.fps]));
  await p.evaluate(([fr,e,f])=>window.__inject(fr,e,f).then(()=>0),[joints(m,wrong(m,MB[0][2])),m.ev,m.fps]);await press(p,'#steps [data-see]');await stopped(p);if(!await p.evaluate(()=>document.getElementById('seeW').classList.contains('hidden')&&!window.__see.now.top))miss.push('단추가 있어요');return p},
});
const half=Math.ceil(LJ.length/2),faults=(f,all,tag,part)=>all.some(c=>c[0].includes(word))?[()=>lines(f,all,tag,part)]:[],
  jobs=[...LJF.flatMap((f,i)=>[...faults(f,LJ.slice(0,half),'AB'[i],' 앞쪽 잘못'),...faults(f,LJ.slice(half),'AB'[i],' 뒤쪽 잘못')]),...faults(MBF,MB,'M'),...Object.entries(cases).filter(([n])=>n.includes(word)).map(([n,fn])=>async()=>{const miss=[];let p;try{p=await fn(miss)}catch(e){miss.push(e.message.split('\n')[0])}await p?.context().close();return [n,miss]})],done=[];if(!jobs.length)tell(word,['이 낱말이 들어간 점검이 없어요']);
await Promise.all([0,1,2].map(async()=>{for(;;){const i=jobs.findIndex(j=>j);if(i<0)return;const j=jobs[i];jobs[i]=null;const t=Date.now();try{done[i]=await j()}catch(e){done[i]=['점검이 멈췄어요',[e.message.split('\n').slice(0,2).join(' ')]]}if(process.env.TIME)console.log(((Date.now()-t)/1000).toFixed(1)+'초',done[i][0])}}));
for(const [n,miss] of done)tell(n,miss);
console.log(bad?`\n${bad}개를 틀렸어요`:'\n모두 맞아요');await b.close();srv.close();process.exit(bad?1:0);
