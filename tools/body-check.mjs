// Checks the 3D body in the results against the picture it was made from: the lean at the lowest pose, at
// take-off and at landing, the trunk, how far the hips travel from one frame to the next, that neither feet
// nor hands go through the floor, that the shoes stand still while they should, and that the tape on the mat
// says what the athlete typed in. Then the same page without athlete.js: the plain mannequin has to stand in.
//   node tools/body-check.mjs [stored analyses…]      (needs ffmpeg and playwright with chromium)
import {createRequire} from 'module';import http from 'http';import fs from 'fs';import path from 'path';import os from 'os';import {execFileSync} from 'child_process';
const {chromium}=createRequire(import.meta.url)('playwright');
const here=path.dirname(new URL(import.meta.url).pathname),root=path.resolve(process.env.SITE||path.join(here,'..'));
const files=process.argv.slice(2).length?process.argv.slice(2):['lj_302cm_side_recheck','lj_leaves_frame_recheck','mb_side_recheck'].map(f=>path.join(here,'../tests/fixtures',f+'.json'));
const STUB=`export class PoseLandmarker{static async createFromOptions(){return new PoseLandmarker()}
  detectForVideo(){return {landmarks:[],worldLandmarks:[]}} detect(){return {landmarks:[],worldLandmarks:[]}} async setOptions(){} close(){}}`;
