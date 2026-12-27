"""2 of 4. Puts the angles on the standard body: toes on the floor, a true parabola in the air, heel at 302 cm."""
import os, sys, numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import motion as m
A=m.A
B=dict(trunk=.50,neck=.19,ua=.29,fa=.26,th=.44,sh=.42)
ANK=.088;HEEL=.070;BALL=.125;TIP=.200          # the shoe: ankle above the sole, heel behind it, ball and toe tip ahead of it
G=9.81
TOFF,TTD=4.425,4.955                            # toes leave, heel touches (read off the frames)
XTOE,XHEEL=-.045,3.02
u=lambda a:np.array([np.cos(a),np.sin(a)])
def lift(tr,ua):                                # raising the arm carries the shoulder up with it
    e=np.degrees((ua-tr+np.pi)%(2*np.pi)-np.pi) # 0 = along the trunk (overhead), 180 = hanging
    return .045*np.clip((110-abs(e))/90,0,1)
def pose(t):
    a={k:float(A[k](t)) for k in A}
    # never past what a neck and an elbow can do
    r=(a['head']-a['trunk']+np.pi)%(2*np.pi)-np.pi;a['head']=a['trunk']+np.clip(r,np.radians(-48),np.radians(30))
    fl=(a['farm']-a['uarm']+np.pi)%(2*np.pi)-np.pi;a['farm']=a['uarm']+np.clip(fl,np.radians(-6),np.radians(150))
    kn=(a['thigh']-a['shin']+np.pi)%(2*np.pi)-np.pi;a['shin']=a['thigh']-np.clip(kn,np.radians(3),np.radians(150))
    return a
def foot(phi):
    """pitch of the heel->tip line (rad, <0 heel up) -> offsets from the ankle: heel, ball, tip. The toes bend at the ball."""
    if phi>=0:
        r=lambda x,y:np.array([x*np.cos(phi)-y*np.sin(phi),x*np.sin(phi)+y*np.cos(phi)])
        return r(-HEEL,-ANK),r(BALL,-ANK),r(TIP,-ANK)
    tl=TIP-BALL;hl=BALL+HEEL
    # rear foot at pr, toes at pr+bend, so that the whole line has the pitch phi
    lo,hi=phi-1.2,phi
    def line(pr):
        b=min(np.radians(48),-pr)               # toes stay flat until they cannot bend further
        h=-u(pr)*hl;tp=u(pr+b)*tl
        v=tp-h;return np.arctan2(v[1],v[0]),b
    for _ in range(50):
        mid=(lo+hi)/2
        if line(mid)[0]<phi:lo=mid
        else:hi=mid
    pr=(lo+hi)/2;b=line(pr)[1]
    c,s=np.cos(pr),np.sin(pr);r=lambda x,y:np.array([x*c-y*s,x*s+y*c])
    ball=r(BALL,-ANK);return r(-HEEL,-ANK),ball,ball+u(pr+b)*tl
def chain(t,air=False):
    a=pose(t);J={}
    H=np.zeros(2);J['hip']=H
    J['neck']=H+B['trunk']*u(a['trunk']);J['sho']=J['neck']+lift(a['trunk'],a['uarm'])*u(a['trunk'])
    J['head']=J['neck']+B['neck']*u(a['head'])
    J['elb']=J['sho']+B['ua']*u(a['uarm']);J['wri']=J['elb']+B['fa']*u(a['farm'])
    J['kne']=H+B['th']*u(a['thigh']);J['ank']=J['kne']+B['sh']*u(a['shin'])
    h,b,tp=foot(a['foot'] if not air else a['foot'])
    J['hee']=J['ank']+h;J['bal']=J['ank']+b;J['toe']=J['ank']+tp
    return J,a
def com(J):
    f=lambda p,q,k:J[p]*(1-k)+J[q]*k
    hand=J['wri']+.08*(J['wri']-J['elb'])/B['fa']
    return .081*J['head']+.497*f('hip','neck',.5)+2*(.028*f('sho','elb',.436)+.016*f('elb','wri',.43)+.006*hand+.100*f('hip','kne',.433)+.0465*f('kne','ank',.433)+.0145*(J['hee']+J['toe'])/2)
def stand(t,side):
    """root when the feet are on the floor: toe tip at the line (side 0) or heel at the mark (side 1)"""
    J,a=chain(t)
    k='toe' if side==0 else 'hee'
    low=min(J['hee'][1],J['bal'][1],J['toe'][1])
    x=(XTOE if side==0 else XHEEL)-J[k][0]
    return np.array([x,-low])
Jo,_=chain(TOFF);Ro=stand(TOFF,0);Co=com(Jo)+Ro
Jl,_=chain(TTD);Rl=stand(TTD,1);Cl=com(Jl)+Rl
Tf=TTD-TOFF;vx=(Cl[0]-Co[0])/Tf;vy=(Cl[1]-Co[1]+.5*G*Tf**2)/Tf
def root(t):
    if t<=TOFF:return stand(t,0)
    if t>=TTD:return stand(t,1)
    s=t-TOFF;c=Co+np.array([vx*s,vy*s-.5*G*s*s]);J,_=chain(t);return c-com(J)
if __name__=='__main__':
    print('flight %.3f s, leaves at %.2f m/s forward, %.2f up (%.0f deg), centre %.2f -> %.2f m high, %.2f m travelled'%(Tf,vx,vy,np.degrees(np.arctan2(vy,vx)),Co[1],Cl[1],Cl[0]-Co[0]))
    for t in np.arange(4.25,5.12,1/30):
        J,a=chain(t);R=root(t);c=com(J)+R
        R0=root(t-1/120);J0,_=chain(t-1/120);c0=com(J0)+R0
        print('%.3f hip %.2f %.2f  com %.2f %.2f  v %.2f %.2f  toe %.2f %.2f heel %.2f %.2f'%(t,*R,*c,*((c-c0)*120),*(J['toe']+R),*(J['hee']+R)))
