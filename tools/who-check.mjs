// Does the explanation follow who the athlete is? Record, sex and height are asked for before an analysis,
// the words differ for girls and boys, short and tall, the record is read off the official scoring table
// right, and sex and height never leave the device. And the cards themselves: the buttons to a scene work, the
// centre's picture is there, no broken words.
//   node tools/who-check.mjs            (uses tests/fixtures; needs ffmpeg and playwright with chromium)
// Exit code 1 if something is wrong.
import {createRequire} from 'module';import http from 'http';import fs from 'fs';import path from 'path';import os from 'os';import {execFileSync} from 'child_process';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'who-'));
let bad=0;const tell=(n,miss)=>{if(miss.length)bad++;console.log(`${miss.length?'틀림':'맞음'}  ${n}${miss.length?'\n        '+miss.join('\n        '):''}`)};

// ---- the words and tables themselves, no browser ----
const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),src=html.slice(html.indexOf('const SAY={lj:{'),html.indexOf('const ST_W={'));
const T=new Function(src+';return {SAY,FIT,FITS,PTS,HT_AVG,FRANK,ME_W,htGroup,meFor,points,frank}')();
{ // 한국체육대학교 2027학년도 실기 배점표 (read 2026-12-25): the lowest record for 38, 37, 35, 33 ... 21 points, else 19
  const P=[38,37,35,33,31,29,27,25,23,21,19],L={lj:{남:[284,276,269,261,253,246,238,230,223,215],여:[231,222,212,203,193,184,174,165,155,146]},mb:{남:[12.4,12,11.6,11.2,10.8,10.4,10,9.6,9.2,8.8],여:[10,9.7,9.4,9.1,8.7,8.4,8.1,7.8,7.5,7.1]}},miss=[];
  for(const [ev,q] of Object.entries(L))for(const [sex,t] of Object.entries(q)){const step=ev==='mb'?.1:1,at=v=>T.points({ev,who:{sex},rec:{v}});
    t.forEach((x,i)=>{const a=at(x),b=at(+(x-step).toFixed(1));if(a?.p!==P[i])miss.push(`${ev} ${sex} ${x}: ${a?.p}점 (맞는 값 ${P[i]})`);if(b?.p!==P[i+1])miss.push(`${ev} ${sex} ${x-step}: ${b?.p}점 (맞는 값 ${P[i+1]})`);
      if(Math.abs(b.next.gap-step)>1e-9)miss.push(`${ev} ${sex} ${x-step}: 한 단계 위까지 ${b.next.gap} (맞는 값 ${step})`)});
    if(at(t[0]).next||at(t[0]).short)miss.push(`${ev} ${sex}: 만점인데 모자란다고 해요`)}
  if(T.points({ev:'lj',who:{sex:''},rec:{v:250}})||T.points({ev:'lj',who:{sex:'남'},rec:null}))miss.push('성별이나 기록이 없는데 점수를 매겨요');
  tell('배점표 경계마다 점수와 모자란 거리가 맞아요',miss);
}
{ const miss=[],G=['여','남','작','큰'],real=(ev,k)=>{const [id,w]=k.split('.'),x=T.SAY[ev][id];return x&&(w?Array.isArray(x[w]):Object.keys(x).some(q=>Array.isArray(x[q])))};
  for(const ev of ['lj','mb']){
    for(const [k,f] of Object.entries(T.FIT[ev])){if(!real(ev,k))miss.push(`FIT ${ev} ${k}: 코치가 하지 않는 말이에요`);for(const [g,t] of Object.entries(f))if(!G.includes(g)||typeof t!=='string'||!/[.]$/.test(t))miss.push(`FIT ${ev} ${k} ${g}`)}
    // every finding has something for at least one group, and every group a card of its own
    for(const [id,x] of Object.entries(T.SAY[ev]))for(const w of Object.keys(x))if(Array.isArray(x[w])&&!['slide','down'].includes(w)&&!T.FIT[ev][`${id}.${w}`]&&!T.FIT[ev][id])miss.push(`FIT ${ev} ${id}.${w}: 남녀·키 설명이 없어요`);
    for(const g of G)for(const [b,ids,t,no=[]] of T.FITS[ev][g]||[['없음',[],'']]){if(!b||!t||ids.some(i=>!T.SAY[ev][i]))miss.push(`FITS ${ev} ${g} ${b}`);for(const k of no)if(!real(ev,k)||!T.FIT[ev][k]?.[g])miss.push(`FITS ${ev} ${g} ${b}: ${k} 때 할 말이 없어요`)}}
  for(const [z,x] of Object.entries(T.FRANK))if(x.length!==4||x.some(t=>!t||/합격|불합격/.test(t)))miss.push('FRANK '+z);
  for(const [w,g] of [[{sex:'여',ht:157.3},'작'],[{sex:'여',ht:157.4},'중'],[{sex:'여',ht:165.3},'큰'],[{sex:'남',ht:169},'작'],[{sex:'남',ht:173},'중'],[{sex:'남',ht:177},'큰'],[{sex:'',ht:162},'작'],[{sex:'',ht:168},'중'],[{sex:'',ht:173},'큰'],[{sex:'남',ht:null},'']])if(T.htGroup(w)!==g)miss.push(`키 ${JSON.stringify(w)}: ${T.htGroup(w)} (맞는 값 ${g})`);
  tell('남녀·키 설명이 코치가 하는 말마다 있고, 빈 곳이 없어요',miss);
}

