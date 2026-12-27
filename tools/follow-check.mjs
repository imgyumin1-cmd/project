// Checks what happens in a crowd: the pose engine sees only the bystanders in the whole picture, and the
// jumper is small, among people who stand. The page must not make a jump up out of them; it must ask to
// point at the athlete, follow whoever is pointed at close up (and nobody else), and coach nobody when that
// person does not jump or is hidden while jumping. A participant's analysis without a result is sent too (from
// 2027-01-03, to a stand-in for the store here), and the same video, with the athlete pointed at, goes on
// under the same number: its clip is sent once.
// The pose engine is a stand-in that looks at a made-up gym. It knows which part of the video each picture
// it is given shows, and finds only people who are big enough in that picture and wholly inside it. The
// jump and the throw are the ones kept in tests/fixtures, made small.
//   node tools/follow-check.mjs            (needs ffmpeg and playwright with chromium)
import {createRequire} from 'module';import http from 'http';import fs from 'fs';import path from 'path';import os from 'os';import {execFileSync} from 'child_process';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=path.resolve(process.env.SITE||path.join(path.dirname(new URL(import.meta.url).pathname),'..'));
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'followcheck-')),VID=path.join(tmp,'blank.mp4');
execFileSync('ffmpeg',['-loglevel','error','-y','-f','lavfi','-i','color=c=gray:s=1280x720:r=30:d=7','-g','5','-pix_fmt','yuv420p',VID]);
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
const load=async n=>{const R=await (await fetch('/tests/fixtures/'+n+'_recheck.json')).json(),J=x=>typeof x==='string'?JSON.parse(x):x,A=J(R.auto);
  return J(R.fr).filter(f=>f[1]&&f[2]).map(f=>({t:f[0],p:Array.from({length:33},(_,i)=>({x:f[1][3*i]*A.vw,y:f[1][3*i+1]*A.vh,v:f[1][3*i+2]})),w:Array.from({length:33},(_,i)=>({x:f[2][4*i],y:f[2][4*i+1],z:f[2][4*i+2],v:f[2][4*i+3]}))}))};
const LJ=await load('lj_302cm_side'),MB=await load('mb_side');
const at=(F,t)=>F.reduce((a,b)=>Math.abs(b.t-t)<Math.abs(a.t-t)?b:a);
// somebody of the fixture, k times as big, with the hips of the first picture at x,y
const put=(F,t,k,x,y)=>{const f=at(F,t),o=F[0].p;const hx=(o[23].x+o[24].x)/2,hy=(o[23].y+o[24].y)/2;return {p:f.p.map(q=>({x:x+(q.x-hx)*k,y:y+(q.y-hy)*k,v:q.v})),w:f.w}};
const SC=window.__scene,hid=t=>SC.hide&&t>SC.hide[0]&&t<SC.hide[1];
// next: the jumper is seen up to the squat and never again. Where they would land stands somebody else, seen in the
// whole picture only from then on: two people, and no jump
const land=at(LJ,5.2).p,away=(land[23].x+land[24].x-LJ[0].p[23].x-LJ[0].p[24].x)/2;
// front: somebody stands in front of the jumper, who is hidden until the push, and lost again in the whole picture
// before the landing. Followed back from the flight, the way leads over to the one in front
const people=(t,whole)=>SC.front?[put(LJ,0,SC.k,SC.x,SC.y),...(t<4.35||whole&&t>4.8?[]:[put(LJ,t,SC.k,SC.x,SC.y)])]:SC.next?[...(t<4.1?[put(LJ,t,SC.k,SC.x,SC.y)]:[]),...(whole&&t<5.15?[]:[put(LJ,0,SC.k,SC.x+SC.next*away*SC.k,SC.y)])]:[
  // near the camera, big: one who stands there. For half a second the engine loses them and goes on with
  // another, who stands further back: the feet are higher up in the picture then, as in a jump
  t<3.6||t>4.12?put(LJ,0,1.05,250,430):put(LJ,0,1.02,370,372),
  // small, in the back: two who stand on the jumper's way, and the jumper or thrower
  put(LJ,0,.46,SC.x+30,SC.y-26),put(LJ,0,.44,SC.x+150,SC.y-30),
  ...(hid(t)?[]:[SC.ev==='mb'?put(MB,t,.24,SC.x,SC.y):put(LJ,t,.45,SC.x,SC.y)])];
