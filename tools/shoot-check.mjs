// Checks the filming guide: that nobody can miss it (on a phone it stands above the upload box, with the
// length of the clip on the first screen; on a computer beside the upload box), that it tells the way of
// the chosen event only, that it makes room on a phone once a video is on show, and that the same pictures
// open from the menu, from a result in which the coach could not see something, and where an analysis failed.
// The pose engine is a stand-in that finds nobody.
//   node tools/shoot-check.mjs            (needs ffmpeg and playwright with chromium)
import {createRequire} from 'module';import http from 'http';import fs from 'fs';import path from 'path';import os from 'os';import {execFileSync} from 'child_process';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=path.resolve(process.env.SITE||path.join(path.dirname(new URL(import.meta.url).pathname),'..'));
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'shootcheck-')),blank=d=>{const f=path.join(tmp,`blank${d}.mp4`);execFileSync('ffmpeg',['-loglevel','error','-y','-f','lavfi','-i',`color=c=gray:s=640x360:r=30:d=${d}`,'-preset','ultrafast','-g','5','-pix_fmt','yuv420p',f]);return f};
const CLIP=blank(2),LONG=blank(41);
const STUB=`export class PoseLandmarker{static async createFromOptions(){return new PoseLandmarker()}
  detectForVideo(){return {landmarks:[],worldLandmarks:[]}} detect(){return {landmarks:[],worldLandmarks:[]}} async setOptions(){} close(){}}`;
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);
  if(u==='/vision_bundle.mjs'){r.writeHead(200,{'content-type':'text/javascript'});r.end(STUB);return}
  if(u==='/pose.task'){r.writeHead(200,{'content-type':'application/octet-stream'});r.end(Buffer.alloc(64));return}
  const f=path.join(root,u==='/'?'index.html':u);
  fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':{'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.json':'application/json','.css':'text/css','.woff2':'font/woff2'}[path.extname(f)]||'application/octet-stream'});r.end(d)})}).listen(0);
const b=await chromium.launch();let bad=0,cases=0;
const check=(name,miss)=>{cases++;miss=miss.filter(Boolean);if(!miss.length)console.log(`  통과: ${name}`);else{bad++;console.log(`  틀림: ${name}: ${miss.join(' / ')}`)}};
const open=async(width,height)=>{const p=await (await b.newContext({serviceWorkers:'block',viewport:{width,height}})).newPage();p.on('pageerror',e=>{bad++;console.log('  페이지 오류:',e.message)});
  await p.goto(`http://localhost:${srv.address().port}/#debug`);
  await p.waitForFunction(()=>/준비 완료/.test(document.getElementById('st').textContent),null,{timeout:60000});await p.evaluate(()=>document.fonts.ready);return p};
