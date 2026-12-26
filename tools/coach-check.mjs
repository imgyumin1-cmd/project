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
const J=x=>typeof x==='string'?JSON.parse(x):x,R=180/Math.PI;
const load=f=>{const P=J(fs.readFileSync(path.join(root,'tests/fixtures',f),'utf8')),A=J(P.auto);return {name:f,ev:P.ev,fps:P.fps,W:A.vw,H:A.vh,truth:P.truth,
  fr:J(P.fr).map(([t,p,w,bad])=>({t,bad,p:p&&Array.from({length:33},(_,i)=>[p[3*i]*A.vw,p[3*i+1]*A.vh,p[3*i+2]]),w:w&&Array.from({length:33},(_,i)=>w.slice(4*i,4*i+4))}))}};
// ---- bending a skeleton, on the picture; the 3D one is then set upright from it (see lift) ----
const HEAD=[0,1,2,3,4,5,6,7,8,9,10],ARM=[[13,15,17,19,21],[14,16,18,20,22]],LEG=[[25,27,29,31],[26,28,30,32]],UP=[...HEAD,11,12,...ARM[0],...ARM[1]],ALL=[...Array(33).keys()];
const mid=(a,i,j)=>[(a[i][0]+a[j][0])/2,(a[i][1]+a[j][1])/2];
const spin=(a,idx,c,deg)=>{const th=deg/R,co=Math.cos(th),si=Math.sin(th);for(const i of idx){const x=a[i][0]-c[0],y=a[i][1]-c[1];a[i][0]=c[0]+x*co-y*si;a[i][1]=c[1]+x*si+y*co}};
const both=(f,fn)=>{if(f.p)fn(f.p)};
// 3D points that match the bent picture: across and up from the picture, little depth (a side view)
const lift=(fr,BH)=>{for(const f of fr)if(f.p&&f.w){const h=mid(f.p,23,24),k=1.72/BH;f.w=f.w.map((q,i)=>[(f.p[i][0]-h[0])*k,(f.p[i][1]-h[1])*k,q[2]*.3,q[3]])}};
const ramp=(t,a,b)=>t<=a?0:t>=b?1:(t-a)/(b-a);
const wrap=x=>x<=-120?x+360:x>240?x-360:x;
function kit(m){ // the good movement, with the angles a fault is described in
  const fr=structuredClone(m.fr),dir=Math.sign(fr.at(-1).p?.[23][0]-fr[0].p?.[23][0])||1;
  const dn=(a,i,j)=>Math.atan2((a[j][0]-a[i][0])*dir,a[j][1]-a[i][1])*R;            // from straight down, + forward
  const armRel=fr.map(f=>f.p?[0,1].map(s=>wrap(dn(f.p,11+s,15+s)-dn(f.p,11+s,23+s))):null),armAbs=fr.map(f=>f.p?[0,1].map(s=>wrap(dn(f.p,11+s,15+s))):null);
  const at=(a,t)=>{let k=0;for(let i=0;i<fr.length;i++)if(a[i]&&Math.abs(fr[i].t-t)<Math.abs(fr[k].t-t)||!a[k])k=i;return a[k]};
  return {fr,dir,dn,armRel,armAbs,at,BH:m.BH,
    each:fn=>fr.forEach((f,i)=>f.p&&fn(f,f.t,i)),
    // swing an arm forward by deg
    swing:(f,s,deg)=>both(f,a=>spin(a,ARM[s],a[11+s],-deg*dir)),
    // lean what is above the hips forward by deg
    lean:(f,deg)=>both(f,a=>spin(a,UP,mid(a,23,24),deg*dir)),
    // swing the legs back by deg, from the hips
    legsBack:(f,deg)=>both(f,a=>[0,1].forEach(s=>spin(a,LEG[s],a[23+s],deg*dir))),
    // the whole body leans forward over the toes by deg, the feet stay
    tip:(f,deg)=>both(f,a=>spin(a,ALL.filter(i=>i<27),mid(a,31,32),deg*dir)),
    // knees and hips bend c times as much, over feet that stay where they are
    squat:(f,c)=>both(f,a=>{const up=v=>Math.atan2(v[0],-v[1])*R,H0=[0,1].map(s=>[...a[23+s]]),fl=[];
      const d=[0,1].map(s=>{const H=[...a[23+s]],K=[...a[25+s]],A=a[27+s],x=up([K[0]-A[0],K[1]-A[1]]),y=up([H[0]-K[0],H[1]-K[1]]),t={0:H,1:K};let q=y-x;q-=360*Math.round(q/360);fl[s]=q*c;
        spin(t,[0,1],A,x*(c-1));spin(t,[0],t[1],y*(c-1)-x*(c-1));return [t[0][0]-H0[s][0],t[0][1]-H0[s][1]]});
      const m=[(d[0][0]+d[1][0])/2,(d[0][1]+d[1][1])/2];for(const i of [...UP,23,24]){a[i][0]+=m[0];a[i][1]+=m[1]}
      // both hips move together, so each knee is set again between its hip and foot, bent as asked
      for(const s of [0,1]){const H=a[23+s],A=a[27+s],u=[H[0]-A[0],H[1]-A[1]],h=Math.tan(fl[s]/2/R)/2;a[25+s][0]=A[0]+u[0]/2+u[1]*h;a[25+s][1]=A[1]+u[1]/2-u[0]*h}}),
    move:(f,x,y)=>{if(f.p)for(const q of f.p){q[0]+=x*dir;q[1]+=y}},
    // the centre goes to about deg over the planted toes before the feet leave, and the body flies off at about
    // launch. (The feet do not tip along, so a little more is needed; tipping forward alone turns the launch up.)
    centre(deg,launch){const lean=1.25*(m.lean-deg),far=Math.tan((m.launch+.7*lean)/R)/Math.tan(launch/R)-1;
      this.each((f,t)=>this.tip(f,lean*ramp(t,m.cr-.3,m.cr-.05)*(1-ramp(t,m.to,m.to+.25))));
      const x0=at(fr.map(f=>f.p&&mid(f.p,23,24)),m.to)[0];let last=0;this.each((f,t)=>{if(t>m.to){if(t<m.la)last=far*(mid(f.p,23,24)[0]-x0)*dir;this.move(f,last,0)}})}};
}
const later=(m,k,fn,by)=>k.each((f,t)=>[0,1].forEach(s=>{const w=fn(t);if(w)k.swing(f,s,w*(k.at(by,Math.min(t-m.dt,Math.max(t,m.la)))[s]-k.at(by,t)[s]))}));
// [name, what the coach must say (id/why, any one of them; :mid for a little, :bad for plainly; ! must not be said), the fault]
const LJ=[
 ['팔을 조금만 휘두름','front/low power/weak !beat/late !together/armsUp !together/armsLate',(m,k)=>k.each((f,t,i)=>[0,1].forEach(s=>k.swing(f,s,-.65*k.armRel[i][s])))],
 ['팔을 뒤로 안 뺌','back/small',(m,k)=>k.each((f,t,i)=>[0,1].forEach(s=>{const a=k.armRel[i][s];if(a<0)k.swing(f,s,-.85*a)}))],
 ['팔을 귀 옆까지 안 올림','front/low !together/armsUp !together/armsLate',(m,k)=>k.each((f,t,i)=>[0,1].forEach(s=>{const a=k.armRel[i][s];if(a>80&&t<m.to+.25)k.swing(f,s,80-a)}))],
 ['팔을 천천히 휘두름','power/weak !beat/early',(m,k)=>k.each((f,t,i)=>[0,1].forEach(s=>{if(t>m.to-.5&&t<m.to+.05)k.swing(f,s,-105+270*ramp(t,m.to-.5,m.to+.03)-k.armRel[i][s])}))],
 ['팔을 너무 일찍 침','beat/early',(m,k)=>{m.dt=-.18;later(m,k,t=>1-ramp(t,m.to,m.to+.1),k.armRel)}],
 // the hand found somewhere else for a frame, twice (by the ear before the swing, at the hip when it is up): the same swing
 ['팔 치는 동안 손이 한 장씩 튐','!beat/early !beat/late',(m,k)=>k.each((f,t,i)=>{for(const [at,a] of [[m.to-.38,150],[m.to-.04,0]])if(Math.abs(t-at)<.5/m.fps)[0,1].forEach(s=>k.swing(f,s,a-k.armRel[i][s]))})],
 ['팔이 다리보다 늦음','beat/late',(m,k)=>{m.dt=.2;later(m,k,t=>1-ramp(t,m.to+.1,m.to+.25),k.armRel)}],
 ['조금만 앉음','depth/shallow',(m,k)=>k.each((f,t)=>k.squat(f,1-.62*(1-ramp(t,m.to-.12,m.to-.02))))],
 ['너무 깊이 앉음','depth/deep',(m,k)=>k.each((f,t)=>k.squat(f,1+.6*(1-ramp(t,m.to-.12,m.to-.02))))],
 ['상체를 세우고 앉음','chest/up',(m,k)=>k.each((f,t)=>{const a=mid(f.p,23,24),b=mid(f.p,11,12);k.lean(f,-.85*(1-ramp(t,m.to-.1,m.to))*Math.atan2((b[0]-a[0])*k.dir,a[1]-b[1])*R)})],
 ['앉은 자리에서 멈춤','pause/stop',(m,k)=>{const i=k.fr.findIndex(f=>f.t>=m.cr-1e-3),h=k.fr[i],n=6,dt=1/m.fps;k.fr.splice(i+1,0,...Array.from({length:n},(_,q)=>({...structuredClone(h),t:h.t+(q+1)*dt})));for(let q=i+n+1;q<k.fr.length;q++)k.fr[q].t+=n*dt;m.shift=n*dt}],
 ['중심이 앞으로 많이 쏠림','center/fwd:bad',(m,k)=>k.centre(30,19)],
 ['중심이 조금 앞으로 쏠림','center/fwd:mid',(m,k)=>k.centre(36,23)],
 ['중심이 조금 뒤에 남음','center/behind:mid',(m,k)=>k.centre(54,30)],
 ['중심이 뒤에 많이 남음','center/behind:bad',(m,k)=>k.centre(60,34)],
 ['위로만 뜀','angle/high',(m,k)=>k.centre(53,43)],
 ['바닥에 깔려서 나감','angle/low',(m,k)=>{const x0=k.at(k.fr.map(f=>f.p&&mid(f.p,23,24)),m.to)[0];let last=0;k.each((f,t)=>{if(t>m.to){if(t<m.la)last=1.1*(mid(f.p,23,24)[0]-x0)*k.dir;k.move(f,last,0)}})}],
 ['다리를 덜 펴고 뜀','push/bent',(m,k)=>k.each((f,t)=>{const c=ramp(t,m.to-.16,m.to-.1)*(1-ramp(t,m.to+.12,m.to+.2));if(c)both(f,a=>{const d=[0,1].map(s=>{const H=[...a[23+s]],q={0:[...H],1:[...a[25+s]]};spin(q,[0,1],a[27+s],24*c*k.dir);spin(q,[0],q[1],-48*c*k.dir);a[25+s][0]=q[1][0];a[25+s][1]=q[1][1];return [q[0][0]-H[0],q[0][1]-H[1]]});for(const i of [...UP,23,24]){a[i][0]+=(d[0][0]+d[1][0])/2;a[i][1]+=(d[0][1]+d[1][1])/2}})})],
 ['다리가 뒤에 남음','legs/behind',(m,k)=>k.each((f,t)=>k.legsBack(f,48*ramp(t,m.to+.12,m.to+.28)*(1-ramp(t,m.la+.05,m.la+.25))))],
 // the thighs come up level only as the body goes down on them: that is no bringing them forward
 ['다리가 뒤에 남았다가 닿으면서 앉음','legs/behind',(m,k)=>k.each((f,t)=>k.legsBack(f,48*ramp(t,m.to+.12,m.to+.28)*(1-ramp(t,m.la-.02,m.la+.03))))],
 ['팔이 먼저 내려옴','together/armsFirst',(m,k)=>{m.dt=-.2;later(m,k,t=>ramp(t,m.to+.05,m.to+.2),k.armAbs)}],
 ['팔이 늦게 내려옴','together/armsLate together/armsUp',(m,k)=>{m.dt=.17;later(m,k,t=>ramp(t,m.to+.05,m.to+.2),k.armAbs)}],
 ['접을 때 팔이 위에 남음','together/armsUp',(m,k)=>{const a0=k.at(k.armAbs,m.to+.12);k.each((f,t,i)=>[0,1].forEach(s=>{if(t>m.to+.12)k.swing(f,s,(a0[s]-k.armAbs[i][s])*.85)}))}],
 ['착지할 때 팔이 앞에 남음','together/armsUp:mid',(m,k)=>k.each((f,t,i)=>[0,1].forEach(s=>{const a=k.armAbs[i][s];if(t>m.to+.12&&a<55)k.swing(f,s,55-a)}))],
 ['몸이 안 접힘','fold/open',(m,k)=>k.each((f,t)=>{const a=mid(f.p,23,24),b=mid(f.p,11,12);k.lean(f,-.65*ramp(t,m.to+.15,m.to+.35)*Math.atan2((b[0]-a[0])*k.dir,a[1]-b[1])*R)})],
 // the chest is down on the thighs, but trunk and thighs together stay about level
 ['몸은 접었는데 상체가 높음','fold/high:mid !fold/open',(m,k)=>{const up=f=>{const a=mid(f.p,23,24),b=mid(f.p,11,12);return Math.atan2((b[0]-a[0])*k.dir,a[1]-b[1])*R},a=Math.max(...k.fr.filter(f=>f.p&&f.t>m.la-.08&&f.t<m.la+.09).map(up))-82;
   k.each((f,t)=>{const q=a*ramp(t,m.to+.15,m.to+.35);k.lean(f,-q);both(f,p=>[0,1].forEach(s=>spin(p,[25+s],p[23+s],-q*k.dir)))})}],
 ['발이 몸 밑에 떨어짐','reach/under',(m,k)=>k.each((f,t)=>k.legsBack(f,30*ramp(t,m.la-.2,m.la-.08)))],
 ['착지하고 뒤로 주저앉음','hand/touch',(m,k)=>k.each((f,t)=>{const c=ramp(t,m.la+.08,m.la+.2);if(!c)return;const h=mid(f.p,29,30),a=mid(f.p,23,24),dx=(h[0]-.28*m.BH*k.dir-a[0])*c,dy=(h[1]-.04*m.BH-a[1])*c;for(const i of [...UP,23,24]){f.p[i][0]+=dx;f.p[i][1]+=dy}})],
 ['착지 후 손을 뒤로 짚음','hand/touch',(m,k)=>k.each((f,t)=>{if(t<m.la+.12)return;const h=mid(f.p,29,30);for(const s of [0,1])for(const i of [15,17,19,21])f.p[i+s]=[h[0]-.3*m.BH*k.dir,h[1],.9]})],
 // no touch: hands out of the picture, which the model puts down by the feet but hardly believes in, and hands that swing past the feet
 ['착지 후 화면 밖으로 나간 손','!hand/touch',(m,k)=>k.each((f,t)=>{if(t<m.la+.05)return;const h=mid(f.p,29,30);for(const s of [0,1])for(const i of [15,17,19,21])f.p[i+s]=[h[0]-.2*m.BH*k.dir,h[1],.1]})],
 ['착지 후 발 옆을 스쳐 가는 손','!hand/touch',(m,k)=>k.each((f,t)=>{const c=ramp(t,m.la+.05,m.la+.3);if(!c||c===1)return;const h=mid(f.p,29,30);for(const s of [0,1])for(const i of [15,17,19,21])f.p[i+s]=[h[0]+(.3-.6*c)*m.BH*k.dir,h[1],.9]})],
];
const MB=[
 ['다리를 안 씀','legs/still',(m,k)=>k.each(f=>k.squat(f,.12))],
 ['팔이 다리보다 먼저 나감','order/arms',(m,k)=>{const old=structuredClone(k.fr);k.each((f,t)=>{const g=old.reduce((b,x)=>x.p&&Math.abs(x.t-(t-.25))<Math.abs(b.t-(t-.25))?x:b).p;
   both(f,a=>{const h0=mid(a,23,24);for(const s of [0,1])for(const j of [23,25])a[j+s]=[a[27+s][0]+g[j+s][0]-g[27+s][0],a[27+s][1]+g[j+s][1]-g[27+s][1],a[j+s][2]];const h=mid(a,23,24);for(const i of UP){a[i][0]+=h[0]-h0[0];a[i][1]+=h[1]-h0[1]}})})}],
 ['팔을 편 채로 던짐','over/straight',(m,k)=>k.each(f=>both(f,a=>[0,1].forEach(s=>{const u=Math.atan2(a[13+s][1]-a[11+s][1],a[13+s][0]-a[11+s][0]),w=Math.atan2(a[15+s][1]-a[13+s][1],a[15+s][0]-a[13+s][0]);let d=(u-w)*R;d-=360*Math.round(d/360);spin(a,[15,17,19,21].map(i=>i+s),a[13+s],d*.85)})))],
 ['고개를 숙임','head/down',(m,k)=>k.each((f,t)=>both(f,a=>spin(a,HEAD,mid(a,11,12),62*m.thr*ramp(t,m.rel-.3,m.rel-.1))))],
 ['너무 낮게 던짐','angle/low',(m,k)=>k.each(f=>both(f,a=>spin(a,ALL.filter(i=>i<27),mid(a,31,32),38*m.thr)))],
 ['너무 높게 던짐','angle/high',(m,k)=>k.each(f=>both(f,a=>spin(a,ALL.filter(i=>i<27),mid(a,31,32),-18*m.thr)))],
 ['몸을 덜 펴고 던짐','body/bent',(m,k)=>{k.each((f,t)=>{const c=ramp(t,m.kn,m.kn+.25);if(c)both(f,a=>{const d=[0,1].map(s=>{const H=[...a[23+s]],q={0:[...H],1:[...a[25+s]]};spin(q,[0,1],a[27+s],22*c*m.thr);spin(q,[0],q[1],-46*c*m.thr);a[25+s][0]=q[1][0];a[25+s][1]=q[1][1];return [q[0][0]-H[0],q[0][1]-H[1]]});for(const i of [...UP,23,24]){a[i][0]+=(d[0][0]+d[1][0])/2;a[i][1]+=(d[0][1]+d[1][1])/2}})})}],
 ['앞꿈치가 떨어짐','feet/lift',(m,k)=>k.each((f,t)=>{if(f.p&&t>m.rel-.25)for(const i of [27,28,29,30,31,32])f.p[i][1]-=.07*m.BH*ramp(t,m.rel-.25,m.rel-.18)})],
 ['던지고 바로 앞으로 걸어 나감','feet/after',(m,k)=>k.each((f,t)=>{if(f.p&&t>m.rel+.2)for(const i of [27,28,29,30,31,32]){f.p[i][0]+=m.thr*.35*m.BH*ramp(t,m.rel+.2,m.rel+.5);f.p[i][1]-=.08*m.BH*ramp(t,m.rel+.2,m.rel+.28)*(1-ramp(t,m.rel+.45,m.rel+.55))}})],
 ['발이 밀림','feet/slide',(m,k)=>k.each((f,t)=>{if(f.p)for(const q of f.p)q[0]+=m.thr*.2*m.BH*ramp(t,m.rel-.5,m.rel-.25)})],
];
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
  if(!fs.existsSync(vid))execFileSync('ffmpeg',['-loglevel','error','-y','-f','lavfi','-i',`color=c=gray:s=${Math.round(m.W/2)*2}x${Math.round(m.H/2)*2}:r=30:d=${dur}`,'-pix_fmt','yuv420p',vid]);
  const p=await (await b.newContext({serviceWorkers:'block',viewport:{width:1280,height:900}})).newPage();p.on('pageerror',e=>console.log('  page error:',e.stack.split('\n').slice(0,4).join(' ')));if(process.env.DEBUG)p.on('console',m=>/^(EDGES|PHASES)/.test(m.text())&&console.log('   ',m.text().slice(0,260)));
  await p.goto(`http://localhost:${srv.address().port}/#debug`);await p.waitForFunction(()=>/준비 완료/.test(document.getElementById('st').textContent),null,{timeout:120000});
  await p.click(`#evs button[data-ev="${m.ev}"]`);await p.setInputFiles('#file',vid);await p.waitForFunction(()=>!document.getElementById('go').disabled,null,{timeout:60000});
  return fr=>p.evaluate(([fr,e,f])=>window.__inject(fr,e,f).then(r=>({...r,missed:document.getElementById('stepN').textContent})),[fr.map(f=>({t:f.t,...(f.bad?{bad:1}:{}),p:f.p?f.p.map(q=>({x:q[0]/m.W,y:q[1]/m.H,z:0,visibility:q[2]})):null,w:f.w?f.w.map(q=>({x:q[0],y:q[1],z:q[2],visibility:q[3]})):null})),m.ev,m.fps]).catch(e=>({err:e.message.split('\n')[0].replace('page.evaluate: Error: ','')}));
}
let bad=0;const say=r=>r.err?r.err:r.coach.filter(c=>c.st!=='good').map(c=>`${c.id}/${c.why}${c.st==='mid'?'(조금)':''}`).join(' ')||'고칠 점 없음';
async function run(file,cases){
  const m=load(file),go=await open(m),out=[],r0=await go(m.fr),k=Object.fromEntries(r0.keys),pick=x=>!word||x.includes(word);
  const seg=m.fr.filter(f=>f.p).map(f=>Math.hypot(f.p[11][0]-f.p[23][0],f.p[11][1]-f.p[23][1])+Math.hypot(f.p[23][0]-f.p[25][0],f.p[23][1]-f.p[25][1])+Math.hypot(f.p[25][0]-f.p[27][0],f.p[25][1]-f.p[27][1])).sort((a,b)=>a-b);m.BH=seg[Math.floor(seg.length*.85)]/.78;
  Object.assign(m,{to:k['도약 순간'],la:k['착지'],cr:k['가장 낮은 자세 (밀기 직전)'],rel:k['공 놓는 순간'],kn:k['준비 (가장 낮은 자세)']});
  if(m.ev==='mb'){const a=m.fr.filter(f=>f.p),i=a.findIndex(f=>f.t>=m.rel-.01);m.thr=Math.sign(a[i].p[15][0]-a[Math.max(0,i-7)].p[15][0])||1}
  m.lean=r0.num?.look?.center?.v;m.launch=r0.num?.look?.angle?.v;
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
  for(const [name,want,fault] of cases){if(!pick(name))continue;m.dt=0;m.shift=0;const q=kit(m);fault(m,q);lift(q.fr,m.BH);const r=await go(q.fr),W=want.split(' '),said=w=>r.coach.some(c=>c.st!=='good'&&[`${c.id}/${c.why}`,`${c.id}/${c.why}:${c.st}`].includes(w)),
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
