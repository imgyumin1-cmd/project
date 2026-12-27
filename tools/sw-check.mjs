// Checks the offline copy (sw.js) the way a returning phone meets it:
//  1. a changed app name or icon (manifest.webmanifest, icon-*.png) shows up on the next visit,
//  2. a new sw.js does not make the phone download the ~20 MB engine again,
//  3. the page, font, engine and app files still open with no network,
//  4. the files of the 3D athlete are kept under the very addresses (?v=…) the page asks for.
//   node tools/sw-check.mjs            (needs playwright with chromium)
import {createRequire} from 'module';import http from 'http';import fs from 'fs';import path from 'path';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const types={'.html':'text/html; charset=utf-8','.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm','.css':'text/css','.woff2':'font/woff2','.png':'image/png','.webmanifest':'application/manifest+json'};
const ENGINE=['/vision_bundle.mjs','/wasm/vision_wasm_internal.js','/wasm/vision_wasm_internal.wasm','/pose.task','/lib/three.module.min.js','/lib/addons/controls/OrbitControls.js'];
const read=f=>fs.readFileSync(path.join(root,f),'utf8'),asked=[...new Set(['index.html','leap.js','model.js'].flatMap(f=>[...read(f).matchAll(/(?:import\(|from )'\.\/([\w-]+\.js\?v=\d+)'/g)].map(m=>'/'+m[1])))].sort();
const over=new Map(),hits={};
// no-store, so every request the browser does not answer from the offline copy reaches this server and is counted
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]),key=u==='/'?'/index.html':u;hits[key]=(hits[key]||0)+1;
  const send=d=>{r.writeHead(200,{'content-type':types[path.extname(key)]||'application/octet-stream','cache-control':'no-store'});r.end(d)};
  if(over.has(key))return send(over.get(key));
  fs.readFile(path.join(root,key),(e,d)=>{if(e){r.writeHead(404);r.end();return}send(d)})}).listen(0);
const URL0=`http://localhost:${srv.address().port}/`;
const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:390,height:844}});const p=await ctx.newPage();
const fails=[];const check=(ok,msg)=>{console.log(`# ${msg}: ${ok?'통과':'틀림'}`);if(!ok)fails.push(msg)};
const ready=()=>p.waitForFunction(()=>/준비 완료/.test(document.getElementById('st')?.textContent||''),null,{timeout:120000});
const controlled=()=>p.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:60000});

// first visit: the engine loads, then the offline copy is made
await p.goto(URL0);await ready();await controlled();
const keys=await p.evaluate(async()=>(await (await caches.open('pec-v1')).keys()).map(q=>{const u=new URL(q.url);return u.pathname+u.search}));
check(ENGINE.every(u=>keys.includes(u))&&keys.includes('/manifest.webmanifest')&&keys.includes('/icon-192.png'),'첫 방문 뒤 엔진과 앱 파일이 기기에 저장됨');
const kept=keys.filter(k=>/\?v=/.test(k)).sort();
check(asked.length>=4&&asked.join()===kept.join(),`3D 선수 파일도 페이지가 부르는 주소 그대로 저장됨 (${kept.join(', ')||'없음'}${asked.join()===kept.join()?'':`, 페이지가 부르는 것: ${asked.join(', ')}`})`);

// the site changes only its app name (sw.js stays the same)
const man=JSON.parse(fs.readFileSync(path.join(root,'manifest.webmanifest'),'utf8'));man.short_name='CHECK-NEW-NAME';
over.set('/manifest.webmanifest',JSON.stringify(man));
await p.reload();await ready();
const name=await p.evaluate(async()=>(await (await fetch('manifest.webmanifest')).json()).short_name);
check(name==='CHECK-NEW-NAME',`sw.js가 그대로여도 바뀐 앱 이름이 다음 방문에 바로 보임 (받은 이름: ${name})`);

// then the site changes its sw.js
over.set('/sw.js',fs.readFileSync(path.join(root,'sw.js'),'utf8')+'\n// changed by sw-check\n');
for(const k of Object.keys(hits))delete hits[k];
await p.evaluate(async()=>{const reg=await navigator.serviceWorker.getRegistration();
  const changed=new Promise((res,rej)=>{navigator.serviceWorker.addEventListener('controllerchange',res,{once:true});setTimeout(()=>rej(new Error('new sw.js never took over')),60000)});
  await reg.update();await changed});
await p.reload();await ready();
const again=ENGINE.filter(u=>hits[u]);
check(!again.length,'새 sw.js가 엔진을 다시 받지 않음'+(again.length?` (다시 받은 파일: ${again.join(', ')})`:''));

// no network at all
await ctx.setOffline(true);
let pageOk=true;try{await p.reload();await ready()}catch{pageOk=false}
check(pageOk,'인터넷이 없어도 페이지와 분석 엔진이 열림');
if(pageOk){
  const off=await p.evaluate(async()=>{const get=async u=>{try{return (await fetch(u)).ok}catch{return false}};
    return {man:await get('manifest.webmanifest'),icon:await get('icon-512.png'),font:await get('fonts/pretendard/pretendardvariable-dynamic-subset.css'),man3:await import('./leap.js?v='+(document.documentElement.outerHTML.match(/leap\.js\?v=(\d+)/)||[])[1]).then(m=>typeof m.cast==='function',()=>false)}});
  check(off.man&&off.icon,'인터넷이 없어도 앱 이름과 아이콘이 열림');
  check(off.font,'인터넷이 없어도 글꼴이 열림');
  check(off.man3,'인터넷이 없어도 3D 선수가 열림');
}
await ctx.setOffline(false);

console.log(`\n요약: ${fails.length?fails.length+'개 실패':'모두 통과'}`);
await b.close();srv.close();process.exit(fails.length?1:0);
