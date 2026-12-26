// Checks the rules of the close-up step in index.html that need no video:
// - dropBlips: a single frame that jumps away and back is dropped, a real move or a jump of two frames
//   is kept, and dropping one frame does not break the check of the frames after it. It used to throw
//   there, and the whole close-up step was thrown away with it (the landing was then caught in mid-air).
// - stableEnd: where the stretch that is analysed ends. A jumper lost, or drawn far too small, for a few
//   frames of the flight used to end it there: one jump was cut off just after the take-off (2026-12-26).
// - jumpWay, wrongWay, feetBack: a stretched body read with the feet for the head, legs drawn on the arms.
// - cropDetect: a picture that was turned or shown in a mirror gives back the places of the joints in the
//   whole picture, left and right the right way round.
//   node tools/refine-check.mjs            (needs only node)
import fs from 'fs';import path from 'path';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const src=fs.readFileSync(path.join(root,'index.html'),'utf8');
const m=src.match(/\nfunction dropBlips\(idx,pick,D,dn\)\{[\s\S]*?\n\}\n/);
if(!m){console.log('index.html에 dropBlips가 없어요');process.exit(1)}
const dropBlips=new Function(`${m[0]};return dropBlips`)();
// a piece of index.html by its name: a function, or a constant on one line
const piece=n=>{const q=src.match(new RegExp(`\\nfunction ${n}\\([^\\n]*\\}\\n|\\nfunction ${n}\\([\\s\\S]*?\\n\\}\\n|\\nconst ${n}=[^\\n]*\\n`));if(!q){console.log(`index.html에 ${n}가 없어요`);process.exit(1)}return q[0]};
const take=(names,give,args={})=>new Function(...Object.keys(args),names.map(piece).join('')+`return {${give}}`)(...Object.values(args));
let bad=0,cases=0;
const check=(name,ok,msg)=>{cases++;if(ok)console.log(`  통과: ${name}`);else{bad++;console.log(`  틀림: ${name}: ${msg}`)}};
// the step must still use it
check('자세 다시 확인 단계가 dropBlips를 써요',/async function refinePose[\s\S]*?\n +dropBlips\(idx,pick,D,dn\);/.test(src),'refinePose 안에서 부르지 않아요');
// one number per frame stands for the joints, in body sizes; frames 1/30 s apart, as in refinePose
const t=k=>k/30,D=(a,b)=>Math.abs(a.x-b.x),dn=(ia,ib)=>Math.sqrt(Math.max(t(ib)-t(ia),1/240)*30);
const run=xs=>{const pick=xs.map(x=>({x})),idx=xs.map((_,i)=>i);
  try{dropBlips(idx,pick,D,dn)}catch(e){return {err:e.message}}
  return {kept:pick.map(p=>p?1:0).join('')}};