const swap=i=>i===0?0:i<=3?i+3:i<=6?i-3:i%2?i+1:i-1;
function sees(cv,n,whole){const M=cv.__map,k=Math.sqrt(Math.abs(M.a*M.d-M.b*M.c)),flip=M.a*M.d-M.b*M.c<0,out=[];window.__looks=(window.__looks||0)+1;
  for(const q of people(cv.__t,whole)){
    let p=q.p.map(j=>({x:(M.a*j.x+M.c*j.y+M.e)/cv.width,y:(M.b*j.x+M.d*j.y+M.f)/cv.height,z:0,visibility:j.v})),w=q.w.map(j=>({x:(M.a*j.x+M.c*j.y)/k,y:(M.b*j.x+M.d*j.y)/k,z:j.z,visibility:j.v}));
    if(flip){p=p.map((_,i)=>p[swap(i)]);w=w.map((_,i)=>w[swap(i)])}
    const d=(a,b)=>Math.hypot(q.p[a].x-q.p[b].x,q.p[a].y-q.p[b].y)*k,tall=(d(11,23)+d(23,25)+d(25,27))/.78;
    if(tall>=110&&p.filter(j=>j.x>=0&&j.x<=1&&j.y>=0&&j.y<=1).length>=26)out.push({p,w,tall})}
  out.sort((a,b)=>b.tall-a.tall).splice(n);return {landmarks:out.map(o=>o.p),worldLandmarks:out.map(o=>o.w)}}