// ---- the page ----
const types={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm','.mp4':'video/mp4'};
const srv=http.createServer((q,r)=>{const f=path.join(root,q.url.split('?')[0]==='/'?'index.html':decodeURIComponent(q.url.split('?')[0]));
  fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})}).listen(0);
const b=await chromium.launch(),J=x=>typeof x==='string'?JSON.parse(x):x;
const load=f=>{const P=J(fs.readFileSync(path.join(root,'tests/fixtures',f),'utf8')),A=J(P.auto),FR=J(P.fr),vid=path.join(tmp,`${P.ev}.mp4`);
  if(!fs.existsSync(vid))execFileSync('ffmpeg',['-loglevel','error','-y','-f','lavfi','-i',`color=c=gray:s=${Math.round(A.vw/2)*2}x${Math.round(A.vh/2)*2}:r=30:d=${Math.ceil(FR.at(-1)[0]+1)}`,'-pix_fmt','yuv420p',vid]);
  const ends=[FR.find(f=>f[1]),FR.findLast(f=>f[1])].map(f=>f[1][3*23]);
  return {ev:P.ev,fps:P.fps,vid,W:A.vw,H:A.vh,dir:Math.sign(ends[1]-ends[0]),fr:FR.map(([t,p,w,u])=>({t,...(u?{bad:1}:{}),p:p&&Array.from({length:33},(_,i)=>({x:p[3*i],y:p[3*i+1],z:0,visibility:p[3*i+2]})),w:w&&Array.from({length:33},(_,i)=>({x:w[4*i],y:w[4*i+1],z:w[4*i+2],visibility:w[4*i+3]}))}))}};
const F={lj:load('lj_302cm_side_recheck.json'),mb:load('mb_side_recheck.json')};
const st=p=>p.textContent('#st'),val=(p,id)=>p.inputValue('#'+id);
async function open(miss,ask){
  const p=await (await b.newContext({serviceWorkers:'block',viewport:{width:390,height:844}})).newPage();
  p.on('pageerror',e=>miss.push('page error: '+e.message));
  await p.route(/script\.google(usercontent)?\.com/,r=>{miss.push('저장소로 무언가를 보냈어요');r.abort()});
  // #debug leaves out the question about taking part, unless a check wants it
  if(ask)await p.addInitScript(()=>{window.__joinTest=true});
  await p.goto(`http://localhost:${srv.address().port}/#debug`);
  await p.waitForFunction(()=>/준비 완료/.test(document.getElementById('st').textContent),null,{timeout:120000});return p}