const CASES=[
  ['혼자 튀는 한 장면은 빠져요',[0,0,1,0,0],'11011'],
  ['한 장면을 뺀 바로 다음 장면도 문제없이 확인해요',[0,1,0,0],'1011'],
  ['따로 튀는 두 장면이 둘 다 빠져요',[0,1,0,1,0],'10101'],
  ['두 장면이 함께 움직이면 그대로 둬요',[0,1,1,0],'1111'],
  ['꾸준히 움직이는 동작은 그대로 둬요',[0,.1,.2,.3,.4],'11111'],
  ['처음과 끝 장면은 빼지 않아요',[1,0,0,0,1],'11111'],
];
for(const [name,xs,want]of CASES){const r=run(xs);check(name,!r.err&&r.kept===want,r.err?`오류: ${r.err}`:`남은 장면 ${r.kept} (맞는 값 ${want})`)}
// o: a body of the usual size, s: far too small, .: nobody found; the last frame that is kept
const video={videoWidth:1000,videoHeight:1000},{stableEnd}=take(['med','torsoPx','sizeRatio','sizeOk','stableEnd'],'stableEnd',{v:video,location:{hash:''}});
const body=k=>Array.from({length:33},(_,j)=>({x:.5,y:j<13?.4:.4+.2*k})),film=(str,fps)=>[...str].map((c,i)=>({t:(i+.5)/fps,p:c==='.'?null:body(c==='o'?1:.2)}));
const o=n=>'o'.repeat(n);
for(const [name,str,keep,fps=30,run=3]of[
  ['공중에서 몇 장면 놓쳐도 착지까지 봐요',o(12)+'......'+o(8),26],
  ['공중에서 몇 장면 작게 잘못 잡혀도 착지까지 봐요',o(12)+'sssss'+o(8),25],
  ['놓친 장면과 작게 잡힌 장면이 섞여도 착지까지 봐요',o(12)+'s.ss.s'+o(8),26],
  ['오래 다른 크기로 잡히면 그 앞에서 끝내요',o(12)+'s'.repeat(12)+o(8),12],
  ['끝까지 다른 크기로 잡히면 그 앞에서 끝내요',o(12)+'ssss',12],
  ['끝에서 아무도 안 보이면 그 앞에서 끝내요',o(12)+'...',12],
  ['끝의 두 장면만 안 보이면 그대로 둬요',o(12)+'..',14],
  ['훑어볼 때도 두 장면 잘못 잡힌 걸로 끝내지 않아요',o(8)+'ss'+o(6),16,9,2],
  ['훑어볼 때 오래 다른 크기면 그 앞에서 끝내요',o(8)+'ssss'+o(6),8,9,2],
]){const e=stableEnd(film(str,fps),run)+1;check(name,e===keep,`앞에서부터 ${e}장면을 남겨요 (맞는 값 ${keep})`)}
const {jumpWay,wrongWay,feetBack}=take(['jumpWay','wrongWay','feetBack'],'jumpWay,wrongWay,feetBack');
{const ts=Array.from({length:40},(_,i)=>i/30),go=f=>jumpWay(ts.map(f),ts,200),leap=t=>t<.6?0:Math.min(1,(t-.6)/.5);
 check('오른쪽으로 뛰는지 알아요',go(t=>300+500*leap(t))===1,'방향이 틀려요');
 check('왼쪽으로 뛰는지 알아요',go(t=>800-500*leap(t))===-1,'방향이 틀려요');
 check('걷거나 흔들리는 건 뛰는 게 아니에요',go(t=>300+200*t)===0&&go(t=>300+40*Math.sin(9*t))===0,'뛰는 걸로 봐요');
 const all=(xs,go,f)=>xs.every(x=>f(wrongWay(x*go,go)));
 for(const [d,n]of[[1,'오른쪽'],[-1,'왼쪽']])check(`${n}으로 뛸 때 거꾸로 읽은 몸을 가려내요`,all([0,45,90,115,-30],d,x=>x===0)&&all([-75,-120],d,x=>x===1),'서거나 숙인 몸을 의심하거나, 거꾸로 누운 몸을 믿어요');
 check('뛰는 방향을 모르면 의심하지 않아요',wrongWay(-120,0)===0&&wrongWay(120,0)===0,'의심해요');
 check('발이 뒤로 튀는 것만 막아요',feetBack(1,1,1/30)===0&&feetBack(1,1.2,1/30)===0&&feetBack(1,.95,1/30)===0&&feetBack(1,.5,1/30)>3,'값이 틀려요');}
{// the model is replaced by one that knows where the joints are drawn on the square; in a mirror it takes left for right
 let M=[1,0,0,1,0,0],D0=[1,0,0,1,0,0],off=[0,0];const rc={width:512},rcx={setTransform:(...a)=>{M=a},fillRect(){},drawImage:(_,x,y)=>{D0=M;off=[x,y]}},film={videoWidth:1280,videoHeight:720};
 const {cropDetect,swapLR}=take(['PAIRS','swapLR','cropDetect'],'cropDetect,swapLR',{rc,rcx,v:film});
 const at=Array.from({length:33},(_,j)=>[600+7*j,300+((j*37)%90)]),solid=at.map(([x,y])=>[(x-700)/300,(y-340)/300]);
 for(const [name,S,deg,mir]of[['그대로 본 그림',400,0,1],['돌려 본 그림',500,-65,1],['거울에 비춘 그림',600,0,-1],['돌려서 거울에 비춘 그림',450,40,-1]]){
  const L={detect(){const [a,b,c,d,e,f]=D0,put=([x,y])=>({x:(a*(x+off[0])+c*(y+off[1])+e)/512,y:(b*(x+off[0])+d*(y+off[1])+f)/512,z:0,visibility:1}),k=Math.hypot(a,b),turn=([x,y])=>({x:(a*x+c*y)/k,y:(b*x+d*y)/k,z:0,visibility:1}),see=l=>mir<0?swapLR(l):l;
   return {landmarks:[see(at.map(put))],worldLandmarks:[see(solid.map(turn))]}}};
  const [r]=mir<0?cropDetect(L,700,340,S,deg,mir):cropDetect(L,700,340,S,deg);
  const far=Math.max(...r.p.map((q,j)=>Math.hypot(q.x*1280-at[j][0],q.y*720-at[j][1]))),far3=Math.max(...r.w.map((q,j)=>Math.hypot(q.x-solid[j][0],q.y-solid[j][1])));
  check(`${name}에서 찾은 관절이 제자리로 돌아와요`,far<1e-6&&far3<1e-6,`${far.toFixed(1)}픽셀, 3D ${far3.toFixed(2)} 어긋나요`)}}
// and the step must use them
const step=src.match(/\nasync function refinePose[\s\S]*?\n\}\n/)?.[0]||'';
check('자세 다시 확인 단계가 거꾸로 읽은 몸과 뒤로 튀는 발을 걸러요',/wrongWay\(leanOf\(c\),go\)/.test(step)&&/feetBack\(feet\(a\),feet\(b\),dt\)/.test(step),'refinePose 안에서 쓰지 않아요');
console.log(`\n요약: ${cases}개 중 ${bad}개 실패`);
process.exit(bad?1:0);
