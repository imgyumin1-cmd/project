// Checks the "분석 개선에 참여할까요?" screen, the one place where visitors choose to send anything:
// before the first analysis both answers start it, joining needs the 14+ box, which is in view next to the
// buttons on the smallest phone, the answer is remembered,
// closing the screen starts nothing, a visitor who already joined is not asked again, a visitor who said
// no is asked again only after 7 days (and an old no without a date waits 7 days from now), a visitor who
// joined under older terms is told of the change and asked again when they end (movement only: from
// 2027-01-19; without the analyses that gave no result: from 2027-01-25),
// 「바꾸기」 changes the answer, and 「고친 내용 보내기」 asks first and sends nothing when the answer is no.
// Nothing is sent.
//   node tools/join-check.mjs            (needs ffmpeg and playwright with chromium)
import {createRequire} from 'module';import http from 'http';import fs from 'fs';import path from 'path';import os from 'os';import {execFileSync} from 'child_process';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const types={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm','.mp4':'video/mp4'};
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'joincheck-')),vid=path.join(tmp,'blank.mp4');
execFileSync('ffmpeg',['-loglevel','error','-y','-f','lavfi','-i','color=c=gray:s=640x360:r=30:d=0.7','-pix_fmt','yuv420p',vid]);
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);const f=path.join(root,u==='/'?'index.html':u);
  fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})}).listen(0);
