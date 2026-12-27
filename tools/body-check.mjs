// Checks the 3D body in the results against the picture it was made from: the lean at the lowest pose, at
// take-off and at landing, the trunk, how far the hips travel from one frame to the next, that neither feet
// nor hands go through the floor, that the shoes stand still while they should. And that it is printed like the
// 302 cm jump: the body, its shadow and the blue mat, the tape that ends at the heel with the number the athlete
// typed in, the ball in the hands, the views true to their names also where the clip was filmed from the front.
// Then the same page without the files of the 3D: it has to say so and go on.
// It has to say so as well where the device has no 3D.
//   node tools/body-check.mjs [stored analyses…]      (needs ffmpeg and playwright with chromium)
//   OUT=<folder> node tools/body-check.mjs            also writes the pictures it counts
import {createRequire} from 'module';import http from 'http';import fs from 'fs';import path from 'path';import os from 'os';import {execFileSync} from 'child_process';
const {chromium}=createRequire(import.meta.url)('playwright');
const here=path.dirname(new URL(import.meta.url).pathname),root=path.resolve(process.env.SITE||path.join(here,'..'));
const files=process.argv.slice(2).length?process.argv.slice(2):['lj_302cm_side_recheck','lj_leaves_frame_recheck','mb_side_recheck','mb_front_recheck'].map(f=>path.join(here,'../tests/fixtures',f+'.json'));
const STUB=`export class PoseLandmarker{static async createFromOptions(){return new PoseLandmarker()}
  detectForVideo(){return {landmarks:[],worldLandmarks:[]}} detect(){return {landmarks:[],worldLandmarks:[]}} async setOptions(){} close(){}}`;
const types={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.json':'application/json','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);
  if(u==='/vision_bundle.mjs'){r.writeHead(200,{'content-type':'text/javascript'});r.end(STUB);return}
  if(u==='/pose.task'){r.writeHead(200,{'content-type':'application/octet-stream'});r.end(Buffer.alloc(64));return}
  const f=path.join(root,u==='/'?'index.html':u);
  fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})}).listen(0);
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'bodycheck-')),J=x=>typeof x==='string'?JSON.parse(x):x;
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});let bad=0,cases=0;
const check=(name,miss)=>{cases++;miss=miss.filter(Boolean);if(!miss.length)console.log(`  통과: ${name}`);else{bad++;console.log(`  틀림: ${name}: ${miss.join(' / ')}`)}};
let jobs=0;const DEG=180/Math.PI,wrap=x=>((x+540)%360+360)%360-180,med=a=>{const s=a.filter(Number.isFinite).sort((x,y)=>x-y);return s.length?s[s.length>>1]:NaN};
// what the 3D shows at a moment: the end of the tape, the record, the ball
const scene=(p,t)=>p.evaluate(async t=>{const D=window.__3d,said=()=>document.getElementById('t3').textContent===t.toFixed(2)+'초';D.at(t);let k=0;do await new Promise(requestAnimationFrame);while(++k<200&&!(k>2&&said()));if(!said())throw new Error('the 3D does not run');
  const T=D.T,x=T.tape;return {cm:x.mark.visible?x.strip.material.uniforms.uEnd.value*x.TL*100:0,end:x.mark.position.x,strip:x.strip.visible,label:T.label.visible,ball:T.ball.visible&&T.ball.position.toArray(),bead:T.bead.visible,trail:T.trail?.t.length||0,ghosts:T.ghosts.filter(g=>g.visible).length,line:T.lane?.x0}},t);
