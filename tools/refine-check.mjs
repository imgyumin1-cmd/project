// Checks the last clean-up of the close-up step (dropBlips in index.html): a single frame that jumps
// away and back is dropped, a real move or a jump of two frames is kept, and dropping one frame does
// not break the check of the frames after it. It used to throw there, and the whole close-up step was
// thrown away with it (the landing was then caught in mid-air).
//   node tools/refine-check.mjs            (needs only node)
import fs from 'fs';import path from 'path';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const src=fs.readFileSync(path.join(root,'index.html'),'utf8');
const m=src.match(/\nfunction dropBlips\(idx,pick,D,dn\)\{[\s\S]*?\n\}\n/);
if(!m){console.log('index.html에 dropBlips가 없어요');process.exit(1)}
const dropBlips=new Function(`${m[0]};return dropBlips`)();
let bad=0,cases=0;
const check=(name,ok,msg)=>{cases++;if(ok)console.log(`  통과: ${name}`);else{bad++;console.log(`  틀림: ${name}: ${msg}`)}};
// the step must still use it
check('자세 다시 확인 단계가 dropBlips를 써요',/async function refinePose[\s\S]*?\n  dropBlips\(idx,pick,D,dn\);/.test(src),'refinePose 안에서 부르지 않아요');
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
console.log(`\n요약: ${cases}개 중 ${bad}개 실패`);
process.exit(bad?1:0);