async function video(p,m){await p.click(`#evs button[data-ev="${m.ev}"]`);await p.setInputFiles('#file',m.vid);await p.waitForFunction(()=>!document.getElementById('go').disabled,null,{timeout:60000})}
const analyse=(p,m)=>p.evaluate(([fr,e,f])=>window.__inject(fr,e,f).then(r=>r.keys),[m.fr,m.ev,m.fps]);
// type as a visitor does: the change counts when the field is left
async function who(p,{sex,ht,rec}){if(rec!=null){await p.fill('#rec',String(rec));await p.dispatchEvent('#rec','change')}if(sex!=null)await p.selectOption('#sex',sex);if(ht!=null){await p.fill('#ht',String(ht));await p.dispatchEvent('#ht','change')}}
const library=async p=>{await p.click('#menuBtn');await p.click('#libBtn');await p.waitForSelector('#libDlg[open]')};
const read=p=>p.evaluate(()=>{const t=id=>document.getElementById(id).innerText.replace(/\s+/g,' ');return {hero:t('mainVal')+' '+t('mainCav'),frank:t('frankB'),fit:t('fit'),top:t('topFix'),ctr:t('ctr'),steps:t('steps'),keys:[...document.querySelectorAll('#keys figcaption span')].map(e=>e.textContent).join(' ')}});
const BROKEN=/.{0,20}(undefined|NaN|null|\$\{).{0,20}/;
const cases={
 '기록, 성별, 키를 다 넣어야 시작해요':async miss=>{
  const p=await open(miss,true);await video(p,F.lj);
  // the other event has another record, but one typed right after choosing the event stays
  const kept=await p.evaluate(async()=>{const r=document.getElementById('rec'),pick=e=>document.querySelector(`#evs button[data-ev="${e}"]`).click(),wait=()=>new Promise(r=>setTimeout(r,60));
    pick('mb');r.value='10';await wait();const a=r.value;pick('lj');const b=r.value;await wait();return [a,b,r.value,r.max].join('/')});
  if(kept!=='10///400')miss.push('종목을 바꿀 때 기록 칸이 이상해요: '+kept);
  const marked=()=>p.evaluate(()=>['rec','sex','ht'].filter(k=>document.getElementById(k).getAttribute('aria-invalid')==='true').join()),asked=()=>p.evaluate(()=>document.getElementById('joinDlg').open);
  await p.click('#go');let s=await st(p);if(!/기록.*성별.*키/.test(s)||await marked()!=='rec,sex,ht'||await asked())miss.push('빈칸인데: '+s+' / '+await marked());
  if(await p.evaluate(()=>document.activeElement.id)!=='rec')miss.push('첫 빈칸으로 안 가요');
  await who(p,{rec:250,sex:'여',ht:300});await p.click('#go');s=await st(p);if(!/^먼저 키/.test(s)||await marked()!=='ht'||await asked())miss.push('키가 300인데: '+s+' / '+await marked());
  await who(p,{ht:158});if(await marked())miss.push('채웠는데 표시가 남아요: '+await marked());
  await p.click('#go');await p.waitForTimeout(300);if(!await asked())miss.push('다 넣었는데 시작하지 않아요: '+await st(p));return p},
 '남녀와 키마다 설명이 달라요':async miss=>{
  const p=await open(miss),seen=new Set();
  for(const m of [F.lj,F.mb]){await video(p,m);await analyse(p,m);let keys=null;
   for(const [sex,ht,h] of [['여',152,'키가 작은 편'],['여',161,'키는 평균'],['여',171,'키가 큰 편'],['남',164,'키가 작은 편'],['남',173,'키는 평균'],['남',186,'키가 큰 편'],['-',150,'키가 작은 편']]){
    await who(p,{sex,ht,rec:m.ev==='lj'?205:9});const r=await read(p),n=`${m.ev} ${sex} ${ht}`,all=Object.values(r).join(' ');
    if(!r.fit.includes(h))miss.push(`${n}: "${h}" 설명이 없어요`);
    if(BROKEN.test(all))miss.push(`${n}: 깨진 글자 ${all.match(BROKEN)[0]}`);
    if(sex==='-'?/학생은 이게 달라요/.test(r.fit)||!/남자 \d+점, 여자 \d+점/.test(r.frank):!r.fit.includes(`${sex}학생은 이게 달라요`)||r.fit.includes(`${sex==='남'?'여':'남'}학생은 이게 달라요`)||!r.frank.includes(`${sex}자 배점표`))miss.push(`${n}: 남녀 설명이 달라요 (${r.frank.slice(-80)})`);
    if(seen.has(r.fit))miss.push(`${n}: 다른 사람과 설명이 똑같아요`);seen.add(r.fit);
    // the height sets the scale, never the moments
    if(keys&&keys!==r.keys)miss.push(`${n}: 키를 바꿨더니 핵심 장면이 옮겨졌어요 ${keys} → ${r.keys}`);keys=r.keys}}
  return p},
 '중심 카드에 그림이 나오고, 「그 장면 보기」는 어디서 눌러도 그 장면으로 가요':async miss=>{
  const p=await open(miss);await video(p,F.lj);await who(p,{rec:205,sex:'남',ht:173});
  const K=Object.fromEntries(await analyse(p,F.lj)),cr=K['가장 낮은 자세 (밀기 직전)'],to=K['도약 순간'],up=(t,a,b)=>Math.max(0,Math.min(1,(t-a)/(b-a))),
   // the page has only just made the picture: give it a moment to load before reading it
   pic=async()=>{await p.waitForFunction(()=>{const i=document.querySelector('#ctr img');return !i||i.complete},null,{timeout:5000}).catch(()=>0);return p.evaluate(()=>{const i=document.querySelector('#ctr img');return i&&i.complete&&i.naturalWidth>300&&i.alt})};
  if(!/딱 좋은 자리에 있어요/.test(await pic()||''))miss.push('잘 뛴 동작인데 중심 그림이 없거나 말이 달라요: '+await pic());
  // the same jump tipped over the toes before the feet leave, forward and back, with the arms left hanging, and
  // once with nothing else wrong: then the centre comes first and its card points to that one
  for(const [deg,word,alt,hang] of [[11,'앞으로','앞에',1],[-13,'뒤에','뒤에',1],[11,'앞으로','앞에',0]]){
   const fr=F.lj.fr.map(f=>{if(!f.p)return f;const p=f.p.map(q=>({...q})),W=F.lj.W,H=F.lj.H,a=deg/57.2958*up(f.t,cr-.3,cr-.05)*(1-up(f.t,to,to+.25))*F.lj.dir,c=Math.cos(a),s=Math.sin(a),x0=(p[31].x+p[32].x)/2*W,y0=(p[31].y+p[32].y)/2*H;
     if(hang)for(const i of [0,1])for(const [j,d] of [[13,.06],[15,.12],[17,.13],[19,.13],[21,.13]])Object.assign(p[j+i],{x:p[11+i].x,y:p[11+i].y+d});
     for(const q of p.slice(0,27)){const x=q.x*W-x0,y=q.y*H-y0;q.x=(x0+x*c-y*s)/W;q.y=(y0+x*s+y*c)/H}
     // the flight goes off to match: flatter after falling forward, steeper after hanging back
     if(f.t>to)for(const q of p)q.x+=F.lj.dir*(deg>0?.12:-.03)*up(f.t,to,to+.55);return {...f,p}});
   await analyse(p,{...F.lj,fr});const r=await read(p);if(BROKEN.test(Object.values(r).join(' ')))miss.push('깨진 글자 '+Object.values(r).join(' ').match(BROKEN)[0]);
   if(!r.ctr.includes(word)||!(await pic()||'').includes(alt))miss.push(`중심을 ${word} 옮겼는데: ${r.ctr} / ${await pic()}`);
   if(!hang&&!(/^가장 먼저 .. 점: 뛰기 직전 중심/.test(r.top)&&r.ctr.includes(r.top.slice(0,10))))miss.push(`중심만 틀렸는데: ${r.top} / ${r.ctr}`);
   for(const card of hang?['topFix','ctr','steps']:['topFix','ctr']){const n=await p.locator(`#${card} [data-see]`).count();if(!n){miss.push(card+'에 「그 장면 보기」가 없어요');continue}
    for(let k=0;k<n;k++){const [at,want]=await p.evaluate(([card,k])=>new Promise(r=>{const v=document.getElementById('vid'),b=document.querySelectorAll(`#${card} [data-see]`)[k];v.pause();v.addEventListener('seeked',()=>{const t=setTimeout(()=>r([v.currentTime,-1]),1500);v.addEventListener('seeked',()=>{clearTimeout(t);r([v.currentTime,+b.dataset.see])},{once:true});b.click()},{once:true});v.currentTime=.1}),[card,k]);
     if(want<0||Math.abs(at-fr[want].t)>.05){miss.push(`${card} ${k+1}번째 단추를 눌러도 영상이 안 움직여요 (${at.toFixed(2)}초)`);break}}}
   if(!await p.locator('#steps [data-ctr]').count())miss.push('「코치가 본 동작」의 중심에 그림으로 가는 단추가 없어요');
   else{await p.evaluate(()=>{scrollTo(0,0);document.querySelector('#steps [data-ctr]').click()});if(!await p.waitForFunction(()=>{const r=document.getElementById('secCtr').getBoundingClientRect();return r.top>-5&&r.top<innerHeight*.5},null,{timeout:4000}).catch(()=>0))miss.push('「그림과 고치는 법 보기」를 눌러도 중심 카드로 안 가요')}}
  // a phone held 8 degrees askew: the card says why there is nothing and how to film it. No such card for a throw
  const {W,H}=F.lj,c=Math.cos(8/57.2958),s=Math.sin(8/57.2958),fr=F.lj.fr.map(f=>f.p?{...f,p:f.p.map(q=>{const x=(q.x-.5)*W,y=(q.y-.5)*H;return {...q,x:.5+(x*c-y*s)/W,y:.5+(x*s+y*c)/H}})}:f);
  await analyse(p,{...F.lj,fr});const r=await read(p);if(!/정확히 볼 수 없었어요/.test(r.ctr)||!/폰을 똑바로 세우고/.test(r.ctr)||await pic()||/중심이/.test(r.steps))miss.push('기울어진 영상인데: '+r.ctr);
  await video(p,F.mb);await analyse(p,F.mb);if(await p.isVisible('#secCtr'))miss.push('메디신볼인데 중심 카드가 나와요');
  return p},
 '바꾸면 바로 다시 말하고, 적던 것은 남아요':async miss=>{
  const p=await open(miss);await video(p,F.lj);await who(p,{rec:284,sex:'남',ht:173});await analyse(p,F.lj);
  await p.fill('#fbMemo','착지가 늦어요');const a=await read(p);if(!/38점 만점에 38점/.test(a.frank))miss.push('284cm 남자가 만점이 아니에요: '+a.frank);
  await who(p,{rec:283});const c=await read(p);if(!/37점/.test(c.frank)||!/1cm 모자라요/.test(c.frank))miss.push('283cm: '+c.frank);
  await who(p,{sex:'여'});const d=await read(p);if(!/38점 만점에 38점/.test(d.frank)||!/52cm 넘었어요/.test(d.frank))miss.push('283cm 여자: '+d.frank);
  await who(p,{ht:150});const e=await read(p);if(!e.fit.includes('키가 작은 편'))miss.push('키를 바꿔도 설명이 그대로예요');
  if(await val(p,'fbMemo')!=='착지가 늦어요')miss.push('고칠 내용에 적던 글이 지워졌어요');return p},
 '성별과 키는 기기 밖으로 나가지 않아요':async miss=>{
  const p=await open(miss);await video(p,F.lj);await who(p,{rec:201,sex:'여',ht:153.7});await analyse(p,F.lj);
  const pay=await p.evaluate(()=>JSON.stringify(window.__fbPayload())),sent=J(pay);
  if(/153\.7|"여"|여학생|작은 키/.test(pay)||['sex','ht','who'].some(k=>k in sent||k in J(sent.auto)))miss.push('보내는 자료에 성별이나 키가 있어요');
  // the visitor's own AI gets the sex (the privacy page says so), never the height
  const q=await p.evaluate(()=>new Promise(r=>{window.open=u=>{r(decodeURIComponent(u));return {}};document.getElementById('toClaude').click()}));
  if(!/선수: 여자/.test(q)||!/여자 기준 38점 만점에 31점/.test(q))miss.push('AI에게 보내는 글에 성별이나 배점표가 없어요');
  if(/153\.7|작은 키|큰 키|키가 (작|큰)/.test(q))miss.push('AI에게 보내는 글에 키가 있어요');
  await p.reload();await p.waitForFunction(()=>/준비 완료/.test(document.getElementById('st').textContent),null,{timeout:120000});
  if(await val(p,'sex')!=='여'||await val(p,'ht')!=='153.7')miss.push('다시 열면 성별과 키를 또 넣어야 해요');return p},
 '라이브러리에서 다른 선수의 분석을 열어도 내 성별과 키는 그대로예요':async miss=>{
  const p=await open(miss),count=n=>p.waitForFunction(n=>document.getElementById('libN').textContent===String(n),n,{timeout:20000});
  await video(p,F.lj);await who(p,{rec:190,sex:'여',ht:153});await analyse(p,F.lj);await count(1);
  await p.click('#newBtn2');if(await val(p,'sex')!=='여'||await val(p,'ht')!=='153')miss.push('새로 만들기를 누르면 성별과 키가 지워져요');
  await video(p,F.lj);await who(p,{rec:260,sex:'남',ht:183});await analyse(p,F.lj);await count(2);
  await library(p);await p.locator('#libL [data-open]').last().click();
  await p.waitForFunction(()=>/라이브러리에서 불러왔어요/.test(document.getElementById('st').textContent),null,{timeout:60000});
  const r=await read(p);if(await val(p,'sex')!=='여'||await val(p,'ht')!=='153'||!/여학생은/.test(r.fit)||!/키가 작은 편/.test(r.fit)||!/여자 배점표/.test(r.frank))miss.push('저장한 선수의 설명이 아니에요: '+r.frank.slice(-60));
  await who(p,{rec:195});await p.waitForTimeout(300);
  const own=await p.evaluate(()=>JSON.parse(localStorage.getItem('pec.prof')));if(own.sex!=='남'||own.ht!=='183')miss.push('내 성별과 키가 바뀌었어요: '+JSON.stringify(own));
  await p.click('#newBtn2');if(await val(p,'sex')!=='남'||await val(p,'ht')!=='183')miss.push(`새로 만들기 뒤에 내 것이 안 돌아와요: ${await val(p,'sex')} ${await val(p,'ht')}`);
  await library(p);const tx=await p.locator('#libL .r').last().innerText();if(!/^195/.test(tx))miss.push('고친 기록이 라이브러리에 안 남아요: '+tx);return p},
};
const todo=Object.entries(cases),res=[];
await Promise.all([0,1,2].map(async()=>{while(todo.length){const [n,fn]=todo.shift(),miss=[];let p;try{p=await fn(miss)}catch(e){miss.push(e.message.split('\n')[0])}await p?.context().close();res.push([n,miss])}}));
for(const n of Object.keys(cases))tell(n,res.find(r=>r[0]===n)[1]);
console.log(bad?`\n${bad}개를 틀렸어요`:'\n모두 맞아요');await b.close();srv.close();process.exit(bad?1:0);
