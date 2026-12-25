// Run the site's whole analysis (pose detection included) on a video, as a visitor would.
//   node tools/analyze-video.mjs <video> <lj|mb>
// For a clip kept in Drive, add its t0 (from the file description) to the times printed here
// to compare with the visitor's corrections, which are on the original video's clock.
import {createRequire} from 'module';import http from 'http';import fs from 'fs';import path from 'path';
const {chromium}=createRequire(import.meta.url)('playwright');
const [file,ev]=process.argv.slice(2);
if(!file||!['lj','mb'].includes(ev)){console.error('usage: node tools/analyze-video.mjs <video> <lj|mb>');process.exit(2)}
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const types={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm'};
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);const f=path.join(root,u==='/'?'index.html':u);
  fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})}).listen(0);
const b=await chromium.launch();const p=await (await b.newContext({serviceWorkers:'block',viewport:{width:1280,height:900}})).newPage();
p.on('pageerror',e=>console.log('page error:',e.message));
await p.goto(`http://localhost:${srv.address().port}/#debug`);
await p.waitForFunction(()=>/준비 완료/.test(document.getElementById('st').textContent),null,{timeout:120000});
await p.click(`#evs button[data-ev="${ev}"]`);await p.fill('#rec',{lj:'250',mb:'10'}[ev]);
// what participants send says nothing about sex or height: the standard height the page itself falls back on
await p.selectOption('#sex','-');await p.fill('#ht','172');await p.setInputFiles('#file',file);
await p.waitForFunction(()=>!document.getElementById('go').disabled,null,{timeout:60000});
const t0=Date.now();await p.click('#go');
await p.waitForFunction(()=>/분석 완료|못했|찾지|문제|짧아/.test(document.getElementById('st').textContent),null,{timeout:1200000});
console.log('상태:',await p.textContent('#st'),`(${((Date.now()-t0)/1000).toFixed(0)}초)`);
const d=await p.evaluate(()=>{const d=window.__pec;if(!d)return null;return {coach:d.coach.map(c=>[c.n,{good:'좋아요',ok:'무난해요',mid:'부족해요',bad:'꼭 고쳐요'}[c.lv],c.why||'',c.say]),keys:d.keys.map(k=>[k.n,+d.fr[k.i].t.toFixed(3)]),payload:window.__fbPayload()}});
if(d){for(const [n,t] of d.keys)console.log(' ',n.padEnd(18),t);for(const c of d.coach)console.log('  코치:',c.filter(Boolean).join(' / '));
  const out=file.replace(/\.[^.]+$/,'')+'.analysis.json';fs.writeFileSync(out,JSON.stringify(d.payload));console.log('관절 데이터:',out,'(tools/replay.mjs로 다시 돌릴 수 있어요)')}
await b.close();srv.close();process.exit(d?0:1);