export class PoseLandmarker{
  static async createFromOptions(){return new PoseLandmarker()}
  detectForVideo(cv){return sees(cv,3,true)} detect(cv){return sees(cv,2)}
  async setOptions(){} close(){}
}`;
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);
  if(u==='/vision_bundle.mjs'){r.writeHead(200,{'content-type':'text/javascript'});r.end(STUB);return}
  if(u==='/pose.task'){r.writeHead(200,{'content-type':'application/octet-stream'});r.end(Buffer.alloc(64));return}
  const f=path.join(root,u==='/'?'index.html':u);
  fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':{'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.json':'application/json'}[path.extname(f)]||'application/octet-stream'});r.end(d)})}).listen(0);
const b=await chromium.launch();let bad=0,cases=0;
const check=(name,ok,msg)=>{cases++;if(ok)console.log(`  통과: ${name}`);else{bad++;console.log(`  틀림: ${name}: ${msg}`)}};
const END=/분석 완료|못했|찾지|문제|짧아/;
async function open(scene,share){
  const p=await (await b.newContext({serviceWorkers:'block',viewport:{width:390,height:844}})).newPage(),posts=[];p.on('pageerror',e=>console.log('  페이지 오류:',e.message));
  await p.addInitScript(GYM+`window.__scene=${JSON.stringify(scene)};`);
  // the store must never be reached from a check
  await p.route(/script\.google(usercontent)?\.com/,r=>{const q=JSON.parse(r.request().postData()||'{}');posts.push(q);r.fulfill({status:200,headers:{'access-control-allow-origin':'*','content-type':'application/json'},body:JSON.stringify({ok:true,id:q.id})})});
  if(share){await p.clock.setFixedTime(new Date('2027-01-03T09:00:00+09:00'));await p.addInitScript(s=>{window.__shareTest=true;localStorage.setItem('pec.share',s)},JSON.stringify(share))}
  await p.goto(`http://localhost:${srv.address().port}/#debug`);
  await p.waitForFunction(()=>/준비 완료/.test(document.getElementById('st').textContent),null,{timeout:60000});
  if(scene.ev==='mb')await p.click('#evs button[data-ev="mb"]');
  await p.fill('#rec',scene.ev==='mb'?'10':'250');await p.selectOption('#sex','남');await p.fill('#ht','172');await p.setInputFiles('#file',VID);
  await p.waitForFunction(()=>!document.getElementById('go').disabled,null,{timeout:60000});
  const state=()=>p.evaluate(()=>{const d=window.__pec,k=n=>d?.keys?.find(k=>n.test(k.n)),T=k=>k?+d.fr[k.i].t.toFixed(3):null,c=k(/도약 순간|놓는/);
    return {st:document.getElementById('st').textContent,res:document.body.classList.contains('has-res'),ask:document.getElementById('player').classList.contains('pick'),hint:document.getElementById('tapH')?.textContent||'',
      on:document.getElementById('pick').getAttribute('aria-pressed'),t:document.getElementById('vid').currentTime,to:T(c),la:T(k(/^착지$/)),x:c?Math.round(d.fr[c.i].p[23].x*1280):null,keys:JSON.stringify(d?.keys?.map(k=>[k.n,T(k)])||null)}});
  // done: the words are there, the page is not busy any more, and shows a result or asks (or found nobody at
  // the place that was tapped)
  const done=async()=>{
    await p.waitForFunction(e=>/못 찾았어요/.test(document.getElementById('tapH')?.textContent)||new RegExp(e).test(document.getElementById('st').textContent)&&!document.getElementById('go').disabled&&document.getElementById('load').classList.contains('hidden'),END.source,{timeout:240000});
    await p.waitForFunction(()=>document.body.classList.contains('has-res')||document.getElementById('player').classList.contains('pick'),null,{timeout:3000}).catch(()=>{});await p.waitForTimeout(250);return state()};
  const wipe=()=>p.evaluate(()=>{window.__pec=null;for(const i of ['st','tapH']){const e=document.getElementById(i);if(e)e.textContent=''}});
  return {state,p,posts,
    go:async()=>{await wipe();await p.click('#go');return done()},
    // to a moment of the video, then a real tap on a place in it (in video pixels)
    tap:async(t,x,y)=>{await wipe();
      await p.evaluate(t=>new Promise(r=>{const v=document.getElementById('vid');v.loop=false;v.pause();v.addEventListener('seeked',r,{once:true});v.currentTime=t}),t);
      // the page may still be gliding to the video: a tap counts where the finger lands, so wait until it stands still
      await p.evaluate(()=>new Promise(r=>{const v=document.getElementById('vid');let y=NaN,n=0;const f=()=>{const t=v.getBoundingClientRect().top;n=t===y?n+1:0;y=t;n<12?requestAnimationFrame(f):r()};f()}));
      const q=await p.evaluate(([x,y])=>{const r=document.getElementById('vid').getBoundingClientRect();return [r.left+r.width*x/1280,r.top+r.height*y/720]},[x,y]);
      await p.mouse.click(...q);return done()}};
}
// while the page asks, all of the picture is on show and can be tapped (on a computer and on a phone). The
// box is brought into view, not the video: that would move the video inside the box
const whole=async p=>{const out=[];for(const [width,height] of [[1280,900],[390,844]]){await p.setViewportSize({width,height});await p.waitForTimeout(200);
  out.push(await p.evaluate(()=>{const P=document.getElementById('player');P.scrollIntoView({block:'center',behavior:'instant'});const r=document.getElementById('vid').getBoundingClientRect();
    return [[.01,.02],[.99,.02],[.01,.98],[.99,.98]].map(([x,y])=>P.contains(document.elementFromPoint(r.left+r.width*x,r.top+r.height*y))?1:0).join('')}))}return out.join(' ')};
