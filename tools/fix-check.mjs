// Checks the "분석이 틀렸나요?" card end to end: inject a test fixture's joint data, move one scene by
// hand ("지금 화면"), press "고친 장면으로 다시 분석", and see that the scene moved, the rest was found
// again around it, and "고친 것 모두 취소" brings the first answer back.
//   node tools/fix-check.mjs            (uses tests/fixtures; needs ffmpeg and playwright with chromium)
import {createRequire} from 'module';import http from 'http';import fs from 'fs';import path from 'path';import os from 'os';import {execFileSync} from 'child_process';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
// fixture, scene to move, where to put it (seconds)
const CASES=[['lj_302cm_side.json','착지',4.85],['sj_back_view.json','도약 순간',5.35],['mb_side.json','공 놓는 순간',3.75]];
const types={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm','.mp4':'video/mp4'};
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'fixcheck-'));
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);const f=u.startsWith('/__tmp/')?path.join(tmp,path.basename(u)):path.join(root,u==='/'?'index.html':u);
  fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})}).listen(0);
const b=await chromium.launch();let bad=0;
for(const [file,scene,t]of CASES){
  const P=JSON.parse(fs.readFileSync(path.join(root,'tests/fixtures',file),'utf8'));
  const A=typeof P.auto==='string'?JSON.parse(P.auto):P.auto,FR=typeof P.fr==='string'?JSON.parse(P.fr):P.fr;
  const dur=Math.ceil(FR[FR.length-1][0]+1),vid=path.join(tmp,`blank_${A.vw}x${A.vh}_${dur}.mp4`);
  if(!fs.existsSync(vid))execFileSync('ffmpeg',['-loglevel','error','-y','-f','lavfi','-i',`color=c=gray:s=${Math.round(A.vw/2)*2}x${Math.round(A.vh/2)*2}:r=30:d=${dur}`,'-pix_fmt','yuv420p',vid]);
  const p=await (await b.newContext({serviceWorkers:'block',viewport:{width:1280,height:900}})).newPage();
  p.on('pageerror',e=>console.log('  page error:',e.message));
  await p.goto(`http://localhost:${srv.address().port}/#debug`);
  await p.waitForFunction(()=>/준비 완료/.test(document.getElementById('st').textContent),null,{timeout:120000});
  await p.click(`#evs button[data-ev="${P.ev}"]`);await p.setInputFiles('#file',vid);
  await p.waitForFunction(()=>!document.getElementById('go').disabled,null,{timeout:60000});
  const fr=FR.map(([tt,pp,ww,u])=>({t:tt,...(u?{bad:1}:{}),p:pp?Array.from({length:pp.length/3},(_,i)=>({x:pp[3*i],y:pp[3*i+1],z:0,visibility:pp[3*i+2]})):null,w:ww?Array.from({length:ww.length/4},(_,i)=>({x:ww[4*i],y:ww[4*i+1],z:ww[4*i+2],visibility:ww[4*i+3]})):null}));
  await p.evaluate(([fr,e,f])=>window.__inject(fr,e,f),[fr,P.ev,P.fps]);
  const card=()=>p.evaluate(()=>Object.fromEntries([...document.querySelectorAll('#fbKeys>div')].map(d=>[d.querySelector('span').textContent,[parseFloat(d.querySelector('b').textContent),d.querySelector('b').classList.contains('kept')]])));
  const before=await card(),j=Object.keys(before).indexOf(scene);
  const miss=[];
  if(j<0)miss.push(`장면 "${scene}" 없음`);
  else{
    await p.evaluate(t=>new Promise(r=>{const v=document.getElementById('vid');v.onseeked=()=>r();v.currentTime=t}),t);
    await p.click(`#fbKeys button[data-j="${j}"]`);await p.click('#fbApply');
    await p.waitForFunction(()=>/다시 분석했어요|쓰지 못해|그대로예요|하지 못했어요/.test(document.getElementById('fbSt').textContent),null,{timeout:120000});
    const msg=await p.textContent('#fbSt'),after=await card();
    if(!/고친 장면으로 다시 분석했어요/.test(msg))miss.push(`안내: ${msg.slice(0,80)}`);
    if(!(Math.abs(after[scene]?.[0]-t)<=.02&&after[scene]?.[1]))miss.push(`${scene}: ${after[scene]?.[0]}초 (고친 값 ${t}초로 바뀌고 '고침' 표시가 있어야 함)`);
    await p.click('#fbUndo');
    await p.waitForFunction(()=>/처음 분석 결과로/.test(document.getElementById('fbSt').textContent),null,{timeout:60000});
    const undone=await card();
    for(const [n,[x]]of Object.entries(before))if(!(Math.abs(undone[n]?.[0]-x)<=.005))miss.push(`취소 후 ${n}: ${undone[n]?.[0]}초 (처음 ${x}초)`);
    console.log(`\n# ${file}: ${scene} ${before[scene][0]} → ${t}초`);
    console.log('  고친 뒤:',Object.entries(after).map(([n,[x,k]])=>`${n} ${x}${k?'(고침)':''}`).join(', '));
  }
  await p.close();
  if(miss.length){bad++;console.log('  틀림:',miss.join(' / '))}else console.log('  통과');
}
console.log(`\n요약: ${CASES.length}개 중 ${bad}개 실패`);
await b.close();srv.close();process.exit(bad?1:0);