const b=await chromium.launch();let bad=0,sent=0,cases=0;const DAY=864e5;
const isOpen=p=>p.evaluate(()=>document.getElementById('joinDlg').open);
const share=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('pec.share')||'null'));
const started=(p,ms=30000)=>p.waitForFunction(()=>document.getElementById('go').disabled||!document.getElementById('load').classList.contains('hidden'),null,{timeout:ms}).then(()=>true,()=>false);
const finished=p=>p.waitForFunction(()=>!document.getElementById('go').disabled&&document.getElementById('load').classList.contains('hidden'),null,{timeout:180000});
async function page(saved,now){
  const p=await (await b.newContext({serviceWorkers:'block',viewport:{width:390,height:844}})).newPage();
  if(now)await p.clock.setFixedTime(now);
  p.on('pageerror',e=>console.log('  page error:',e.message));
  // the store must never be reached from a check
  await p.route(/script\.google(usercontent)?\.com/,r=>{sent++;r.abort()});
  await p.addInitScript(s=>{window.__joinTest=true;if(s)localStorage.setItem('pec.share',s)},saved?JSON.stringify(saved):'');
  await p.goto(`http://localhost:${srv.address().port}/?prec=fast#debug`);
  await p.waitForFunction(()=>/준비 완료/.test(document.getElementById('st').textContent),null,{timeout:120000});
  await p.fill('#rec','250');await p.selectOption('#sex','남');await p.fill('#ht','172');await p.setInputFiles('#file',vid);
  await p.waitForFunction(()=>!document.getElementById('go').disabled,null,{timeout:60000});
  return p;
}
const list=[],check=(...a)=>list.push(a);
async function one([name,fn,saved,now]){
  cases++;const p=await page(saved,now),miss=[];
  try{await fn(p,miss)}catch(e){miss.push('오류: '+e.message)}
  await p.context().close();
  if(miss.length)bad++;return `# ${name}: ${miss.length?'틀림: '+miss.join(' / '):'통과'}`;
}
check('처음 분석 → 14세 체크 없이 참여 → 체크하고 참여',async(p,miss)=>{
  await p.click('#go');
  if(!await isOpen(p)){miss.push('선택 화면이 안 떴어요');return}
  // on a small phone (address bar showing) the box and both buttons are in view without scrolling: until
  // 2026-12-26 the box was below the fold, so joining took a search and declining one tap
  for(const [w,h] of [[390,664],[360,560]]){
    await p.setViewportSize({width:w,height:h});
    const hid=await p.evaluate(()=>['joinAge','joinYes','joinNo','joinYesN'].filter(id=>{const e=document.getElementById(id),r=e.getBoundingClientRect(),x=document.elementFromPoint(r.left+r.width/2,r.top+Math.min(8,r.height/2));return !(x&&(x===e||e.contains(x)||x.contains(e)))}));
    if(hid.length)miss.push(`작은 폰(${w}x${h})에서 안 보이는 것: ${hid.join(', ')}`);
  }
  await p.setViewportSize({width:390,height:844});
  const [y,n]=[await p.locator('#joinYes').boundingBox(),await p.locator('#joinNo').boundingBox()];
  if(Math.abs(y.width-n.width)>1||Math.abs(y.height-n.height)>1)miss.push(`두 버튼 크기가 달라요 (${y.width}x${y.height} / ${n.width}x${n.height})`);
  await p.click('#joinYes');
  if(!await isOpen(p))miss.push('14세 체크 없이 참여가 눌렸어요');
  if(!/14세 이상만/.test(await p.textContent('#joinSt')))miss.push('14세 안내가 없어요');
  if(await p.evaluate(()=>document.getElementById('go').disabled))miss.push('14세 체크 없이 분석이 시작됐어요');
  await p.check('#joinAge');await p.click('#joinYes');
  if(await isOpen(p))miss.push('참여 뒤에도 화면이 열려 있어요');
  if(!await started(p))miss.push('참여하고 분석을 눌렀는데 분석이 시작되지 않았어요');
  const s=await share(p);if(!(s?.on&&s?.age&&s?.asked&&s?.v===3))miss.push('참여 선택이 저장되지 않았어요: '+JSON.stringify(s));
  if(!/참여 중/.test(await p.textContent('#joinS')))miss.push('입력 화면에 참여 중이라고 나오지 않아요');
  if(/1월/.test(await p.textContent('#joinS')))miss.push('새로 참여했는데 바뀐다는 안내가 나와요');
  if(!/2027년 1월 3일부터는 결과를 못 낸 분석도/.test(await p.textContent('#joinDlg')))miss.push('결과를 못 낸 분석도 보낸다는 말이 없어요');
  await finished(p);
});
check('처음 분석 → 참여 없이 분석 → 두 번째 분석은 묻지 않기',async(p,miss)=>{
  await p.click('#go');
  if(!await isOpen(p)){miss.push('선택 화면이 안 떴어요');return}
  await p.click('#joinNo');
  if(await isOpen(p))miss.push('참여 없이 분석 뒤에도 화면이 열려 있어요');
  if(!await started(p))miss.push('참여 없이 분석을 눌렀는데 분석이 시작되지 않았어요');
  const s=await share(p);if(!(s&&!s.on&&s.asked))miss.push('참여 안 함이 저장되지 않았어요: '+JSON.stringify(s));
  if(!/참여 안 함/.test(await p.textContent('#joinS')))miss.push('입력 화면에 참여 안 함이라고 나오지 않아요');
  await finished(p);
  await p.click('#go');
  if(await isOpen(p))miss.push('두 번째 분석에서 또 물어요');
  if(!await started(p))miss.push('두 번째 분석이 시작되지 않았어요');
  await finished(p);
});
check('처음 분석 → 고르지 않고 닫기(Esc)',async(p,miss)=>{
  await p.click('#go');
  if(!await isOpen(p)){miss.push('선택 화면이 안 떴어요');return}
  await p.keyboard.press('Escape');await p.waitForTimeout(300);
  if(await isOpen(p))miss.push('Esc로 닫히지 않았어요');
  if(await started(p,5000))miss.push('고르지 않았는데 분석이 시작됐어요');
  if(!/참여할지 고르면/.test(await p.textContent('#st')))miss.push('다시 누르라는 안내가 없어요');
  if((await share(p))?.asked)miss.push('고르지 않았는데 고른 것으로 저장됐어요');
  await p.click('#go');
  if(!await isOpen(p))miss.push('다시 누르면 선택 화면이 다시 떠야 해요');
});
check('이미 참여를 켜 둔 기기',async(p,miss)=>{
  await p.click('#go');
  if(await isOpen(p))miss.push('이미 참여했는데 또 물어요');
  if(!await started(p))miss.push('분석이 시작되지 않았어요');
  await finished(p);
},{on:true,age:true,asked:true,at:Date.now()-DAY,v:3});
check('12월 26일 전 조건으로 참여 중, 1월 25일 전 → 묻지 않고 바뀐다고 알리기',async(p,miss)=>{
  if(!/참여 중.*2027년 1월 25일부터/.test(await p.textContent('#joinS')))miss.push('바뀐다는 안내가 없어요: '+await p.textContent('#joinS'));
  await p.click('#go');
  if(await isOpen(p))miss.push('1월 25일 전인데 다시 물어요');
  if(!await started(p))miss.push('분석이 시작되지 않았어요');
  await finished(p);
},{on:true,age:true,asked:true,at:Date.parse('2026-12-22T09:00:00+09:00'),v:2},new Date('2027-01-24T09:00:00+09:00'));
check('12월 26일 전 조건으로 참여 중, 1월 25일 뒤 → 다시 묻고, 참여하면 새 조건으로',async(p,miss)=>{
  if(!/다시 물어봐요/.test(await p.textContent('#joinS')))miss.push('다시 묻는다는 안내가 없어요: '+await p.textContent('#joinS'));
  await p.click('#go');
  if(!await isOpen(p)){miss.push('1월 25일이 지났는데 다시 묻지 않아요');return}
  if(!/이제는 결과를 못 낸 분석도 똑같이 보내요/.test(await p.textContent('#joinD')))miss.push('바뀐 내용 안내가 없어요: '+await p.textContent('#joinD'));
  await p.check('#joinAge');await p.click('#joinYes');
  if(!await started(p))miss.push('참여하고 분석을 눌렀는데 분석이 시작되지 않았어요');
  const s=await share(p);if(!(s?.on&&s.age&&s.v===3))miss.push('새 조건 참여가 저장되지 않았어요: '+JSON.stringify(s));
  await finished(p);
},{on:true,age:true,asked:true,at:Date.parse('2026-12-22T09:00:00+09:00'),v:2},new Date('2027-01-25T09:00:00+09:00'));
check('예전 조건(동작 구간만)으로 참여 중, 1월 19일 전 → 묻지 않고 바뀐다고 알리기',async(p,miss)=>{
  if(!/참여 중.*2027년 1월 19일부터/.test(await p.textContent('#joinS')))miss.push('바뀐다는 안내가 없어요: '+await p.textContent('#joinS'));
  await p.click('#go');
  if(await isOpen(p))miss.push('1월 19일 전인데 다시 물어요');
  if(!await started(p))miss.push('분석이 시작되지 않았어요');
  await finished(p);
},{on:true,age:true});
check('예전 조건으로 참여 중, 1월 19일 뒤 → 다시 묻고, 거절하면 그만두고 7일 쉬기',async(p,miss)=>{
  if(!/다시 물어봐요/.test(await p.textContent('#joinS')))miss.push('다시 묻는다는 안내가 없어요: '+await p.textContent('#joinS'));
  await p.click('#go');
  if(!await isOpen(p)){miss.push('1월 19일이 지났는데 다시 묻지 않아요');return}
  if(!/보내는 영상이 바뀌었어요.*분석한 구간 전체.*결과를 못 낸 분석도/.test(await p.textContent('#joinD')))miss.push('바뀐 내용 안내가 없어요');
  if(!/분석한 구간의 영상\(최대 1분/.test(await p.textContent('#joinDlg')))miss.push('보내는 것에 바뀐 영상이 적혀 있지 않아요');
  const [y,n]=[await p.locator('#joinYes').boundingBox(),await p.locator('#joinNo').boundingBox()];
  if(Math.abs(y.width-n.width)>1||Math.abs(y.height-n.height)>1)miss.push(`두 버튼 크기가 달라요 (${y.width}x${y.height} / ${n.width}x${n.height})`);
  await p.click('#joinNo');
  if(!await started(p))miss.push('참여 없이 분석을 눌렀는데 분석이 시작되지 않았어요');
  const s=await share(p);if(!(s&&!s.on&&s.asked&&s.v===3))miss.push('참여 안 함이 저장되지 않았어요: '+JSON.stringify(s));
  await finished(p);
  await p.click('#go');
  if(await isOpen(p))miss.push('방금 거절했는데 또 물어요');
  await finished(p);
},{on:true,age:true,asked:true,at:Date.parse('2026-12-01T09:00:00+09:00')},new Date('2027-01-20T09:00:00+09:00'));
check('예전 조건으로 참여 중, 1월 19일 뒤 → 다시 참여하면 새 조건으로',async(p,miss)=>{
  await p.click('#go');
  if(!await isOpen(p)){miss.push('1월 19일이 지났는데 다시 묻지 않아요');return}
  await p.check('#joinAge');await p.click('#joinYes');
  if(!await started(p))miss.push('참여하고 분석을 눌렀는데 분석이 시작되지 않았어요');
  const s=await share(p);if(!(s?.on&&s.age&&s.v===3))miss.push('새 조건 참여가 저장되지 않았어요: '+JSON.stringify(s));
  if(!/참여 중/.test(await p.textContent('#joinS'))||/1월 19일/.test(await p.textContent('#joinS')))miss.push('입력 화면 안내가 이상해요: '+await p.textContent('#joinS'));
  await finished(p);
},{on:true,age:true,asked:true,at:Date.parse('2026-12-01T09:00:00+09:00')},new Date('2027-01-20T09:00:00+09:00'));
check('참여 안 함을 고른 지 6일 → 묻지 않고 분석',async(p,miss)=>{
  await p.click('#go');
  if(await isOpen(p))miss.push('7일이 안 됐는데 또 물어요');
  if(!await started(p))miss.push('분석이 시작되지 않았어요');
  await finished(p);
},{on:false,age:true,asked:true,at:Date.now()-6*DAY});
check('참여 안 함을 고른 지 8일 → 다시 묻고, 또 거절하면 7일 쉬기',async(p,miss)=>{
  await p.click('#go');
  if(!await isOpen(p)){miss.push('7일이 지났는데 다시 묻지 않아요');return}
  if(!/지난번에는 참여하지 않았어요/.test(await p.textContent('#joinD')))miss.push('다시 묻는 안내가 없어요');
  if(!/7일 동안 다시 묻지 않아요/.test(await p.textContent('#joinD')))miss.push('7일 동안 묻지 않는다는 안내가 없어요');
  const [y,n]=[await p.locator('#joinYes').boundingBox(),await p.locator('#joinNo').boundingBox()];
  if(Math.abs(y.width-n.width)>1||Math.abs(y.height-n.height)>1)miss.push(`두 버튼 크기가 달라요 (${y.width}x${y.height} / ${n.width}x${n.height})`);
  await p.click('#joinNo');
  if(!await started(p))miss.push('참여 없이 분석을 눌렀는데 분석이 시작되지 않았어요');
  const s=await share(p);if(!(s&&!s.on&&s.asked&&Date.now()-s.at<60000))miss.push('다시 고른 날짜가 저장되지 않았어요: '+JSON.stringify(s));
  await finished(p);
  await p.click('#go');
  if(await isOpen(p))miss.push('방금 거절했는데 또 물어요');
  if(!await started(p))miss.push('두 번째 분석이 시작되지 않았어요');
  await finished(p);
},{on:false,age:true,asked:true,at:Date.now()-8*DAY});
check('예전에 날짜 없이 참여 안 함을 고른 기기 → 지금부터 7일 쉬기',async(p,miss)=>{
  const s=await share(p);if(!(s&&!s.on&&s.asked&&Date.now()-s.at<120000))miss.push('7일을 지금부터 세지 않아요: '+JSON.stringify(s));
  await p.click('#go');
  if(await isOpen(p))miss.push('바로 또 물어요');
  if(!await started(p))miss.push('분석이 시작되지 않았어요');
  await finished(p);
},{on:false,age:false,asked:true});
check('「바꾸기」로 참여 켜고 끄기',async(p,miss)=>{
  await p.click('#joinChg');
  if(!await isOpen(p)){miss.push('바꾸기를 눌러도 화면이 안 떠요');return}
  if(await p.textContent('#joinYes')!=='참여하기')miss.push('버튼 이름이 바꾸기용이 아니에요');
  await p.check('#joinAge');await p.click('#joinYes');
  if(!/참여 중/.test(await p.textContent('#joinS')))miss.push('참여로 바뀌지 않았어요');
  await p.click('#joinChg');await p.click('#joinNo');
  const s=await share(p);if(!(s&&!s.on&&s.asked))miss.push('참여 안 함으로 바뀌지 않았어요: '+JSON.stringify(s));
  if(await p.evaluate(()=>document.getElementById('go').disabled))miss.push('바꾸기만 했는데 분석이 시작됐어요');
},{on:false,age:false,asked:true});
check('참여 안 한 사람이 「고친 내용 보내기」',async(p,miss)=>{
  const P=JSON.parse(fs.readFileSync(path.join(root,'tests/fixtures/lj_302cm_side.json'),'utf8'));
  const FR=typeof P.fr==='string'?JSON.parse(P.fr):P.fr;
  const fr=FR.map(([tt,pp,ww,u])=>({t:tt,...(u?{bad:1}:{}),p:pp?Array.from({length:pp.length/3},(_,i)=>({x:pp[3*i],y:pp[3*i+1],z:0,visibility:pp[3*i+2]})):null,w:ww?Array.from({length:ww.length/4},(_,i)=>({x:ww[4*i],y:ww[4*i+1],z:ww[4*i+2],visibility:ww[4*i+3]})):null}));
  await p.evaluate(([fr,e,f])=>window.__inject(fr,e,f),[fr,P.ev,P.fps]);
  if(!/참여해야/.test(await p.textContent('#fbJoinN')))miss.push('고친 내용 카드에 참여 안내가 없어요');
  await p.click('#fbBox summary');await p.fill('#fbMemo','착지가 늦어요');await p.click('#fbSend');
  if(!await isOpen(p)){miss.push('보내기 전에 참여할지 묻지 않아요');return}
  if(await p.textContent('#joinYes')!=='참여하고 보내기')miss.push('버튼 이름이 보내기용이 아니에요');
  await p.click('#joinNo');await p.waitForFunction(()=>/않았어요/.test(document.getElementById('fbSs').textContent),null,{timeout:6000}).catch(()=>{});
  if(!/보내지 않았어요/.test(await p.textContent('#fbSs')))miss.push('보내지 않았다는 안내가 없어요');
  if(!/참여 안 함/.test(await p.textContent('#joinS')))miss.push('참여 안 함이 기억되지 않았어요');
},{on:false,age:false,asked:true});
// every case has a browser profile of its own: three at a time, printed in order
const only=process.argv[2],todo=list.filter(c=>!only||c[0].includes(only)).map((c,i)=>[c,i]),said=[];
await Promise.all([0,1,2].map(async()=>{while(todo.length){const [c,i]=todo.shift();said[i]=await one(c)}}));
console.log(said.join('\n'));
if(sent){bad++;console.log(`# 저장소로 나간 요청이 ${sent}개 있어요 (없어야 해요)`)}
console.log(`\n요약: ${cases}개 중 ${bad}개 실패`);
await b.close();srv.close();fs.rmSync(tmp,{recursive:true,force:true});process.exit(bad?1:0);
