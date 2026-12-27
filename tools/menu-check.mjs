// Checks that the 메뉴 dropdown stays fully on screen on phones, also when 「홈 화면에 추가」 is offered
// (it then moves into the menu), and that desktops keep it in the header.
//   node tools/menu-check.mjs            (needs playwright with chromium)
import {createRequire} from 'module';import http from 'http';import fs from 'fs';import path from 'path';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const types={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm'};
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);const f=path.join(root,u==='/'?'index.html':u);
  fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})}).listen(0);
const b=await chromium.launch();let bad=0;const CASES=[[320,false],[360,true],[390,true],[430,true],[1280,true]];
for(const [w,inst] of CASES){
  const p=await (await b.newContext({serviceWorkers:'block',viewport:{width:w,height:800}})).newPage();
  await p.goto(`http://localhost:${srv.address().port}/`);await p.waitForSelector('#menuBtn');
  if(inst)await p.evaluate(()=>document.getElementById('inst').classList.remove('hidden'));
  await p.click('#menuBtn');await p.waitForTimeout(200);
  const r=await p.evaluate(()=>{const m=document.getElementById('menu').getBoundingClientRect(),vis=id=>getComputedStyle(document.getElementById(id)).display!=='none';
    return {l:m.left,r:m.right,w:innerWidth,menuInst:vis('instM'),navInst:vis('inst')}});
  const miss=[];
  if(r.l<0||r.r>r.w)miss.push(`메뉴가 화면 밖으로 나가요 (${r.l.toFixed(0)}~${r.r.toFixed(0)}, 화면 ${r.w})`);
  const phone=w<=560;
  if(inst&&phone&&!(r.menuInst&&!r.navInst))miss.push('휴대폰에서는 「홈 화면에 추가」가 메뉴 안에 있어야 해요');
  if(inst&&!phone&&!(r.navInst&&!r.menuInst))miss.push('넓은 화면에서는 「홈 화면에 추가」가 위쪽 줄에 있어야 해요');
  if(!inst&&r.menuInst)miss.push('설치할 수 없는데 메뉴에 「홈 화면에 추가」가 보여요');
  console.log(`# 폭 ${w}${inst?' (설치 가능)':''}: ${miss.length?'틀림: '+miss.join(' / '):'통과'}`);if(miss.length)bad++;
  await p.context().close();
}
console.log(`\n요약: ${CASES.length}개 중 ${bad}개 실패`);
await b.close();srv.close();process.exit(bad?1:0);
