// Does the coach see what a coach should see? Good movements must not be blamed, and a fault put into
// them on purpose must be named.
//   node tools/coach-check.mjs            every fault, on the long jump and throw fixtures
//   node tools/coach-check.mjs lj 팔      only cases whose name contains the word (VALUES=1: with the measures)
// Each case takes the joints of a good movement (tests/fixtures), bends them into one fault (the arms
// swing less, the squat stays shallow, the legs stay behind ...) and runs the page's own analysis on it.
// The good movements are also tried with shaky joints and lost frames, as in a dark or blurred clip, and
// people who do not jump or throw at all must be refused, not coached. The good jumps are looked at from other
// camera places too, turned and tilted: what cannot be judged from there must be left out, not blamed.
// '!x' in a case: x must not be said there. Exit code 1 if a fault is not named, or a good movement is told to
// change something.
import {createRequire} from 'module';import http from 'http';import fs from 'fs';import path from 'path';import os from 'os';import {execFileSync} from 'child_process';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'coach-'));
const [evArg,word]=process.argv.slice(2);
import {J,R,load,mid,lift,wrong,measure,LJ,MB} from './faults.mjs';
// ---- the same good movement, filmed badly: every joint shakes by about 1% of the body, some frames are lost ----
const rnd=a=>()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296};
const shaky=(m,seed)=>{const r=rnd(seed),g=()=>Math.sqrt(-2*Math.log(1-r()))*Math.cos(2*Math.PI*r());
  return m.fr.map(f=>{const o=structuredClone(f);if(r()<.06){o.p=null;o.w=null;return o}if(o.p)for(const q of o.p){q[0]+=g()*.007*m.BH;q[1]+=g()*.007*m.BH}if(o.w)for(const q of o.w)for(let c=0;c<3;c++)q[c]+=g()*.012;return o})};
// ---- the same good jump from another place: the camera turned round the athlete (yaw) and tilted (roll), three
// body heights away with its eye at chest height ----
const seen=(m,yaw,roll)=>{const c=Math.cos(yaw/R),s=Math.sin(yaw/R),cr=Math.cos(roll/R),sr=Math.sin(roll/R),g=m.fr.filter(f=>f.p),xs=g.map(f=>mid(f.p,23,24)[0]);
  const x0=(Math.min(...xs)+Math.max(...xs))/2,D=3*m.BH,eye=Math.max(g[0].p[31][1],g[0].p[32][1])-.7*m.BH;
  return m.fr.map(f=>{const o=structuredClone(f);if(!o.p||!o.w)return {...o,p:null,w:null};
    o.p=o.p.map((q,i)=>{const X=q[0]-x0,Z=o.w[i][2]/1.72*m.BH,k=D/(D-X*s+Z*c),x=(X*c+Z*s)*k,y=(q[1]-eye)*k;return [x0+x*cr-y*sr,eye+x*sr+y*cr,q[2]]});
    o.w=o.w.map(q=>{const x=q[0]*c+q[2]*s;return [x*cr-q[1]*sr,x*sr+q[1]*cr,-q[0]*s+q[2]*c,q[3]]});return o})};
// what a slanted picture shows wrong; near: so little off that the centre must still be read
const SLANT=['center','angle','depth','reach'],CAM=[['10도 돌아간',10,0,1],['반대로 10도 돌아간',-10,0,1],['20도 돌아간',20,0],['반대로 20도 돌아간',-20,0],['30도 돌아간',30,0],['반대로 30도 돌아간',-30,0],['40도 돌아간',40,0],['반대로 40도 돌아간',-40,0],['2도 기울어진',0,2,1],['반대로 2도 기울어진',0,-2,1],['4도 기울어진',0,4],['반대로 4도 기울어진',0,-4]];
// ---- nobody jumps or throws: the coach has nothing to say ----
// the first pose held (in the throw that is the ball already overhead), the points trembling a little
const held=m=>{const r=rnd(7),f0=m.fr.find(x=>x.p);return m.fr.map(f=>{const o={...structuredClone(f0),t:f.t};for(const q of o.p){q[0]+=(r()-.5)*.01*m.BH;q[1]+=(r()-.5)*.01*m.BH}return o})};
const NOT={lj:[['제자리에 서 있기',held],
  ['걸어서 지나감',m=>{const f0=m.fr.find(x=>x.p),h=[23,24].map(j=>f0.p[j]),fl=Math.max(f0.p[31][1],f0.p[32][1]);
    return m.fr.map(f=>{const o={...structuredClone(f0),t:f.t},go=.75*m.BH*(f.t-m.fr[0].t);for(const s of [0,1]){const a=2*Math.PI*.9*f.t+s*Math.PI,x=h[s][0]+.2*m.BH*Math.sin(a),up=Math.max(0,Math.cos(a))*.07*m.BH;
      o.p[25+s]=[(h[s][0]+x)/2+.04*m.BH*Math.max(0,Math.cos(a)),(h[s][1]+fl)/2-up*.6,.95];o.p[27+s]=[x,fl-.05*m.BH-up,.95];o.p[29+s]=[x-.03*m.BH,fl-.01*m.BH-up,.95];o.p[31+s]=[x+.1*m.BH,fl-up,.95]}
      for(const q of o.p)q[0]+=go;return o})}],
  // in a crowd the page loses one person for half a second and goes on with another, who stands further back:
  // the feet are higher up in the picture then, as in a jump
  ['서 있는 사람에서 뒤에 선 사람으로 넘어감',m=>held(m).map(f=>{if(f.t>m.to&&f.t<m.la)for(const q of f.p){q[0]+=.35*m.BH;q[1]-=.16*m.BH}return f})],
  // a good jump, but somebody stands in front from the push to the landing
  ['뛰는 동안 다른 사람에게 가려짐',m=>m.fr.map(f=>f.t>m.to-.1&&f.t<m.la-.1?{...f,p:null,w:null}:structuredClone(f))]],
  mb:[['공을 머리 위로 들고 서 있기',held],['팔을 내리고 걸어감',m=>m.fr.map((f,i)=>{const o=structuredClone(f);if(o.p)for(const s of [0,1])for(const [j,d] of [[13,.17],[15,.32],[17,.35],[19,.36],[21,.34]])o.p[j+s]=[o.p[11+s][0]+.05*m.BH*Math.sin(i/5+s*3),o.p[11+s][1]+d*m.BH,.9];return o})]]};