const load=async(p,f)=>{await p.fill('#rec','250');await p.selectOption('#sex','남');await p.fill('#ht','172');await p.setInputFiles('#file',f);await p.waitForFunction(()=>!document.getElementById('go').disabled,null,{timeout:60000})};
const shown=(p,s)=>p.locator(s).isVisible();
// what the words of one event may and may not say, in the card and in the dialog alike
const WORDS={lj:[/제자리멀리뛰기, 이렇게 찍어요/,/착지/,/던지|던진|공을/],mb:[/메디신볼 던지기, 이렇게 찍어요/,/공을 든 손끝/,/착지|뛰기/]};
const words=(ev,t)=>[!WORDS[ev][0].test(t)&&'제목이 달라요',!WORDS[ev][1].test(t)&&'그 종목 설명이 없어요',WORDS[ev][2].test(t)&&'다른 종목 설명이 섞였어요',...['4~5m','아무도 없게','5~10초','2초 뒤까지','슬로모션'].map(w=>!t.includes(w)&&`「${w}」가 없어요`)];
async function screens([W,H]){
  const p=await open(W,H),phone=W<=1120;
  for(const ev of ['lj','mb']){
    await p.click(`#evs button[data-ev="${ev}"]`);
    const r=await p.evaluate(()=>{const $=s=>document.querySelector(s),R=e=>{const q=e.getBoundingClientRect();return {l:q.left,r:q.right,t:q.top+scrollY,b:q.bottom+scrollY,w:q.width,h:q.height}},c=$('#shoot');
      const vis=e=>e.getClientRects().length>0,pics=[...c.querySelectorAll('svg')].filter(vis);
      return {card:R(c),evs:R($('#evs')),up:R($('.stc')),text:c.innerText.replace(/\s+/g,' '),over:document.documentElement.scrollWidth-document.documentElement.clientWidth,len:R($('.sgl b')),
        parts:[...c.querySelectorAll('h2,b,p')].filter(vis).map(e=>({...R(e),cut:e.scrollWidth-e.clientWidth,n:e.innerText.slice(0,12)})),pics:pics.map(e=>({...R(e),drawn:!!$(e.querySelector('use').getAttribute('href'))}))}});
    check(`${W}×${H} ${ev}`,[...words(ev,r.text),r.over>0&&`화면이 옆으로 ${r.over}px 넘쳐요`,
      r.pics.length!==3&&`그림이 ${r.pics.length}개예요`,r.pics.some(q=>!q.drawn||q.w<90)&&'그림이 안 그려졌거나 너무 작아요',
      ...r.parts.map(q=>(q.l<r.card.l||q.r>r.card.r+.5||q.b>r.card.b+.5||q.cut>1)&&`「${q.n}」이 칸 밖으로 나가요`),
      phone&&!(r.evs.b<=r.card.t&&r.card.b<=r.up.t)&&'종목 → 촬영 방법 → 올리기 순서가 아니에요',
      !phone&&!(r.card.r<=r.up.l&&r.card.t<H*.5)&&'컴퓨터에서는 올리기 상자 옆에 있어야 해요',
      (W===390||W>=1280)&&r.len.b>H&&`「5~10초」가 첫 화면에 안 보여요 (${Math.round(r.len.b)} > ${H})`]);
  }
  await p.context().close();
}
async function dialog(W,H){
  const p=await open(W,H),st=()=>p.evaluate(()=>{const d=document.getElementById('howDlg'),r=d.getBoundingClientRect();return {open:d.open,l:r.left,r:r.right,t:r.top,b:r.bottom,text:d.innerText.replace(/\s+/g,' '),over:d.scrollWidth-d.clientWidth,ids:[...document.querySelectorAll('[id]')].map(e=>e.id).filter((x,i,a)=>a.indexOf(x)!==i)}});
  for(const [ev,how] of [['mb','닫기'],['lj','Escape'],['mb','바깥']]){
    await p.click(`#evs button[data-ev="${ev}"]`);await p.click('#menuBtn');await p.click('#menu [data-how]');const r=await st(),menu=await shown(p,'#menu');
    if(how==='닫기')await p.click('#howClose');else if(how==='Escape')await p.keyboard.press('Escape');else await p.mouse.click(3,3);
    check(`메뉴 → 촬영 방법 (${W}px, ${ev}, ${how})`,[!r.open&&'창이 안 열려요',...words(ev,r.text),(r.l<0||r.r>W||r.t<0||r.b>H)&&'창이 화면 밖으로 나가요',r.over>0&&'창 안이 옆으로 넘쳐요',r.ids.length&&`같은 id가 두 번 있어요: ${r.ids}`,menu&&'메뉴가 안 닫혔어요',(await st()).open&&'창이 안 닫혀요']);
  }
  await p.context().close();
}
async function video(W,H){
  const p=await open(W,H),phone=W<=1120;await load(p,CLIP);
  check(`영상을 올린 뒤 (${W}px)`,[(await shown(p,'#shoot'))===phone&&(phone?'영상이 나오면 카드가 비켜야 해요':'컴퓨터에서는 계속 보여야 해요'),(await shown(p,'#stHow'))&&'아무 문제가 없는데 링크가 보여요']);
  await p.click('#go');await p.waitForTimeout(300);if(await shown(p,'#joinNo'))await p.click('#joinNo');
  await p.waitForFunction(()=>document.getElementById('player').classList.contains('pick'),null,{timeout:60000});
  const near=await shown(p,'#tapH [data-how]'),under=await shown(p,'#stHow');await p.click('#tapH [data-how]');const up=await shown(p,'#howDlg');await p.click('#howClose');
  check(`분석이 안 됐을 때 (${W}px)`,[!near&&'영상 위 안내에 링크가 없어요',!under&&'이유 아래에 링크가 없어요',!up&&'링크를 눌러도 창이 안 열려요']);
  // the same file once more: trimmed in the gallery, it often keeps its name and place
  await p.setInputFiles('#file',CLIP);const again=await p.waitForFunction(()=>/영상 2/.test(document.getElementById('st').textContent),null,{timeout:10000}).then(()=>1,()=>0);
  check(`같은 이름의 영상을 다시 고르면 (${W}px)`,[!again&&'아무 반응이 없어요',(await shown(p,'#stHow'))&&'앞 분석의 링크가 남아 있어요']);
  await p.setInputFiles('#file',LONG);await p.waitForFunction(()=>/40초보다 길어요/.test(document.getElementById('st').textContent),null,{timeout:20000});
  check(`40초보다 긴 영상 (${W}px)`,[!(await shown(p,'#stHow'))&&'길이를 알려 주는 링크가 없어요']);
  // a result: the link stands where the coach says what could not be seen, and only there
  const res=await p.evaluate(async()=>{const R=await (await fetch('/tests/fixtures/lj_302cm_side_recheck.json')).json(),J=x=>typeof x==='string'?JSON.parse(x):x,FR=J(R.fr),vis=id=>document.getElementById(id).getClientRects().length>0;
    const mk=f=>({t:f[0],p:f[1]&&Array.from({length:33},(_,i)=>({x:f[1][3*i],y:f[1][3*i+1],z:0,visibility:f[1][3*i+2]})),w:f[2]&&Array.from({length:33},(_,i)=>({x:f[2][4*i],y:f[2][4*i+1],z:f[2][4*i+2],visibility:f[2][4*i+3]}))});
    const out=[];for(const F of [FR,FR.filter(f=>f[0]<4.8)]){await window.__inject(F.map(mk),'lj',30);out.push([document.getElementById('stepN').textContent,vis('stepHow'),vis('shoot')])}return out}).catch(e=>e.message);
  check(`결과 화면 (${W}px)`,Array.isArray(res)?[res[0][0]&&`다 보이는 점프인데: ${res[0][0]}`,res[0][1]&&'다 보였는데 링크가 있어요',!res[1][0]&&'착지가 잘린 영상인데 말이 없어요',!res[1][1]&&'못 본 것이 있는데 링크가 없어요',res[1][2]&&'결과 화면에 촬영 카드가 남아 있어요']:[res]);
  await p.click('#newBtn2');check(`새로 만들기 (${W}px)`,[!(await shown(p,'#shoot'))&&'카드가 다시 안 나와요']);
  await p.context().close();
}
const S=[[320,568],[390,664],[820,1180],[1160,800],[1280,900],[1440,900]];
await Promise.all([(async()=>{for(const s of S)await screens(s)})(),(async()=>{await dialog(320,568);await dialog(390,664);await dialog(1280,800)})(),video(390,664).then(()=>video(1280,900))]);
await b.close();srv.close();fs.rmSync(tmp,{recursive:true,force:true});
console.log(`\n요약: ${cases}개 중 ${bad}개 실패`);process.exit(bad?1:0);