const types={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.json':'application/json','.woff2':'font/woff2'};
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);
  if(u==='/vision_bundle.mjs'){r.writeHead(200,{'content-type':'text/javascript'});r.end(STUB);return}
  if(u==='/pose.task'){r.writeHead(200,{'content-type':'application/octet-stream'});r.end(Buffer.alloc(64));return}
  const f=path.join(root,u==='/'?'index.html':u);
  fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})}).listen(0);
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'bodycheck-')),J=x=>typeof x==='string'?JSON.parse(x):x;
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});let bad=0,cases=0;
const check=(name,miss)=>{cases++;miss=miss.filter(Boolean);if(!miss.length)console.log(`  통과: ${name}`);else{bad++;console.log(`  틀림: ${name}: ${miss.join(' / ')}`)}};
const DEG=180/Math.PI,wrap=x=>((x+540)%360+360)%360-180,med=a=>{const s=a.filter(Number.isFinite).sort((x,y)=>x-y);return s.length?s[s.length>>1]:NaN};
async function one(file,{block,rec}={}){
  const S=JSON.parse(fs.readFileSync(file,'utf8')),A=J(S.auto),FR=J(S.fr),ev=S.ev||'lj',dur=Math.ceil(FR[FR.length-1][0]+1),vid=path.join(tmp,`${path.basename(file)}_${block?1:0}.mp4`);
  execFileSync('ffmpeg',['-loglevel','error','-y','-f','lavfi','-i',`color=c=gray:s=${Math.round(A.vw/2)*2}x${Math.round(A.vh/2)*2}:r=10:d=${dur}`,'-preset','ultrafast','-pix_fmt','yuv420p',vid]);
  const c=await b.newContext({serviceWorkers:'block',viewport:{width:1000,height:760}});if(block)await c.route(block,r=>r.abort());
  const p=await c.newPage(),name=path.basename(file).replace(/(_recheck)?\.json$/,'');p.on('pageerror',e=>{bad++;console.log(`  페이지 오류 (${name}):`,e.message)});
  await p.goto(`http://localhost:${srv.address().port}/?new#debug`);await p.waitForFunction(()=>/준비 완료/.test(document.getElementById('st').textContent),null,{timeout:60000});
  await p.click(`#evs button[data-ev="${ev}"]`);await p.fill('#rec',rec||{lj:'250',mb:'10'}[ev]);await p.selectOption('#sex','남');await p.fill('#ht','175');
  await p.setInputFiles('#file',vid);await p.waitForFunction(()=>!document.getElementById('go').disabled,null,{timeout:60000});
  const fr=FR.map(([t,q,w,x])=>({t,...(x?{bad:1}:{}),p:q?Array.from({length:33},(_,i)=>({x:q[3*i],y:q[3*i+1],z:0,visibility:q[3*i+2]})):null,w:w?Array.from({length:33},(_,i)=>({x:w[4*i],y:w[4*i+1],z:w[4*i+2],visibility:w[4*i+3]})):null}));
  await p.evaluate(async([fr,e,F])=>{await window.__inject(fr,e,F)},[fr,ev,S.fps||30]);await p.waitForTimeout(600);
  const d=await p.evaluate(([vw,vh])=>{const d=window.__pec;return {ev:d.ev,p3:d.p3,P:d.fr.map(f=>f.p&&f.p.map(q=>[q.x*vw,-q.y*vh])),t:d.fr.map(f=>f.t),keys:d.keys.map(k=>k.i),air:d.vis?.air||null,side:d.s.side||'L',knee:d.s.knee,hipA:d.s.hipA,land:d.land3,clr:d.floor?.ok?d.floor.clr:null}},[A.vw,A.vh]);
  d.shot=await p.locator('#c3').screenshot().then(x=>x.toString('base64'));
  d.lime=await p.evaluate(async src=>{const m=new Image();m.src='data:image/png;base64,'+src;await m.decode();const k=document.createElement('canvas');k.width=m.width;k.height=m.height;const g=k.getContext('2d');g.drawImage(m,0,0);const d=g.getImageData(0,0,m.width,m.height).data;let lime=0,blue=0,light=0;
    for(let j=0;j<d.length;j+=4){const [r,g,b]=[d[j],d[j+1],d[j+2]];if(g>150&&r>120&&b<g*.62)lime++;else if(b>120&&r<70)blue++;else if(r>150&&g>150&&b>150)light++}return {lime,blue,light}},d.shot);
  d.note=await p.evaluate(()=>[...document.querySelectorAll('#sec3d .note')].filter(e=>e.getClientRects().length).map(e=>e.textContent).join(' '));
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
  const v=x=>x.map(y=>Math.round(y)+'°').join(', ');
  check(`${name}: 몸 기울기 (가장 낮은 자세, 도약, 착지 또는 던지기 장면) ${v(lean)}`,[lean.some(x=>!(Math.abs(x)<=lim))&&`영상과 ${lim}° 넘게 달라요`,!(trunk<3)&&`상체가 영상과 ${trunk.toFixed(1)}° 달라요`]);
  check(`${name}: 움직임`,[!(step<7.5)&&`엉덩이가 1초에 ${step.toFixed(1)}m로 튀어요`,low<-.01&&`몸이 바닥을 ${(-low*100).toFixed(0)}cm 뚫어요`,hand<.02&&'손이 바닥에 묻혀요']);
  if(d.air)check(`${name}: 발`,[slip(i0,Math.max(i0,d.air[0]-6),S+'to')>4&&'뛰기 전에 발이 미끄러져요',!d.land&&'착지한 자리를 못 정했어요',d.p3.some((q,i)=>i>d.air[0]+1&&i<d.air[1]-1&&Math.min(q.Lto[1],q.Rto[1],q.Lhe[1],q.Rhe[1])<.02)&&'공중인데 발이 바닥에 닿아요']);
  check(`${name}: 그림`,[d.lime.light<900&&'사람이 안 보여요',d.lime.lime<60&&'라임색 신발이나 표시가 안 보여요',d.ev==='lj'&&d.lime.blue<2500&&'파란 매트가 안 보여요',!/같은 체형의 사람/.test(d.note)&&'설명이 예전 그대로예요']);
}
const q=[...files.map(f=>async()=>judge(await one(f))),async()=>{const {d,name}=await one(files[0],{block:'**/athlete.js*'});check(`${name}: 몸 파일을 못 받았을 때`,[!(d.p3?.length>10)&&'3D가 없어요',d.lime.light<600&&'마네킹이 안 보여요'])}];
await Promise.all([0,1,2].map(async()=>{while(q.length){const f=q.shift();try{await f()}catch(e){bad++;cases++;console.log('  틀림: 끝까지 못 갔어요:',e.message.slice(0,300))}}}));
await b.close();srv.close();fs.rmSync(tmp,{recursive:true,force:true});console.log(`\n요약: ${cases}개 중 ${bad}개 실패`);process.exit(bad?1:0);
