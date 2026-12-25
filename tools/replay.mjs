// Re-run the site's analysis on saved joint data, without the video.
//   node tools/replay.mjs <file.json|dir> ...      payloads sent from the site, or test fixtures
// Each file is what the site's "분석이 틀렸나요?" card sends: {ev, fps, auto, fix, fr}; a frame is [t, 2D, 3D, 1 if unsure]. Fixtures add
// {truth:{keys:{name:seconds}, val, num:{name:true|false|[lo,hi]}}, tol:seconds}. A blank video of the same size stands in for the
// real one (ball colours are lost, so the medicine-ball release falls back to the hands).
// Prints, per file, the site's keys then, the keys now, and the corrections or the truth.
// Exit code 1 if a fixture's truth is missed. Needs ffmpeg and playwright (with its chromium).
import {createRequire} from 'module';import http from 'http';import fs from 'fs';import path from 'path';import os from 'os';import {execFileSync} from 'child_process';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const files=process.argv.slice(2).flatMap(a=>fs.statSync(a).isDirectory()?fs.readdirSync(a).filter(f=>f.endsWith('.json')).sort().map(f=>path.join(a,f)):[a]);
if(!files.length){console.error('usage: node tools/replay.mjs <file.json|dir> ...');process.exit(2)}
const types={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm','.mp4':'video/mp4'};
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'replay-'));
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);const f=u.startsWith('/__tmp/')?path.join(tmp,path.basename(u)):path.join(root,u==='/'?'index.html':u);
  fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})}).listen(0);
const PORT=srv.address().port;
const b=await chromium.launch();let bad=0;const out=[];
for(const file of files){
  const P=JSON.parse(fs.readFileSync(file,'utf8'));
  // 서전트점프 and 윗몸일으키기 were taken off the site on 2026-12-25
  if(!['lj','mb'].includes(P.ev)){console.log(`\n# ${path.basename(file)} (${P.ev}): 사이트에서 뺀 종목이라 건너뛰어요`);continue}
  const A=typeof P.auto==='string'?JSON.parse(P.auto):P.auto,F=typeof P.fix==='string'?JSON.parse(P.fix):(P.fix||{}),FR=typeof P.fr==='string'?JSON.parse(P.fr):P.fr;
  const dur=Math.ceil(FR[FR.length-1][0]+1);
  const vid=path.join(tmp,`blank_${A.vw}x${A.vh}_${dur}.mp4`);
  if(!fs.existsSync(vid))execFileSync('ffmpeg',['-loglevel','error','-y','-f','lavfi','-i',`color=c=gray:s=${Math.round(A.vw/2)*2}x${Math.round(A.vh/2)*2}:r=30:d=${dur}`,'-pix_fmt','yuv420p',vid]);
  const p=await (await b.newContext({serviceWorkers:'block',viewport:{width:1280,height:900}})).newPage();
  p.on('pageerror',e=>console.log('  page error:',e.message));
  await p.goto(`http://localhost:${PORT}/#debug`);
  await p.waitForFunction(()=>/준비 완료/.test(document.getElementById('st').textContent),null,{timeout:120000});
  await p.click(`#evs button[data-ev="${P.ev}"]`);
  await p.setInputFiles('#file',vid);
  await p.waitForFunction(()=>!document.getElementById('go').disabled,null,{timeout:60000});
  const fr=FR.map(([t,pp,ww,bad])=>({t,...(bad?{bad:1}:{}),p:pp?Array.from({length:pp.length/3},(_,i)=>({x:pp[3*i],y:pp[3*i+1],z:0,visibility:pp[3*i+2]})):null,w:ww?Array.from({length:ww.length/4},(_,i)=>({x:ww[4*i],y:ww[4*i+1],z:ww[4*i+2],visibility:ww[4*i+3]})):null}));
  const r=await p.evaluate(([fr,e,f])=>window.__inject(fr,e,f),[fr,P.ev,P.fps]);
  await p.close();
  const now=Object.fromEntries(r.keys),then=Object.fromEntries(A.keys||[]),want={...(F.keys||{}),...(P.truth?.keys||{})};
  const tol=P.tol??(2/P.fps+.01);let miss=[];
  for(const [n,t] of Object.entries(want)){const got=now[n];if(!(Math.abs(got-t)<=tol))miss.push(`${n}: ${got??'없음'} (맞는 값 ${t})`)}
  // truth.num: {name: true|false} must match exactly, {name: [lo, hi]} must fall in the range
  for(const [k,w] of Object.entries(P.truth?.num||{})){const g=r.num?.[k];if(Array.isArray(w)?!(g>=w[0]&&g<=w[1]):g!==w)miss.push(`${k}: ${g??'없음'} (맞는 값 ${JSON.stringify(w)})`)}
  // truth.cav: words the caption under the score must contain
  if(P.truth?.cav&&!String(r.main.cav||'').includes(P.truth.cav))miss.push(`점수 설명에 "${P.truth.cav}" 없음`);
  if(P.truth?.val!=null&&P.truth.valTol!=null&&!(Math.abs(r.main.val-P.truth.val)<=P.truth.valTol))miss.push(`값: ${r.main.val} (맞는 값 ${P.truth.val})`);
  if(P.truth&&miss.length)bad++;
  const row={file:path.basename(file),ev:P.ev,valThen:A.main,valNow:r.main.val,valTrue:P.truth?.val??F.val??null,then,now,want,miss,memo:F.memo||''};out.push(row);
  console.log(`\n# ${row.file} (${P.ev}, ${P.fps}fps)${P.truth?' [fixture]':''}`);
  console.log(`  값: 그때 ${A.main} → 지금 ${r.main.val}${row.valTrue!=null?`  (실제 ${row.valTrue})`:''}`);
  for(const n of new Set([...Object.keys(then),...Object.keys(now),...Object.keys(want)]))
    console.log(`  ${n.padEnd(18)} 그때 ${String(then[n]??'-').padStart(5)}  지금 ${String(now[n]??'-').padStart(5)}${want[n]!=null?`  맞는 값 ${want[n]}`:''}`);
  if(F.memo)console.log('  메모:',F.memo);
  if(miss.length)console.log('  틀림:',miss.join(' / '));
}
fs.writeFileSync(path.join(tmp,'replay.json'),JSON.stringify(out,null,1));
console.log(`\n요약: ${files.length}개, 기준을 놓친 테스트 ${bad}개. 자세한 결과 ${path.join(tmp,'replay.json')}`);
await b.close();srv.close();process.exit(bad?1:0);
