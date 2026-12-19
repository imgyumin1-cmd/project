// Checks the "분석 개선에 참여할까요?" screen that comes before the first analysis on a device:
// both answers start the analysis, joining needs the 14+ box, the answer is remembered, closing the
// screen starts nothing, and a visitor who already joined is not asked again. Nothing is sent.
//   node tools/join-check.mjs            (needs ffmpeg and playwright with chromium)
import {createRequire} from 'module';import http from 'http';import fs from 'fs';import path from 'path';import os from 'os';import {execFileSync} from 'child_process';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const types={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm','.mp4':'video/mp4'};
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'joincheck-')),vid=path.join(tmp,'blank.mp4');
execFileSync('ffmpeg',['-loglevel','error','-y','-f','lavfi','-i','color=c=gray:s=640x360:r=30:d=2','-pix_fmt','yuv420p',vid]);
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);const f=path.join(root,u==='/'?'index.html':u);
  fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})}).listen(0);
const b=await chromium.launch();let bad=0,sent=0;
const isOpen=p=>p.evaluate(()=>document.getElementById('joinDlg').open);
const share=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('pec.share')||'null'));
const started=p=>p.waitForFunction(()=>document.getElementById('go').disabled||!document.getElementById('load').classList.contains('hidden'),null,{timeout:5000}).then(()=>true,()=>false);
const finished=p=>p.waitForFunction(()=>!document.getElementById('go').disabled&&document.getElementById('load').classList.contains('hidden'),null,{timeout:180000});
async function page(saved){
  const p=await (await b.newContext({serviceWorkers:'block',viewport:{width:390,height:844}})).newPage();
  p.on('pageerror',e=>console.log('  page error:',e.message));
  // the store must never be reached from a check
  await p.route(/script\.google(usercontent)?\.com/,r=>{sent++;r.abort()});
  await p.addInitScript(s=>{window.__joinTest=true;if(s)localStorage.setItem('pec.share',s)},saved?JSON.stringify(saved):'');
  await p.goto(`http://localhost:${srv.address().port}/#debug`);
  await p.waitForFunction(()=>/준비 완료/.test(document.getElementById('st').textContent),null,{timeout:120000});
  await p.evaluate(()=>{document.getElementById('prec').value='fast'});await p.fill('#rec','250');await p.setInputFiles('#file',vid);
  await p.waitForFunction(()=>!document.getElementById('go').disabled,null,{timeout:60000});
  return p;
}
async function check(name,fn,saved){
  const p=await page(saved),miss=[];
  try{await fn(p,miss)}catch(e){miss.push('오류: '+e.message)}
  await p.context().close();
  console.log(`# ${name}: ${miss.length?'틀림: '+miss.join(' / '):'통과'}`);if(miss.length)bad++;
}
await check('처음 분석 → 14세 체크 없이 참여 → 체크하고 참여',async(p,miss)=>{
  await p.click('#go');
  if(!await isOpen(p)){miss.push('선택 화면이 안 떴어요');return}
  const [y,n]=[await p.locator('#joinYes').boundingBox(),await p.locator('#joinNo').boundingBox()];
  if(Math.abs(y.width-n.width)>1||Math.abs(y.height-n.height)>1)miss.push(`두 버튼 크기가 달라요 (${y.width}x${y.height} / ${n.width}x${n.height})`);
  await p.click('#joinYes');
  if(!await isOpen(p))miss.push('14세 체크 없이 참여가 눌렸어요');
  if(!/14세 이상만/.test(await p.textContent('#joinSt')))miss.push('14세 안내가 없어요');
  if(await p.evaluate(()=>document.getElementById('go').disabled))miss.push('14세 체크 없이 분석이 시작됐어요');
  await p.check('#joinAge');await p.click('#joinYes');
  if(await isOpen(p))miss.push('참여 뒤에도 화면이 열려 있어요');
  if(!await started(p))miss.push('참여하고 분석을 눌렀는데 분석이 시작되지 않았어요');
  const s=await share(p);if(!(s?.on&&s?.age&&s?.asked))miss.push('참여 선택이 저장되지 않았어요: '+JSON.stringify(s));
  if(!await p.evaluate(()=>document.getElementById('shareOn').checked&&document.getElementById('age14').checked))miss.push('입력 화면의 참여 체크가 켜지지 않았어요');
  await finished(p);
});
await check('처음 분석 → 참여 없이 분석 → 두 번째 분석은 묻지 않기',async(p,miss)=>{
  await p.click('#go');
  if(!await isOpen(p)){miss.push('선택 화면이 안 떴어요');return}
  await p.click('#joinNo');
  if(await isOpen(p))miss.push('참여 없이 분석 뒤에도 화면이 열려 있어요');
  if(!await started(p))miss.push('참여 없이 분석을 눌렀는데 분석이 시작되지 않았어요');
  const s=await share(p);if(!(s&&!s.on&&s.asked))miss.push('참여 안 함이 저장되지 않았어요: '+JSON.stringify(s));
  if(await p.evaluate(()=>document.getElementById('shareOn').checked))miss.push('입력 화면의 참여 체크가 켜져 있어요');
  await finished(p);
  await p.click('#go');
  if(await isOpen(p))miss.push('두 번째 분석에서 또 물어요');
  if(!await started(p))miss.push('두 번째 분석이 시작되지 않았어요');
  await finished(p);
});
await check('처음 분석 → 고르지 않고 닫기(Esc)',async(p,miss)=>{
  await p.click('#go');
  if(!await isOpen(p)){miss.push('선택 화면이 안 떴어요');return}
  await p.keyboard.press('Escape');await p.waitForTimeout(300);
  if(await isOpen(p))miss.push('Esc로 닫히지 않았어요');
  if(await started(p))miss.push('고르지 않았는데 분석이 시작됐어요');
  if(!/참여할지 고르면/.test(await p.textContent('#st')))miss.push('다시 누르라는 안내가 없어요');
  if((await share(p))?.asked)miss.push('고르지 않았는데 고른 것으로 저장됐어요');
  await p.click('#go');
  if(!await isOpen(p))miss.push('다시 누르면 선택 화면이 다시 떠야 해요');
});
await check('이미 참여를 켜 둔 기기',async(p,miss)=>{
  await p.click('#go');
  if(await isOpen(p))miss.push('이미 참여했는데 또 물어요');
  if(!await started(p))miss.push('분석이 시작되지 않았어요');
  await finished(p);
},{on:true,age:true});
if(sent){bad++;console.log(`# 저장소로 나간 요청이 ${sent}개 있어요 (없어야 해요)`)}
console.log(`\n요약: 4개 중 ${bad}개 실패`);
await b.close();srv.close();fs.rmSync(tmp,{recursive:true,force:true});process.exit(bad?1:0);
