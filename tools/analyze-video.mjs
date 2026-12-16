// Run the site's whole analysis (pose detection included) on a video, as a visitor would.
//   node tools/analyze-video.mjs <video> <lj|sj|mb|su> [model full|heavy|lite]
// For a clip kept in Drive, add its t0 (from the file description) to the times printed here
// to compare with the visitor's corrections, which are on the original video's clock.
import {createRequire} from 'module';import http from 'http';import fs from 'fs';import path from 'path';
const {chromium}=createRequire(import.meta.url)('playwright');
const [file,ev,MODEL='full']=process.argv.slice(2);
if(!file||!ev){console.error('usage: node tools/analyze-video.mjs <video> <lj|sj|mb|su> [model]');process.exit(2)}
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const types={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm'};
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);const f=path.join(root,u==='/'?'index.html':u);
  fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})}).listen(0);
const b=await chromium.launch();const p=await (await b.newContext({serviceWorkers:'block',viewport:{width:1280,height:900}})).newPage();
p.on('pageerror',e=>console.log('page error:',e.message));
await p.goto(`http://localhost:${srv.address().port}/#debug`);
await p.waitForFunction(()=>/준비 완료/.test(document.getElementById('st').textContent),null,{timeout:120000});
if(MODEL!=='full'){await p.selectOption('#model',MODEL);await p.waitForTimeout(500);await p.waitForFunction(()=>/준비 완료/.test(document.getElementById('st').textContent),null,{timeout:300000})}
await p.click(`#evs button[data-ev="${ev}"]`);await p.fill('#rec',{lj:'250',sj:'60',mb:'10',su:'50'}[ev]);await p.setInputFiles('#file',file);
await p.waitForFunction(()=>!document.getElementById('go').disabled,null,{timeout:60000});
const t0=Date.now();await p.click('#go');
await p.waitForFunction(()=>/분석 완료|못했|찾지|문제|짧아/.test(document.getElementById('st').textContent),null,{timeout:600000});
console.log('상태:',await p.textContent('#st'),`(${((Date.now()-t0)/1000).toFixed(0)}초)`);
const d=await p.evaluate(()=>{const d=window.__pec;if(!d)return null;return {main:d.main,keys:d.keys.map(k=>[k.n,+d.fr[k.i].t.toFixed(3)]),payload:window.__fbPayload()}});
if(d){console.log('값:',d.main.val,d.main.unit,'-',d.main.lab);for(const [n,t] of d.keys)console.log(' ',n.padEnd(18),t);
  const out=file.replace(/\.[^.]+$/,'')+'.analysis.json';fs.writeFileSync(out,JSON.stringify(d.payload));console.log('관절 데이터:',out,'(tools/replay.mjs로 다시 돌릴 수 있어요)')}
await b.close();srv.close();process.exit(d?0:1);
