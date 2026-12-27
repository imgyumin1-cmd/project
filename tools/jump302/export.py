"""4 of 4. Writes jump302.js: the movement as a small table the page can read.
   python3 tools/jump302/export.py        (needs numpy and scipy; about 10 s)"""
import json, os, sys, numpy as np
from scipy.interpolate import PchipInterpolator
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
import fit
t,Z,c,bend,lift=fit.t,fit.Z,fit.c,fit.J['bend'],fit.J['lift']
# how far out from the middle (m): not visible from the side, set the way two feet and two arms move in this jump
tk=[2.86,3.4,3.85,4.10,4.25,4.40,4.50,4.62,4.75,4.88,4.95,5.08,5.36]
wide=dict(
 kne=[.100,.100,.105,.135,.135,.110,.100,.098,.105,.150,.165,.190,.165],
 foo=[.115,.115,.115,.115,.115,.115,.100,.092,.098,.120,.130,.130,.130],
 elb=[.215,.235,.250,.245,.255,.215,.185,.190,.205,.235,.255,.235,.200],
 wri=[.150,.225,.235,.215,.265,.175,.140,.150,.185,.235,.250,.205,.150])
w={k:PchipInterpolator(tk,v)(t) for k,v in wide.items()}
# knots: few while standing, every picture of a sixtieth in the swing and the flight
keep=[i for i in range(len(t)) if (t[i]<3.72 and i%6==0) or (3.72<=t[i]<4.0 and i%3==0) or (4.0<=t[i]<=5.06) or (t[i]>5.06 and i%3==0) or i==len(t)-1]
rows=[]
for i in keep:
    rows.append([round(float(t[i]-t[0]),4)]+[round(float(x),3) for x in Z[i,:7]]+[round(float(x),4) for x in Z[i,7:9]]+[round(float(bend[i]),2),round(float(lift[i]),3)]+[round(float(x),4) for x in c[i]]+[round(float(w[k][i]),3) for k in ('kne','foo','elb','wri')])
js='''// The 302 cm jump, frame by frame, as the angles of one standard body (made with the operator's own clip:
// the joints the site's analysis found, a true free fall of the body's centre in the air, the heels held at 302 cm).
// [second, trunk, head, upper arm, forearm, thigh, shin, foot (radians, 0 = forwards, up is positive), hip x, y,
//  bend of the toes, lift of the shoulder, centre of the body x, y, half widths: knees, feet, elbows, wrists] (metres)
export const JUMP=%s;
export const TOE_OFF=%.3f,HEEL_DOWN=%.3f,CM=302,END=JUMP[JUMP.length-1][0];

// the joints of the standard body at a moment of the jump: x forwards, y up, z to the athlete's right (metres)
const L={trunk:.50,neck:.19,ua:.29,fa:.26,th:.44,sh:.42,ankle:.088,heel:.070,ball:.125,tip:.200,hip:.095,sho:.185};
export function rowAt(t){
  const n=JUMP.length;t=Math.min(Math.max(t,0),END);
  let i=1;while(i<n-2&&JUMP[i][0]<=t)i++;i--;                       // JUMP[i][0] <= t
  const a=JUMP[Math.max(0,i-1)],b=JUMP[i],c=JUMP[i+1],d=JUMP[Math.min(n-1,i+2)],h=c[0]-b[0],u=(t-b[0])/h,u2=u*u,u3=u2*u;
  const out=[t];
  for(let k=1;k<b.length;k++){
    const m0=(c[k]-a[k])/((c[0]-a[0])||1)*h,m1=(d[k]-b[k])/((d[0]-b[0])||1)*h;
    out.push((2*u3-3*u2+1)*b[k]+(u3-2*u2+u)*m0+(3*u2-2*u3)*c[k]+(u3-u2)*m1);
  }
  return out;
}
export function poseAt(t){
  const [,tr,hd,ua,fa,th,sh,ft,hx,hy,bend,lift,cx,cy,wk,wf,we,ww]=rowAt(t);
  const go=(p,a,l)=>[p[0]+Math.cos(a)*l,p[1]+Math.sin(a)*l],z=(p,w)=>[p[0],p[1],w];
  const rot=(x,y)=>[an[0]+x*Math.cos(ft)-y*Math.sin(ft),an[1]+x*Math.sin(ft)+y*Math.cos(ft)];
  const root=[hx,hy],neck=go(root,tr,L.trunk),s=go(neck,tr,lift),head=go(neck,hd,L.neck),el=go(s,ua,L.ua),wr=go(el,fa,L.fa),kn=go(root,th,L.th),an=go(kn,sh,L.sh);
  const he=rot(-L.heel,-L.ankle),ba=rot(L.ball,-L.ankle),to=go(ba,ft+bend,L.tip-L.ball);
  const J={root:z(root,0),neck:z(neck,0),head:z(head,0),com:[cx,cy,0],sole:[Math.cos(ft),Math.sin(ft),0],toes:bend};
  for(const [q,k] of [['R',1],['L',-1]]){
    J[q+'hip']=z(root,k*L.hip);J[q+'sh']=z(s,k*L.sho);J[q+'el']=z(el,k*we);J[q+'wr']=z(wr,k*ww);
    J[q+'kn']=z(kn,k*wk);J[q+'an']=z(an,k*wf);J[q+'he']=z(he,k*wf);J[q+'to']=z(to,k*wf);
  }
  return J;
}
'''%(json.dumps(rows,separators=(',',':')).replace('0.','.').replace('],[','],\n['),4.425-t[0],4.955-t[0])
js=js.replace('-0.','-.')
out=sys.argv[1] if len(sys.argv)>1 else os.path.join(HERE,'../../jump302.js')
open(out,'w').write(js)
print(len(rows),'rows',len(js),'bytes; clip second 0 =',t[0])
