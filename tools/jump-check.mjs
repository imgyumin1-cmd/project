// Checks the 302 cm jump that moves with the scroll (leap.js): that it costs nothing until someone gets
// near it, that every beat stands still with its own words inside the screen, that the tape ends at 302 cm,
// that buttons, arrow keys and "less movement" work, that it rests while it is out of sight, and that a
// device without 3D gets a picture and the same words. The pose engine is a stand-in that finds nobody.
//   node tools/jump-check.mjs             (needs playwright with chromium)
import {createRequire} from 'module';import http from 'http';import fs from 'fs';import path from 'path';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=path.resolve(process.env.SITE||path.join(path.dirname(new URL(import.meta.url).pathname),'..'));
const STUB=`export class PoseLandmarker{static async createFromOptions(){return new PoseLandmarker()}
  detectForVideo(){return {landmarks:[],worldLandmarks:[]}} detect(){return {landmarks:[],worldLandmarks:[]}} async setOptions(){} close(){}}`;
const types={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.json':'application/json','.woff2':'font/woff2','.webp':'image/webp'};
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);
  if(u==='/vision_bundle.mjs'){r.writeHead(200,{'content-type':'text/javascript'});r.end(STUB);return}
  if(u==='/pose.task'){r.writeHead(200,{'content-type':'application/octet-stream'});r.end(Buffer.alloc(64));return}
  const f=path.join(root,u==='/'?'index.html':u);
  fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})}).listen(0);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});let bad=0,cases=0;
const check=(name,miss)=>{cases++;miss=miss.filter(Boolean);if(!miss.length)console.log(`  통과: ${name}`);else{bad++;console.log(`  틀림: ${name}: ${miss.join(' / ')}`)}};
const open=async([width,height],{q='?new',block,still}={})=>{
  const c=await b.newContext({serviceWorkers:'block',viewport:{width,height},reducedMotion:still?'reduce':'no-preference'}),asked=[];if(block)await c.route(block,r=>r.abort());
  const p=await c.newPage();p.on('pageerror',e=>{bad++;console.log('  페이지 오류:',e.message)});p.on('request',r=>asked.push(new URL(r.url()).pathname));
  await p.goto(`http://localhost:${srv.address().port}/${q}#debug`);await p.waitForFunction(()=>/준비 완료/.test(document.getElementById('st').textContent),null,{timeout:60000});
  await p.evaluate(()=>{document.documentElement.style.scrollBehavior='auto';return document.fonts.ready});p.asked=asked;return p};
const has3d=p=>p.asked.some(u=>/leap\.js|athlete\.js|jump302\.js|jump302\.webp/.test(u));
const start=async p=>{await p.evaluate(()=>document.getElementById('jump').scrollIntoView());await p.waitForFunction('window.__jump',null,{timeout:30000});await p.evaluate(()=>document.fonts.ready)};
const go=async(p,x)=>{await p.evaluate(q=>{const s=document.getElementById('jump'),r=s.getBoundingClientRect(),h=s.querySelector('.jump-st').clientHeight;scrollTo(0,scrollY+r.top+q*(r.height-h))},x)};
const at=p=>p.evaluate(()=>window.__jump.at());
// there, and standing still: the same place in two pictures running
const settle=(p,x)=>p.waitForFunction(q=>{const a=window.__jump.at().p,same=a===window.__last;window.__last=a;return same&&Math.abs(a-q)<.002},x,{timeout:15000,polling:120}).then(()=>1,()=>0);
const BEATS=[.235,.375,.505,.635,.765,.94],WORD=['앉고','밀고','당기고','접고','뻗으면','302'];