const lj={ev:'lj',x:760,y:470},mb={ev:'mb',x:900,y:430},P0=[];
const crowd=async()=>{const o=await open(lj),R={};
  R.auto=await o.go();R.whole=await whole(o.p);
  R.none=await o.tap(3,1180,120);
  R.other=await o.tap(3,lj.x+150,lj.y-30);
  R.right=await o.tap(3,lj.x,lj.y);
  if(R.right.res){R.again=await o.go();await o.p.click('#pick');R.off=await o.state()}
  P0.push(o.posts.length);return R};
const hidden=async()=>{const o=await open({...lj,hide:[4.2,4.85]});await o.p.click('#pick');return o.tap(3,lj.x,lj.y)};
const nextTo=async()=>{const out=[];for(const w of [{next:1},{front:1}]){const o=await open({ev:'lj',...w,k:.8,x:330,y:400});out.push(await o.go());P0.push(o.posts.length);await o.p.context().close()}return out};
const thrower=async()=>{const o=await open(mb),a=await o.go(),b=await o.tap(2.6,mb.x,mb.y);P0.push(o.posts.length);return {a,b}};
const [C,H,M,N]=await Promise.all([crowd(),hidden(),thrower(),nextTo()]);
// a participant: nobody found, a bystander tapped, then the jumper; then the analysis is deleted
const sent=async()=>{const o=await open(lj,{on:true,age:true,asked:true,at:Date.parse('2027-01-02T09:00:00+09:00'),v:3}),R={},upto=async n=>{const end=Date.now()+20000;while(o.posts.filter(x=>x.action!=='count').length<n&&Date.now()<end)await o.p.waitForTimeout(200);await o.p.waitForTimeout(700);return o.posts.filter(x=>x.action!=='count').splice(0)};
  await o.go();R.none=await upto(2);R.note=(await o.state()).st;
  await o.tap(3,lj.x+150,lj.y-30);R.other=(await upto(3)).slice(2);
  R.right=await o.tap(3,lj.x,lj.y);R.res=(await upto(4)).slice(3);R.counts=o.posts.filter(x=>x.action==='count').length;
  R.codes=await o.p.evaluate(()=>JSON.parse(localStorage.getItem('pec.sent')||'[]'));return R};
