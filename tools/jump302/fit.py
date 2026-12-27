"""3 of 4. One smooth movement of the standard body that agrees with the picture, the floor and gravity at the same time.
Unknown at every 1/60 s: seven angles and the hip's place. Asked for: the angles the picture shows, toes held at the
start line until they leave, a free fall of the body's centre in the air, heels held at 302 cm after the landing."""
import os, sys, numpy as np
from scipy.optimize import least_squares
from scipy.sparse import lil_matrix
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import motion as m, solve as s
DT=1/60;T0,T1=2.86,5.36
t=np.arange(T0,T1+1e-9,DT);n=len(t)
K=['trunk','head','uarm','farm','thigh','shin','foot']
D2R=np.pi/180
X=np.zeros((n,9))
for i,x in enumerate(t):
    a=s.pose(x)
    # the shoe's line (heel to tip) -> pitch of its rear part
    phi=a['foot']
    if phi<0:
        h,b,tp=s.foot(phi);v=b-h;a['foot']=np.unwrap([phi,np.arctan2(v[1],v[0])])[1]
    X[i,:7]=[a[k] for k in K];X[i,7:]=s.root(x)
for j in range(7):X[:,j]=np.unwrap(X[:,j])
M=X[:,:7].copy()
st=t<=s.TOFF;ld=t>=s.TTD;air=~st&~ld
print('frames',n,'stance',st.sum(),'air',air.sum(),'landed',ld.sum())
U=lambda a:np.stack([np.cos(a),np.sin(a)],-1)
def R(a,x,y):c,sn=np.cos(a),np.sin(a);return np.stack([x*c-y*sn,x*sn+y*c],-1)
# how far the toes bend at the ball: flat on the floor while the heel is up, easing off in the air
sair=np.clip((t-s.TOFF)/.08,0,1);bendmax=np.where(st,48*D2R,48*D2R*(1-sair)+8*D2R*sair)
def fk(X):
    tr,hd,ua,fa,th,sh,ft=X[:,:7].T;H=X[:,7:9];J={'hip':H}
    J['neck']=H+s.B['trunk']*U(tr)
    e=((ua-tr+np.pi)%(2*np.pi)-np.pi)/D2R;J['lift']=.045*np.clip((110-np.sqrt(e*e+25))/90,0,1)
    J['sho']=J['neck']+J['lift'][:,None]*U(tr);J['head']=J['neck']+s.B['neck']*U(hd)
    J['elb']=J['sho']+s.B['ua']*U(ua);J['wri']=J['elb']+s.B['fa']*U(fa)
    J['kne']=H+s.B['th']*U(th);J['ank']=J['kne']+s.B['sh']*U(sh)
    J['hee']=J['ank']+R(ft,-s.HEEL,-s.ANK);J['bal']=J['ank']+R(ft,s.BALL,-s.ANK)
    b=np.minimum(bendmax,np.maximum(0,-ft));J['bend']=b
    J['toe']=J['bal']+(s.TIP-s.BALL)*U(ft+b);return J
f=lambda a,b,k:a*(1-k)+b*k
def com(J):
    hand=J['wri']+(.08/s.B['fa'])*(J['wri']-J['elb'])
    return .081*J['head']+.497*f(J['hip'],J['neck'],.5)+2*(.028*f(J['sho'],J['elb'],.436)+.016*f(J['elb'],J['wri'],.43)+.006*hand+.100*f(J['hip'],J['kne'],.433)+.0465*f(J['kne'],J['ank'],.433)+.0145*(J['hee']+J['toe'])/2)
SIG=np.array([3.5,10,6,8,4,4.5,5])*D2R
quick=((t>4.0)&(t<5.05))
SA=np.where(quick[:,None],np.array([120,120,420,420,220,330,700.]),np.array([40,40,80,80,60,60,60.]))
Hv=np.stack([np.interp(t,m.T,m.Q['hip'][:,0]),np.interp(t,m.T,m.Q['hip'][:,1])],1)
def smin(*v):                                      # soft minimum of heights, so that the floor's pull has a slope everywhere
    v=np.stack(v);k=400;return -np.log(np.exp(-k*v).sum(0))/k+np.log(1)/k
def res(z,parts=False):
    X=z.reshape(n,9);J=fk(X);c=com(J);out=[]
    out.append(((X[:,:7]-M)/SIG))
    acc=(X[2:,:7]-2*X[1:-1,:7]+X[:-2,:7])/DT**2;out.append(np.vstack([np.zeros(7),acc/SA[1:-1],np.zeros(7)]))
    a=(c[2:]-2*c[1:-1]+c[:-2])/DT**2;a=np.vstack([a[:1],a,a[-1:]])
    fly=air.copy();fly[1:]&=air[:-1];fly[:-1]&=air[1:]
    out.append(np.where(fly[:,None],(a-np.array([0,-s.G]))/.25,0))
    j=np.vstack([a[1:]-a[:-1],[[0,0]]])/DT
    both=np.append(~fly[1:]&~fly[:-1],False);out.append(np.where(both[:,None],j/np.where(quick,900,150)[:,None],0))
    low=smin(J['hee'][:,1],J['bal'][:,1],J['toe'][:,1])
    out.append(np.where(st[:,None],np.stack([(J['toe'][:,0]-s.XTOE)/.002,low/.002],1),0))
    out.append(np.where(ld[:,None],np.stack([(J['hee'][:,0]-s.XHEEL)/.002,low/.002],1),0))
    out.append(np.where(air,np.minimum(0,low-.004)/.004,0)[:,None])
    out.append((X[:,7:9]-Hv)/.09)
    # heels and toes only ever reach the floor from above; the knee does not bend backwards
    out.append((np.minimum(0,(X[:,4]-X[:,5])-3*D2R)/(1*D2R))[:,None])
    if parts:return J,c,a,low
    return np.hstack(out).ravel()
r0=res(X.ravel());nr=len(r0)//n
sp=lil_matrix((n*nr,n*9),dtype=int)
for i in range(n):
    for k in range(max(0,i-2),min(n,i+3)):sp[i*nr:(i+1)*nr,k*9:(k+1)*9]=1
sol=least_squares(res,X.ravel(),jac_sparsity=sp.tocsr(),method='trf',x_scale='jac',tr_solver='lsmr',max_nfev=60,verbose=0)
Z=sol.x.reshape(n,9);J,c,a,low=res(sol.x,True)
print('cost %.1f -> %.1f'%(.5*(r0**2).sum(),sol.cost),sol.nfev,'looks')
print('angles moved (deg, rms / most):',{k:(round(float(np.sqrt(np.mean((Z[:,j]-M[:,j])**2))/D2R),1),round(float(np.abs(Z[:,j]-M[:,j]).max()/D2R),1)) for j,k in enumerate(K)})
iv=np.where(air)[0];v=(c[iv[1]]-c[iv[0]])/DT
print('leaves at %.2f forward %.2f up; heel lands at %.3f; toe tip stands at %.3f'%(v[0],v[1],J['hee'][np.argmax(ld)][0],J['toe'][0][0]))
print('centre of the body: highest %.2f m'%c[:,1].max(),'floor: lowest point in the air %.3f'%low[air].min(),'on the floor within %.3f'%np.abs(low[~air]).max())