async function gate(){                       // as long as the new parts are not switched on for everyone
  const p=await open([390,664],{q:''});if(await p.evaluate(()=>document.documentElement.classList.contains('new')||!document.querySelector('.nw'))){await p.context().close();return}
  await p.evaluate(()=>scrollTo(0,document.body.scrollHeight));await p.waitForTimeout(400);await p.click('#menuBtn');
  const seen=await p.evaluate(()=>[...document.querySelectorAll('.nw')].filter(e=>e.getClientRects().length).length);
  check('주소에 ?new가 없으면 새 화면이 전혀 안 보여요',[seen&&`${seen}개가 보여요`,has3d(p)&&'새 파일을 내려받았어요']);
  await p.context().close();
}
async function picture(p,name,word,W,H){      // is there really an athlete, a mat and a tape on the picture? counted by colour
  const c=await p.evaluate(async src=>{const m=new Image();m.src=src;await m.decode();const k=document.createElement('canvas');k.width=m.width;k.height=m.height;const g=k.getContext('2d');g.drawImage(m,0,0);const d=g.getImageData(0,0,m.width,m.height).data;let blue=0,lime=0,chalk=0;
    for(let j=0;j<d.length;j+=4){const [r,g,b]=[d[j],d[j+1],d[j+2]];if(b>150&&r<80)blue++;else if(g>200&&r>160&&b<110)lime++;else if(r>220&&g>220&&b>220)chalk++}return {blue,lime,chalk}},'data:image/png;base64,'+(await p.screenshot({clip:{x:0,y:70,width:W,height:H-70},style:'.jump-w,.jump-f,.jump-n{visibility:hidden!important}.jump-w *,.jump-f *{visibility:hidden!important}'})).toString('base64'));
  const px=W*(H-70)/1e5;check(`${name} 「${word}」 그림`,[c.blue<300*px&&'매트가 안 그려졌어요',c.chalk<120*px&&'선수가 안 그려졌어요',c.lime<8*px&&'신발과 줄자가 안 그려졌어요']);
}
async function beats([W,H]){
  const p=await open([W,H]),name=`${W}×${H}`;await p.waitForTimeout(500);
  const early=has3d(p),lead=await p.isVisible('.lead a[href="#jump"]');await start(p);
  check(`${name} 첫 화면은 그대로 가벼워요`,[early&&'아직 안 내려왔는데 3D 파일을 받았어요',!lead&&'첫 화면에 바로 가는 링크가 없어요']);
  let t0=-1,cm0=-1;
  for(let i=0;i<6;i++){
    await go(p,BEATS[i]);const ok=await settle(p,BEATS[i]);await p.waitForTimeout(260);
    const r=await p.evaluate(()=>{const s=document.getElementById('jump'),R=e=>{const q=e.getBoundingClientRect();return {l:q.left,r:q.right,t:q.top,b:q.bottom}},on=[...s.querySelectorAll('.jump-c li')].filter(e=>getComputedStyle(e).opacity>.9),cta=s.querySelector('#jumpUp');
      const word=[...s.querySelectorAll('.jump-w b')].filter(e=>getComputedStyle(e).visibility==='visible').map(e=>e.textContent),n=s.querySelector('.jump-n'),row=s.querySelector('.jump-b');
      return {...window.__jump.at(),n:on.length,cap:on[0]&&R(on[0]),text:on[0]?.innerText||'',word,cm:getComputedStyle(n).visibility==='visible'?parseInt(n.textContent):0,num:R(n),row:row.getClientRects().length?R(row):null,cur:s.querySelector('[aria-current]')?.textContent,cta:getComputedStyle(cta).visibility==='visible'?R(cta):null,over:document.documentElement.scrollWidth-document.documentElement.clientWidth}});
    const out=q=>q&&(q.l<0||q.r>W+.5||q.t<70||q.b>H+.5),hit=(a,c)=>a&&c&&a.l<c.r-1&&c.l<a.r-1&&a.t<c.b-1&&c.t<a.b-1;
    check(`${name} 「${WORD[i]}」`,[!ok&&'화면을 멈춰도 동작이 따라오지 않아요',r.beat!==i&&`다른 단계예요 (${r.beat})`,r.n!==1&&`설명이 ${r.n}개 보여요`,out(r.cap)&&'설명이 화면 밖으로 나가요',hit(r.cap,r.row)&&'설명이 단계 줄과 겹쳐요',r.cm&&hit(r.cap,r.num)&&'설명이 거리 숫자와 겹쳐요',
      !(r.word.length===1&&r.word[0]===WORD[i])&&`큰 글자가 「${r.word}」예요`,r.row&&r.cur!==WORD[i]&&'단계 줄의 표시가 달라요',r.t<=t0&&'동작이 거꾸로 가요',r.cm<cm0&&'거리가 줄어들어요',i<2&&r.cm&&'아직 바닥에 있는데 거리가 나와요',
      i===5&&(r.cm!==302||out(r.num)||!r.cta||out(r.cta))&&`마지막에 302cm와 버튼이 안 보여요 (${r.cm})`,r.over>0&&`화면이 옆으로 ${r.over}px 넘쳐요`]);
    t0=r.t;cm0=r.cm;
    if(i===2||i===5)await picture(p,name,WORD[i],W,H);
  }
  if(W>=390){                                 // buttons, keys, and rest while out of sight
    if(await p.isVisible('.jump-b')){await p.click('.jump-b button:nth-child(4)');const ok=await settle(p,BEATS[3]);check(`${name} 단계 줄 누르기`,[!ok&&'「접고」로 안 가요'])}
    await p.focus('#jump canvas');await p.keyboard.press('ArrowLeft');await p.waitForTimeout(200);const turn=(await at(p)).turn;await p.keyboard.press('ArrowRight');await p.waitForTimeout(200);
    check(`${name} 화살표 키로 돌리기`,[!(Math.abs(turn)>.1)&&'안 돌아가요',Math.abs((await at(p)).turn)>.05&&'제자리로 안 돌아와요']);
    await p.evaluate(()=>scrollTo(0,0));await p.waitForTimeout(500);const f=()=>p.evaluate(()=>window.__jump.info.render.frame),f0=await f();await p.waitForTimeout(1600);check(`${name} 안 보일 때는 쉬어요`,[(await f())!==f0&&'화면 밖인데 계속 그려요',(await p.evaluate(()=>document.querySelector('#jump canvas').width))>1&&'화면 밖인데 그림 메모리를 붙들고 있어요']);
    // the button at the end: the same as the one in the menu bar
    await go(p,.94);await settle(p,.94);await p.waitForTimeout(200);await picture(p,name+' 다시 왔을 때','302',W,H);const [ch]=await Promise.all([p.waitForEvent('filechooser',{timeout:8000}).catch(()=>null),p.click('#jumpUp')]);check(`${name} 끝 버튼`,[!ch&&'영상 고르기가 안 열려요']);
  }
  await p.context().close();
}
async function still([W,H]){
  const p=await open([W,H],{still:true});await start(p);const seen=new Set();
  for(const x of [.05,.18,.25,.3,.36,.42,.5,.56,.63,.7,.78,.9,.99]){await go(p,x);await p.waitForTimeout(120);seen.add((await at(p)).p.toFixed(3))}
  check('「동작 줄이기」를 켠 기기',[[...seen].some(x=>![0,...BEATS].some(y=>Math.abs(y-x)<.002))&&`여섯 자세 사이에서 움직여요 (${[...seen]})`,seen.size<6&&`자세가 ${seen.size}개뿐이에요`]);
  await p.context().close();
}
async function plain([W,H]){
  const p=await open([W,H],{block:'**/leap.js*'});await p.evaluate(()=>document.getElementById('jump').scrollIntoView());const on=await p.waitForSelector('#jump.still img',{timeout:15000}).then(()=>1,()=>0);
  await p.waitForFunction(()=>document.querySelector('#jump img')?.naturalWidth>0,null,{timeout:10000}).catch(()=>{});await p.evaluate(()=>document.getElementById('jump').scrollIntoView());
  const r=await p.evaluate(()=>{const s=document.getElementById('jump'),i=s.querySelector('img');return {img:i&&[i.naturalWidth,i.naturalHeight,i.width/i.height],alt:!!i?.alt,li:[...s.querySelectorAll('.jump-c li')].filter(e=>e.getClientRects().length&&getComputedStyle(e).opacity==='1').length,h:s.querySelector('h2').getBoundingClientRect().top,over:document.documentElement.scrollWidth-document.documentElement.clientWidth,cta:s.querySelector('#jumpUp').getClientRects().length}});
  check(`3D가 안 되는 기기 (${W}px)`,[!on&&'그림으로 안 바뀌어요',!(r.img&&r.img[0]===1500&&Math.abs(r.img[2]-r.img[0]/r.img[1])<.02)&&'그림이 없거나 찌그러졌어요',!r.alt&&'그림 설명이 없어요',r.li!==6&&`설명이 ${r.li}개예요`,r.h<70&&'제목이 메뉴 막대에 가려요',!r.cta&&'버튼이 없어요',r.over>0&&`화면이 옆으로 ${r.over}px 넘쳐요`]);
  await p.context().close();
}
await Promise.all([gate().then(()=>beats([390,664])),beats([1280,800]).then(()=>plain([390,664])),beats([320,500]).then(()=>still([390,664])).then(()=>beats([844,340])).then(()=>plain([1280,800]))]);
await b.close();srv.close();console.log(`\n요약: ${cases}개 중 ${bad}개 실패`);process.exit(bad?1:0);