// ---- the page ----
const types={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm','.mp4':'video/mp4'};
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]),f=u.startsWith('/__tmp/')?path.join(tmp,path.basename(u)):path.join(root,u==='/'?'index.html':u);
  fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});r.end(d)})}).listen(0);
const b=await chromium.launch();
async function open(m){
  const dur=Math.ceil(m.fr.at(-1).t+1.5),vid=path.join(tmp,`${m.W}x${m.H}_${dur}.mp4`);
  if(!fs.existsSync(vid))execFileSync('ffmpeg',['-loglevel','error','-y','-f','lavfi','-i',`color=c=gray:s=${Math.round(m.W/2)*2}x${Math.round(m.H/2)*2}:r=30:d=${dur}`,'-g','5','-pix_fmt','yuv420p',vid]);
  const p=await (await b.newContext({serviceWorkers:'block',viewport:{width:1280,height:900}})).newPage();p.on('pageerror',e=>console.log('  page error:',e.stack.split('\n').slice(0,4).join(' ')));if(process.env.DEBUG)p.on('console',m=>/^(EDGES|PHASES)/.test(m.text())&&console.log('   ',m.text().slice(0,260)));
  await p.goto(`http://localhost:${srv.address().port}/#debug`);await p.waitForFunction(()=>/준비 완료/.test(document.getElementById('st').textContent),null,{timeout:120000});
  await p.click(`#evs button[data-ev="${m.ev}"]`);await p.setInputFiles('#file',vid);await p.waitForFunction(()=>!document.getElementById('go').disabled,null,{timeout:60000});
  return fr=>p.evaluate(([fr,e,f])=>window.__inject(fr,e,f).then(r=>({...r,missed:document.getElementById('stepN').textContent})),[fr.map(f=>({t:f.t,...(f.bad?{bad:1}:{}),p:f.p?f.p.map(q=>({x:q[0]/m.W,y:q[1]/m.H,z:0,visibility:q[2]})):null,w:f.w?f.w.map(q=>({x:q[0],y:q[1],z:q[2],visibility:q[3]})):null})),m.ev,m.fps]).catch(e=>({err:e.message.split('\n')[0].replace('page.evaluate: Error: ','')}));
}
let bad=0;const say=r=>r.err?r.err:r.coach.filter(c=>c.st!=='good').map(c=>`${c.id}/${c.why}${c.st==='mid'?'(조금)':''}`).join(' ')||'고칠 점 없음';
async function run(file,cases){
  const m=load(file),go=await open(m),out=[],r0=await go(m.fr),pick=x=>!word||x.includes(word);
  measure(m,r0);
  const f1=structuredClone(m.fr);lift(f1,m.BH);const r1=await go(f1),blamed=[r0,r1].flatMap(r=>r.coach.filter(c=>c.st==='bad'));if(blamed.length)bad++;
  out.push(`\n# ${file}  (${r0.keys.map(q=>q.join(' ')).join(', ')})`,`${blamed.length?'틀림':'맞음'}  좋은 동작 그대로 → ${say(r0)}${say(r1)!==say(r0)?` (3D를 새로 세우면 ${say(r1)})`:''}`);
  if(!word){
    for(const seed of [1,2,3]){const r=await go(shaky(m,seed)),no=r.err||r.coach.some(c=>c.st==='bad');if(no)bad++;out.push(`${no?'틀림':'맞음'}  좋은 동작, 흔들리는 영상 ${seed} → ${say(r)}`)}
    if(m.ev==='lj')for(const [n,yaw,roll,near] of CAM){const r=await go(seen(m,yaw,roll)),no=r.err||r.coach.some(c=>c.st==='bad'||c.st!=='good'&&SLANT.includes(c.id))||near&&!r.coach.some(c=>c.id==='center');if(no)bad++;
      out.push(`${no?'틀림':'맞음'}  좋은 동작, ${n} 카메라 → ${say(r)}${r.err||r.coach.some(c=>c.id==='center')?'':' (중심은 말하지 않음)'}`)}
    for(const [n,f] of NOT[m.ev]){const r=await go(f(m)),no=!/찾지 못했어요/.test(r.err||'');if(no)bad++;out.push(`${no?'틀림':'맞음'}  ${n} → ${say(r)}`)}
    // one picture round take-off or landing is lost: the coach says the same about everything
    if(m.ev==='lj'){const was=Object.fromEntries((r0.coach||[]).map(c=>[c.id,c.st==='good'])),near=t=>m.fr.reduce((b,f,i)=>Math.abs(f.t-t)<Math.abs(m.fr[b].t-t)?i:b,0),flip=[];
      for(const c of ['to','la'])for(const d of [-2,-1,0,1,2]){const r=await go(m.fr.map((f,i)=>i===near(m[c])+d?{...f,p:null,w:null}:structuredClone(f)));
        flip.push(...(r.err?[r.err]:r.coach.filter(x=>x.id in was&&was[x.id]!==(x.st==='good')).map(x=>`${c==='to'?'도약':'착지'} ${d}장: ${x.id}/${x.why||'good'}`)))}
      if(flip.length)bad++;out.push(`${flip.length?'틀림':'맞음'}  도약과 착지 둘레의 장면이 하나씩 빠져도 → ${flip.join(', ')||'같은 말'}`)}
    // only the landing is hidden: the coach talks about the rest, and says that the landing was not seen
    if(m.ev==='lj'){const r=await go(m.fr.map(f=>Math.abs(f.t-m.la)<.12?{...f,p:null,w:null}:structuredClone(f))),of=r.err?[]:r.coach.filter(c=>['legs','together','fold','reach','hand'].includes(c.id)),no=r.err||of.length||!r.coach.length||!/착지하는 순간이/.test(r.missed)||r.coach.some(c=>c.st==='bad');if(no)bad++;
      out.push(`${no?'틀림':'맞음'}  착지만 가려짐 → ${say(r)}${of.length?` (못 본 착지를 말함: ${of.map(c=>c.id).join(' ')})`:''}`)}}
  for(const [name,want,fault] of cases){if(!pick(name))continue;const r=await go(wrong(m,fault)),W=want.split(' '),said=w=>r.coach.some(c=>c.st!=='good'&&[`${c.id}/${c.why}`,`${c.id}/${c.why}:${c.st}`].includes(w)),
      // seen and measured, so the page must not say it was hard to see
      blur=!r.err&&r.num.look?.together&&/말하지 않은 것:[^.]*팔과 다리 같이 접기/.test(r.missed),hit=!r.err&&!blur&&(W.every(w=>w[0]==='!')||W.some(w=>w[0]!=='!'&&said(w)))&&!W.some(w=>w[0]==='!'&&said(w.slice(1)));if(!hit)bad++;
    const e=r.keys&&m.ev==='lj'?[['도약 순간',m.to+m.shift],['착지',m.la+m.shift]].map(([n,t])=>Object.fromEntries(r.keys)[n]-t).filter(x=>!(Math.abs(x)<=.07)):[];
    out.push(`${hit?'맞음':'못 잡음'}  ${name} → ${say(r)}${blur?' (팔은 봤는데 안 보인다고 함)':''}${e.length?`   (도약·착지가 ${e.map(x=>Number.isFinite(x)?x.toFixed(2)+'초':'없음').join(', ')} 옮겨짐)`:''}`)
    if(process.env.VALUES&&!r.err){const L=r.num.look||{};out.push('        '+(m.ev==='lj'?Object.entries(L).map(([k,x])=>k+' '+[x.v,x.late,x.drop,x.low,x.lean].filter(Number.isFinite).map(x=>+x.toFixed(3)).join('/')).join(', ')+`, 몸 선 ${r.num.bodyAng?.toFixed(0)}, 장면 ${r.keys.map(q=>q[1]).join(' ')}`:['knee','elbowMin','elbow','kRel','hRel','relAng','headBend','lift','step','order'].map(k=>k+' '+(typeof r.num[k]==='number'?r.num[k].toFixed(1):r.num[k])).join(', ')+`, 빠른 순간 ${['tK','tT','tE','rel'].map(k=>k+' '+(q.fr[r.num.i[k]]?.t??0).toFixed(2)).join(' ')}, 장면 ${r.keys.map(q=>q[1]).join(' ')}`))}}
  console.log(out.join('\n'));
}
const LJF=['lj_302cm_side_recheck.json','lj_leaves_frame_recheck.json'],MBF=['mb_side_recheck.json'];
await Promise.all([...(evArg!=='mb'?LJF.map(f=>run(f,LJ)):[]),...(evArg!=='lj'?MBF.map(f=>run(f,MB)):[])]);
console.log(bad?`\n${bad}개를 틀렸어요`:'\n모두 맞아요');await b.close();srv.close();process.exit(bad?1:0);