const S=await sent();
check('서 있는 사람들만 보이면 뛰었다고 지어내지 않아요',/멀리뛰는 동작을 찾지 못했어요/.test(C.auto.st)&&!C.auto.res,`${C.auto.st} (결과 화면 ${C.auto.res}, ${C.auto.keys})`);
check('못 찾으면 뛰는 학생을 눌러 달라고 해요',C.auto.ask&&/뛰는 학생을 눌러 주세요/.test(C.auto.hint),`${C.auto.ask} ${C.auto.hint}`);
check('물어볼 때 영상이 잘리지 않고 다 보여서 어디든 누를 수 있어요 (컴퓨터, 폰)',C.whole==='1111 1111',C.whole);
check('아무도 없는 곳을 누르면 분석을 시작하지 않고 다시 눌러 달라고 해요',C.none.ask&&/못 찾았어요/.test(C.none.hint)&&!C.none.res,JSON.stringify(C.none));
check('서 있는 사람을 누르면 코칭을 지어내지 않고 알려요',/누른 학생이 뛰는 모습을/.test(C.other.st)&&!C.other.res&&C.other.ask,`${C.other.st} (결과 화면 ${C.other.res}, 다시 묻기 ${C.other.ask}, ${C.other.keys})`);
check('뛰는 학생을 누르면 바로 분석해요',/분석 완료/.test(C.right.st)&&C.right.res&&!C.right.ask,C.right.st);
check('그 학생의 도약과 착지예요 (4.43초, 5.00초)',Math.abs(C.right.to-4.429)<.05&&Math.abs(C.right.la-4.997)<.07&&Math.abs(C.right.x-lj.x)<120,JSON.stringify(C.right));
check('다시 분석해도 그 학생이고 결과가 같아요',C.again?.on==='true'&&C.again.keys===C.right.keys,`${C.again?.keys} / ${C.right.keys}`);
check('「해제」를 누르면 선수 지정이 풀려요',C.off?.on==='false',JSON.stringify(C.off));
check('뛰는 동안 가려진 학생은 코칭하지 않고 솔직하게 알려요',/누른 학생이 뛰는 모습을/.test(H.st)&&!H.res&&H.ask,`${H.st} (결과 화면 ${H.res}, ${H.keys})`);
{const no=q=>/찾지 못했어요/.test(q.st)&&!q.res&&q.ask,say=a=>JSON.stringify(a.map(q=>[q.st.slice(0,40),q.res,q.keys]));
check('뛰다가 안 보이게 된 학생을, 착지할 자리에 서 있던 다른 사람과 이어 붙이지 않아요',no(N[0]),say(N.slice(0,1)));
check('앞에 선 사람에게 가려졌다가 뛰어나온 학생을, 그 앞사람과 이어 붙이지 않아요',no(N[1]),say(N.slice(1)))}
check('메디신볼: 던지는 사람이 안 보이면 눌러 달라고 해요',/던지는 동작을 찾지 못했어요/.test(M.a.st)&&M.a.ask&&/던지는 학생을 눌러 주세요/.test(M.a.hint)&&!M.a.res,`${M.a.st} ${M.a.hint}`);
check('메디신볼: 누른 학생의 공 놓는 순간이 맞아요 (3.68초)',/분석 완료/.test(M.b.st)&&Math.abs(M.b.to-3.683)<.07&&Math.abs(M.b.x-mb.x)<120,JSON.stringify(M.b));
{const [d,c]=S.none,id=d?.id,brief=JSON.stringify([S.none,S.other,S.res].map(a=>a.map(x=>[x.action,x.kind,x.id?.slice(0,4),x.auto?.err?.slice(0,20),x.fr?.length])));
check('참여자: 결과를 못 낸 분석은 까닭과 영상을 보내요',S.none.length===2&&d.action==='fb'&&d.kind==='auto'&&/멀리뛰는 동작을 찾지 못했어요/.test(d.auto.err)&&d.auto.keys.length===0&&d.auto.vw===1280&&d.auto.rec===250&&d.agree&&d.age14&&c.action==='clip'&&c.id===id&&c.h===d.h&&c.t0<=.1&&c.t1>=6.8,brief);
check('참여자: 보냈다고 알려요',/분석 개선용 데이터와 영상을 보냈어요\.$/.test(S.note),S.note);
check('같은 영상에서 다른 사람을 눌러 또 못 냈으면 숫자만 더 보내고, 누른 곳을 함께 적어요',S.other.length===1&&S.other[0].action==='fb'&&S.other[0].id===id&&/누른 학생이 뛰는 모습을|멀리뛰는 동작을/.test(S.other[0].auto.err)&&Math.abs(S.other[0].auto.tap?.[1]-lj.x-150)<60,brief);
check('이어서 뛰는 학생을 눌러 결과가 나오면 같은 번호로 결과를 보내고, 영상을 두 번 보내지 않아요',S.right.res&&S.res.length===1&&S.res[0].action==='fb'&&S.res[0].id===id&&S.res[0].auto.keys.length>3&&!S.res[0].auto.err&&Math.abs(S.res[0].auto.tap?.[1]-lj.x)<60,brief);
check('참여자: 횟수는 결과가 나온 분석만 세고, 삭제 코드는 그 영상에 하나예요',S.counts===1&&S.codes.length===1&&S.codes[0].id===id&&S.codes[0].doc&&S.codes[0].clip,`${S.counts} ${JSON.stringify(S.codes).slice(0,200)}`)}
check('참여하지 않은 기기에서는 아무것도 보내지 않아요',P0.every(n=>n===0),JSON.stringify(P0));
await b.close();srv.close();fs.rmSync(tmp,{recursive:true,force:true});
console.log(`\n요약: ${cases}개 중 ${bad}개 실패`);process.exit(bad?1:0);