// flip: the same clip mirrored, so the athlete goes the other way and the left arm is a right one; cut: it ends in mid-air
const PAIR=j=>j===0?0:j<4?j+3:j<7?j-3:j%2?j+1:j-1;
// one analysis on an open page
async function feed(p,file,{rec,flip,cut,stray,turn}={}){
  const S=JSON.parse(fs.readFileSync(file,'utf8')),A=J(S.auto),FR=J(S.fr),ev=S.ev||'lj',dur=Math.ceil(FR[FR.length-1][0]+1),vid=path.join(tmp,`${path.basename(file)}_${jobs++}.mp4`);
  execFileSync('ffmpeg',['-loglevel','error','-y','-f','lavfi','-i',`color=c=gray:s=${Math.round(A.vw/2)*2}x${Math.round(A.vh/2)*2}:r=10:d=${dur}`,'-preset','ultrafast','-g','5','-pix_fmt','yuv420p',vid]);
  await p.click(`#evs button[data-ev="${ev}"]`);await p.fill('#rec',rec||{lj:'250',mb:'10'}[ev]);await p.selectOption('#sex','남');await p.fill('#ht','175');
  await p.setInputFiles('#file',vid);await p.waitForFunction(()=>!document.getElementById('go').disabled,null,{timeout:60000});
  const o=flip?PAIR:i=>i,X=x=>flip?1-x:x,k=flip?-1:1;
  const fr=FR.filter(f=>!(f[0]>cut)).map(([t,q,w,x])=>({t,...(x?{bad:1}:{}),p:q?Array.from({length:33},(_,i)=>({x:X(q[3*o(i)]),y:q[3*o(i)+1],z:0,visibility:q[3*o(i)+2]})):null,w:w?Array.from({length:33},(_,i)=>({x:k*w[4*o(i)],y:w[4*o(i)+1],z:w[4*o(i)+2],visibility:w[4*o(i)+3]})):null}));
  // The same movement with the camera gone round the athlete by so many degrees
  if(turn){const cs=Math.cos(turn/DEG),sn=Math.sin(turn/DEG),ok=fr.filter(f=>f.p&&f.w),len=(q,X,Y)=>Math.hypot((q[11].x-q[27].x)*X,(q[11].y-q[27].y)*Y),u=ok.map(f=>len(f.p,A.vw,A.vh)/len(f.w,1,1)).sort((a,b)=>a-b)[ok.length>>1],hip=f=>(f.p[23].x+f.p[24].x)/2,x0=hip(ok[0]);
    for(const f of ok){const r=x0+cs*(hip(f)-x0);f.w=f.w.map(q=>({...q,x:cs*q.x+sn*q.z,z:cs*q.z-sn*q.x}));f.p=f.p.map((q,i)=>({...q,x:r+f.w[i].x*u/A.vw}))}}
  // Filmed from twice as near, so that the feet are large enough to be judged, and for a third of a second before and after
  // the release the leg of somebody behind is taken for one of the athlete's
  if(stray){const r=A.keys.find(k=>/놓는/.test(k[0]))[1],q=fr.filter(f=>f.p).flatMap(f=>f.p),m=k=>(Math.min(...q.map(p=>p[k]))+Math.max(...q.map(p=>p[k])))/2,c=[m('x'),m('y')];
    for(const f of fr)if(f.p){f.p=f.p.map(p=>({...p,x:.5+(p.x-c[0])*2,y:.5+(p.y-c[1])*2}));if(Math.abs(f.t-r)<.34)for(const j of [27,29,31])f.p[j]={...f.p[j],x:f.p[j].x+.18,y:f.p[j].y-.03}}}
  await p.evaluate(async([fr,e,F])=>{await window.__inject(fr,e,F)},[fr,ev,S.fps||30]);
  await p.waitForFunction(()=>window.__3d.T||document.getElementById('hud').textContent,null,{timeout:30000});await p.waitForTimeout(500);return {A,ev};
}
const ready=async p=>{await p.goto(`http://localhost:${srv.address().port}/#debug`);await p.waitForFunction(()=>/준비 완료/.test(document.getElementById('st').textContent),null,{timeout:60000})};
async function one(file,{block,rec,flat,flip,cut,tap,stray,turn}={}){
  const c=await b.newContext({serviceWorkers:'block',viewport:{width:1000,height:760}});if(block)await c.route(block,r=>r.abort());
  if(flat)await c.addInitScript(()=>{const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...a){return /webgl/.test(k)?null:g.call(this,k,...a)}});      // a device without 3D
  const p=await c.newPage(),name=path.basename(file).replace(/(_recheck)?\.json$/,'')+(flip?' (왼쪽으로)':'')+(stray?' (가까이서, 뒷사람 다리를 잠깐 잡음)':'');p.on('pageerror',e=>{bad++;console.log(`  페이지 오류 (${name}):`,e.message)});
  await ready(p);const {A,ev}=await feed(p,file,{rec,flip,cut,stray,turn});
  const d=await p.evaluate(([vw,vh])=>{const d=window.__pec;return {ev:d.ev,p3:d.p3,P:d.fr.map(f=>f.p&&f.p.map(q=>[q.x*vw,-q.y*vh])),t:d.fr.map(f=>f.t),keys:d.keys.map(k=>k.i),air:d.vis?.air||null,side:d.s.side||'L',knee:d.s.knee,hipA:d.s.hipA,land:d.land3,rec:d.rec?.v}},[A.vw,A.vh]);
  if(cut||rec){await p.locator('#c3').scrollIntoViewIfNeeded();d.end=await scene(p,d.t[Math.min(d.t.length-1,Math.max(...d.keys,d.air?.[1]||0))])}
  d.first=await p.evaluate(()=>document.querySelector('#v3b [aria-pressed="true"]')?.dataset.v);
  d.hud=await p.textContent('#hud');d.said=await p.evaluate(()=>document.getElementById('secMet').getClientRects().length&&document.getElementById('secMet').textContent.length);
  if(!block&&!flat&&!cut&&!rec){
    // the moment the picture is counted at: the landing with the tape, or the ball about to leave the hands
    await p.locator('#c3').scrollIntoViewIfNeeded();const at=i=>scene(p,d.t[i]);
    if(d.air){const [i0,i1]=d.air;d.up=await at(i0-2);d.fly=[];for(let i=i0+2;i<i1-1;i+=2)d.fly.push([i,await at(i)]);d.down=await at(i1)}
    else{const r=d.keys[2];d.hold=[];for(let i=d.keys[0];i<r;i+=3)d.hold.push([i,await at(i)]);d.gone=await at(Math.min(d.t.length-1,r+6));d.down=await at(r)}
    await p.waitForTimeout(900);
    const shot=await p.locator('#c3').screenshot().then(x=>x.toString('base64'));
    d.ink=await p.evaluate(async src=>{const m=new Image();m.src='data:image/png;base64,'+src;await m.decode();const k=document.createElement('canvas');k.width=m.width;k.height=m.height;const g=k.getContext('2d');g.drawImage(m,0,0);const d=g.getImageData(0,0,m.width,m.height).data,n={light:0,lime:0,blue:0,black:0};
      for(let j=0;j<d.length;j+=4){const [r,g,b]=[d[j],d[j+1],d[j+2]];if(g>150&&r>120&&b<g*.62)n.lime++;else if(b>120&&r<70)n.blue++;else if(r>150&&g>150&&b>150)n.light++;else if(r<26&&g<26&&b<30)n.black++}
      for(const q in n)n[q]/=d.length/400;return n},shot);if(process.env.OUT)fs.writeFileSync(path.join(process.env.OUT,name+'.png'),Buffer.from(shot,'base64'));
  }
  if(tap||ev==='mb'&&!block&&!flat){
    // every button of the card: what is on the screen after it
    const st=()=>p.evaluate(()=>{const T=window.__3d.T,c=T.cam.position,g=T.ctl.target,v=[c.x-g.x,c.y-g.y,c.z-g.z].map(x=>+x.toFixed(2));return {v,ghosts:T.ghosts.filter(g=>g.visible).length,trail:!!T.trail,bead:T.bead.visible,t:document.getElementById('t3').textContent,on:[...document.querySelectorAll('#v3b [aria-pressed="true"]')].map(b=>b.dataset.v).join()}}),hit=async(q,ms=900)=>{await p.click(q);await p.waitForTimeout(ms);return st()};
    d.tap={};for(const v of ['front','back','top','side'])d.tap[v]=await hit(`#v3b [data-v="${v}"]`);
    if(tap){d.tap.g0=await hit('#gh3',200);d.tap.g1=await hit('#gh3',200);d.tap.r0=await hit('#tr3',200);d.tap.r1=await hit('#tr3',200);d.tap.k=await hit('#km',200);d.tap.p1=await hit('#p3',700);d.tap.p2=await hit('#p3',200);d.tap.p3=await st();
    const s=await p.locator('#s3').boundingBox();await p.mouse.click(s.x+s.width*.3,s.y+s.height/2);await p.waitForTimeout(200);d.tap.s=await st()}
  }
  d.note=await p.evaluate(()=>[...document.querySelectorAll('#sec3d .note')].filter(e=>e.getClientRects().length).map(e=>e.innerText).join(' '));
  await c.close();return {d,name};
}
function judge({d,name}){
  const n=d.t.length,o=d.side==='L'?0:1,S=d.side,mid=(P,js)=>js.reduce((a,j)=>[a[0]+P[j][0]/js.length,a[1]+P[j][1]/js.length],[0,0]),ang=(a,b)=>Math.atan2(b[0]-a[0],b[1]-a[1])*DEG;
  const pic=i=>d.P[i]&&{trunk:ang(mid(d.P[i],[23,24]),mid(d.P[i],[11,12])),lean:ang(mid(d.P[i],[31+o]),mid(d.P[i],[23,24]))},body=i=>({trunk:ang(d.p3[i].root,d.p3[i].neck),lean:ang(d.p3[i][S+'to'],d.p3[i].root)});
  const stand=[...Array(n).keys()].filter(i=>d.P[i]&&d.knee[i]>162&&d.hipA[i]>162),off=stand.length>2?med(stand.map(i=>wrap(body(i).trunk-pic(i).trunk))):0;      // how crooked the camera was held
  const err=(k,i)=>{i=Math.max(0,Math.min(n-1,i));return pic(i)?wrap(body(i)[k]-pic(i)[k]-off):NaN},i0=Math.max(0,Math.min(...d.keys)-9),i1=Math.min(n-1,Math.max(...d.keys)+7),span=[...Array(i1-i0+1).keys()].map(i=>i+i0);
  const lean=(d.air?[d.air[0]-3,d.air[0],d.air[1]]:d.keys.slice(0,3)).map(i=>err('lean',i)),lim=d.air?7:16;                    // a thrower is rarely filmed square from the side
  const trunk=Math.sqrt(span.map(i=>err('trunk',i)).filter(Number.isFinite).reduce((a,x,_,l)=>a+x*x/l.length,0));
  const step=Math.max(...span.slice(1).map(i=>Math.hypot(...[0,1,2].map(k=>d.p3[i].root[k]-d.p3[i-1].root[k]))/Math.max(.02,(d.t[i]-d.t[i-1])))),joints=J=>Object.keys(J).filter(k=>k!=='sole'&&k!=='toes');
  const low=Math.min(...d.p3.map(J=>Math.min(...joints(J).map(k=>J[k][1])))),hand=Math.min(...d.p3.map(J=>Math.min(J.Lwr[1],J.Rwr[1])));
  const slip=(a,b,k)=>{let m=0;for(let i=a+1;i<=b;i++)m=Math.max(m,Math.abs(d.p3[i][k][0]-d.p3[a][k][0]));return m*100};
  const hip=d.p3[d.keys.at(-2)??0],front=d.ev==='mb'&&Math.abs(hip.Lhip[0]-hip.Rhip[0])>Math.abs(hip.Lhip[2]-hip.Rhip[2]);      // filmed from the front or from behind
  const v=x=>x.map(y=>Math.round(y)+'°').join(', ');
  check(`${name}: 몸 기울기 (가장 낮은 자세, 도약, 착지 또는 던지기 장면) ${v(lean)}`,[!front&&lean.some(x=>!(Math.abs(x)<=lim))&&`영상과 ${lim}° 넘게 달라요`,!(trunk<(front?7:3))&&`상체가 영상과 ${trunk.toFixed(1)}° 달라요`]);
  check(`${name}: 움직임`,[!(step<7.5)&&`엉덩이가 1초에 ${step.toFixed(1)}m로 튀어요`,low<-.01&&`몸이 바닥을 ${(-low*100).toFixed(0)}cm 뚫어요`,hand<.02&&'손이 바닥에 묻혀요']);
  if(d.air)check(`${name}: 발`,[slip(i0,Math.max(i0,d.air[0]-6),S+'to')>4&&'뛰기 전에 발이 미끄러져요',!d.land&&'착지한 자리를 못 정했어요',d.p3.some((q,i)=>i>d.air[0]+1&&i<d.air[1]-1&&Math.min(q.Lto[1],q.Rto[1],q.Lhe[1],q.Rhe[1])<.02)&&'공중인데 발이 바닥에 닿아요']);
  // as printed: shares of the picture in per cent
  const k=d.ink,pc=Object.entries(k).map(([q,x])=>`${q} ${x.toFixed(2)}`).join(', ');console.log(`       ${name}: ${pc}`);
  check(`${name}: 302cm 점프와 같은 그림`,[k.light<1&&'하얀 점으로 찍은 사람이 안 보여요',k.lime<.12&&'라임색 신발이 안 보여요',k.blue<(front?4:7)&&'파란 매트가 안 보여요',k.black<40&&'바탕이 검지 않아요',d.down.ghosts<2&&'잔상이 없어요',d.down.trail<5&&'지나간 길이 없어요',!/같은 체형의 사람/.test(d.note)&&'설명이 예전 그대로예요',!(front?/앞뒤로 움직인 정도는 카메라 한 대로/:/옆으로 벌어진 정도는 카메라 한 대로/).test(d.note)&&'무엇이 어림한 것인지 틀리게 말해요',/줄자/.test(d.note)!==!!d.air&&'줄자 설명이 종목과 안 맞아요']);
  if(d.tap?.s){const q=d.tap,dir=Math.sign(d.p3[d.air[1]].root[0]-d.p3[0].root[0]),n=x=>parseFloat(x.t);
    check(`${name}: 단추`,[['side','front','back','top'].some(v=>q[v].on!==v)&&'누른 방향이 표시되지 않아요',!(q.front.v[0]*dir>4)&&'정면이 앞이 아니에요',!(q.back.v[0]*dir<-4)&&'뒤가 뒤가 아니에요',!(q.top.v[1]>5)&&'위가 위가 아니에요',!(q.side.v[2]>4)&&'측면이 옆이 아니에요',
      q.g0.ghosts&&'잔상을 꺼도 보여요',!(q.g1.ghosts>1)&&'잔상이 다시 안 나와요',(q.r0.trail||q.r0.bead)&&'궤적을 꺼도 보여요',!(q.r1.trail&&q.r1.bead)&&'궤적이 다시 안 나와요',!(Math.abs(n(q.k)-d.t[d.keys[1]])<.02)&&'「도약 순간」이 그 순간이 아니에요',!(n(q.p1)>n(q.k)+.02)&&'재생이 안 돼요',q.p2.t!==q.p3.t&&'멈춰도 계속 움직여요',!(n(q.s)<n(q.p2))&&'막대를 눌러도 그 자리로 안 가요'])}
  if(d.air){
    // the heel touches down between two frames: the tape ends in between
    const dir=Math.sign(d.p3[d.air[1]].root[0]-d.p3[0].root[0]),back=i=>{const J=d.p3[i];return (dir>0?Math.min(J.Lhe[0],J.Rhe[0]):Math.max(J.Lhe[0],J.Rhe[0]))-dir*.027},tip=dir>0?Math.max(d.p3[0].Lto[0],d.p3[0].Rto[0]):Math.min(d.p3[0].Lto[0],d.p3[0].Rto[0]);
    check(`${name}: 줄자`,[!(Math.abs(d.down.line-tip-dir*.03)<.025)&&'출발선이 신발 앞이 아니에요',d.up.cm>1&&'뛰기 전인데 줄자가 나와 있어요',d.fly.some(([i,q])=>q.cm>1&&Math.abs(q.end-back(i))>.03)&&'공중에서 줄자 끝이 뒤꿈치를 놓쳐요',!(d.fly.at(-1)[1].cm>50)&&'공중에서 줄자가 안 따라가요',d.fly.some(([,q])=>q.label)&&'착지 전에 기록이 떠요',!((d.down.end-back(d.air[1]))*dir>-.03&&(back(d.air[1]+1)-d.down.end)*dir>-.03)&&'착지에서 줄자 끝이 뒤꿈치가 아니에요',!(Math.abs(d.down.cm-d.rec)<=1)&&`줄자가 ${d.down.cm.toFixed(0)}cm인데 넣은 기록은 ${d.rec}cm예요`,!(d.down.label&&d.down.strip)&&'착지했는데 기록이나 줄자가 안 보여요',d.down.ball&&'제멀에 공이 있어요'])}
  else{
    const far=(q,i)=>Math.hypot(...[0,1,2].map(c=>q.ball[c]-(d.p3[i].Lwr[c]+d.p3[i].Rwr[c])/2)),r=d.keys[2];
    check(`${name}: 공`,[(!d.hold.length||[...d.hold,[r,d.down]].some(([i,q])=>!q.ball||far(q,i)>.16))&&'놓기 전인데 공이 손에 없어요',!(d.gone.ball&&far(d.gone,Math.min(d.t.length-1,r+6))>.6)&&'놓았는데 공이 안 날아가요',[d.down,d.gone].some(q=>q.strip||q.label||q.cm>0)&&'메디신볼에 줄자가 있어요',d.down.bead&&'메디신볼에 엉덩이 점이 있어요']);
    // the way the body faces at the release: the ball flies there, and the views are named after it
    const J=d.p3[r],h=[0,2].map(c=>J.Lhip[c]-J.Rhip[c]),l=Math.hypot(...h),f=[-h[1]/l,h[0]/l],on=(v,w=f)=>v[0]*w[0]+v[2]*w[1],w=front?f:[Math.sign(d.gone.ball[0]-d.down.ball[0]),0],q=d.tap,by=(a,b)=>a.map((x,c)=>x-b[c]);
    check(`${name}: 보는 방향 (${front?'정면에서':'옆에서'} 찍은 던지기)`,[d.first!==(front?f[1]>0?'front':'back':'side')&&`처음에 찍은 방향으로 안 보여요 (${d.first})`,!(on(by(d.gone.ball,d.down.ball),w)>.5)&&'공이 앞으로 안 날아가요',!(Math.abs(on(q.side.v,w))<.4&&Math.hypot(q.side.v[0],q.side.v[2])>4)&&'측면이 옆이 아니에요',!(on(q.front.v,w)>4)&&'정면이 앞이 아니에요',!(on(q.back.v,w)<-4)&&'뒤가 뒤가 아니에요',!(q.top.v[1]>5)&&'위가 위가 아니에요',
      front&&['L','R'].some(L=>on(by(J[L+'wr'],J[L+'sh']))<-.05)&&'놓는 순간에 팔이 아직 머리 뒤에 있어요']);
    if(front){const apart=span.map(i=>Math.hypot(d.p3[i].Lan[0]-d.p3[i].Ran[0],d.p3[i].Lan[2]-d.p3[i].Ran[2])),high=span.map(i=>Math.abs(d.p3[i].Lan[1]-d.p3[i].Ran[1]));
      check(`${name}: 두 발`,[Math.max(...apart)-Math.min(...apart)>.05&&`발 간격이 변해요 (${Math.min(...apart).toFixed(2)}~${Math.max(...apart).toFixed(2)}m)`,Math.max(...high)>.03&&'두 발의 높이가 달라요',!(Math.max(...apart)>.1)&&'두 발이 붙어 있어요',(q=>Math.max(...[0,2].map(c=>Math.max(...q.map(x=>x[c]))-Math.min(...q.map(x=>x[c]))))>.06)(span.map(i=>[0,1,2].map(c=>(d.p3[i].Lan[c]+d.p3[i].Ran[c])/2)))&&'두 발이 미끄러져요',!(Math.max(...span.map(i=>Math.min(d.p3[i].Lto[1],d.p3[i].Rto[1])))<.12)&&'서 있는데 몸이 떠올라요',!(Math.max(...span.map(i=>d.p3[i].root[1]))>.8)&&'일어서도 다리가 안 펴져요']);
      // each arm is where the picture has it, also when the two do not do the same
      const u=.86/(mid(d.P[r],[23,24])[1]-Math.min(d.P[r][27][1],d.P[r][28][1])),off=[['Lel',13],['Rel',14],['Lwr',15],['Rwr',16]].map(([k,j])=>{const e=span.filter(i=>d.P[i]).map(i=>(d.p3[i][k][0]-d.p3[i].neck[0]-(d.P[i][j][0]-mid(d.P[i],[11,12])[0])*u)**2);return Math.sqrt(e.reduce((a,b)=>a+b,0)/e.length)});
      check(`${name}: 두 팔`,[Math.max(...off)>.1&&`팔이 영상과 달라요 (${off.map(x=>x.toFixed(2)).join(', ')}m)`])}}
}
const lj=files.find(f=>JSON.parse(fs.readFileSync(f,'utf8')).ev!=='mb'),mbs=files.filter(f=>JSON.parse(fs.readFileSync(f,'utf8')).ev==='mb'),mb=mbs[0];
const q=[...files.map(f=>async()=>judge(await one(f,{tap:f===lj}))),...[lj,mb].filter(Boolean).map(f=>async()=>judge(await one(f,{flip:1}))),...(mbs[1]?[async()=>judge(await one(mbs.at(-1),{stray:1}))]:[]),
  ...(lj?[async()=>{const {d,name}=await one(lj,{rec:'150'}),e=d.end;check(`${name}: 영상과 너무 다른 기록을 넣으면`,[e.strip&&'맞지 않는 숫자의 줄자가 나와요',!e.label&&'착지 표시가 없어요'])},
  async()=>{const all=J(JSON.parse(fs.readFileSync(lj,'utf8')).fr),{d,name}=await one(lj,{cut:all[Math.round(all.length*.76)][0]}),e=d.end;check(`${name}: 착지 전에 영상이 끝나면`,[!(d.p3?.length>10)&&'3D가 없어요',(e.strip||e.label||e.cm>1)&&'착지를 못 봤는데 줄자나 기록이 나와요'])}]:[]),
  // a jump filmed from the front rather than from the side: it goes the way the body faces, along the mat
  ...(lj?[60,-65].map(turn=>async()=>{const {d,name}=await one(lj,{turn,rec:'302'}),P=d.p3,[a,b]=d.air,o=P[a],h=[0,2].map(c=>o.Lhip[c]-o.Rhip[c]),g=[0,2].map(c=>P[b].root[c]-o.root[c]),cs=(g[1]*h[0]-g[0]*h[1])/Math.hypot(...h)/Math.hypot(...g);
    check(`${name}: 카메라가 ${turn}° 돌아간 멀리뛰기`,[!(cs>.9)&&`몸이 보는 쪽으로 안 뛰어요 (${(Math.acos(cs)*DEG).toFixed(0)}° 어긋남)`,!(Math.abs(P[b].root[2]-P[0].root[2])<.4)&&'매트 밖에 내려요',!(Math.hypot(...g)>1.2)&&'제자리에서 뛰어요',!d.end.label&&'착지 표시가 없어요'])}):[]),
  // one analysis after the other on the same page: nothing of the one before is left in the picture
  ...(lj&&mb?[async()=>{
    const c=await b.newContext({serviceWorkers:'block',viewport:{width:1000,height:760}}),p=await c.newPage(),miss=[];p.on('pageerror',e=>miss.push(e.message));await ready(p);let n=0;
    for(const [f,flip] of [[lj],[mbs.at(-1)],[lj,1],[mb]]){
      await feed(p,f,{flip});await p.locator('#c3').scrollIntoViewIfNeeded();const q=await p.evaluate(()=>{const d=window.__pec,T=window.__3d.T;return {t:d.fr[Math.max(...d.keys.map(k=>k.i))].t,all:T.scene.children.length,ev:d.ev}}),e=await scene(p,q.t),jump=q.ev==='lj',at=path.basename(f)+(flip?' (왼쪽으로)':'');
      if(e.strip!==jump||e.label!==jump)miss.push(`${at}: 줄자가 ${jump?'없어요':'남아 있어요'}`);if(!!e.ball===jump)miss.push(`${at}: 공이 ${jump?'남아 있어요':'없어요'}`);if(e.bead!==jump)miss.push(`${at}: 엉덩이 점이 틀려요`);if(jump&&(e.end-e.line)*(flip?-1:1)<1)miss.push(`${at}: 줄자가 반대쪽이에요`);if(n&&q.all!==n)miss.push(`${at}: 그림에 남은 것이 있어요 (${n} → ${q.all})`);n=q.all}
    await c.close();check('이어서 분석하기 (멀리뛰기, 던지기, 왼쪽으로 멀리뛰기, 던지기)',miss)}]:[]),
  async()=>{const {d,name}=await one(files[0],{block:'**/athlete.js*'});check(`${name}: 3D 파일을 못 받았을 때`,[!/새로고침/.test(d.hud)&&`안내가 없어요 (${d.hud})`,!(d.said>100)&&'코치의 말이 안 보여요'])},
  async()=>{const {d,name}=await one(files[0],{flat:1});check(`${name}: 3D가 안 되는 기기`,[!/볼 수 없어요/.test(d.hud)&&`안내가 없어요 (${d.hud})`,!(d.said>100)&&'코치의 말이 안 보여요'])}];
await Promise.all([0,1,2].map(async()=>{while(q.length){const f=q.shift();try{await f()}catch(e){bad++;cases++;console.log('  틀림: 끝까지 못 갔어요:',e.message.slice(0,300))}}}));
await b.close();srv.close();fs.rmSync(tmp,{recursive:true,force:true});console.log(`\n요약: ${cases}개 중 ${bad}개 실패`);process.exit(bad?1:0);
