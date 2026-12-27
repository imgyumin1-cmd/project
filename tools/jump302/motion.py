"""1 of 4. The real 302 cm jump as angles of a standard body, seen from the side.
In: joints.json, the near-side joints the site's own analysis found in the operator's clip (px of a 1464 px wide
picture), put right by eye below where the arms and the lower legs move too fast for it. Every angle becomes a
smooth curve through what the picture shows. solve.py uses it; run export.py to make jump302.js again."""
import json, os, numpy as np
from scipy.interpolate import make_smoothing_spline
HERE=os.path.dirname(os.path.abspath(__file__))
d=json.load(open(HERE+'/joints.json'))
F0,F1=16,94
P={k:np.array(v) for k,v in d['P'].items()}
T=np.array(d['T'])                        # the second of the picture that was on show
# read off the frames by eye (px of the 1464 px picture)
E={
 58:dict(elb=(293,567),wri=(245,542)),
 59:dict(elb=(306,612),wri=(225,635),kne=(343,707)),
 60:dict(sho=(408,582),elb=(354,644),wri=(340,710),toe=(268,802),hee=(203,767),ank=(262,755),kne=(362,710)),
 61:dict(sho=(430,568),elb=(434,650),wri=(452,722),toe=(265,803),hee=(208,763),ank=(262,755),kne=(363,710),ear=(507,553)),
 62:dict(sho=(462,556),elb=(501,618),wri=(558,692),toe=(267,806),hee=(211,763),ank=(268,757),kne=(364,715),ear=(525,530)),
 63:dict(sho=(503,541),elb=(574,573),wri=(652,602),toe=(267,806),hee=(211,760),ank=(262,755),ear=(545,503)),
 64:dict(sho=(549,514),elb=(626,516),wri=(703,506),toe=(262,804),hee=(217,753),ank=(266,744),kne=(375,680)),
 65:dict(sho=(586,490),elb=(664,474),wri=(742,441),toe=(264,808),hee=(237,738),ank=(278,729)),
 66:dict(sho=(624,467),toe=(263,781),hee=(266,689),ank=(309,691),kne=(406,630)),
 67:dict(sho=(653,449),toe=(262,700),hee=(315,618),ank=(347,648),kne=(455,627)),
 68:dict(toe=(306,644),hee=(372,574),ank=(376,608),kne=(490,624)),
 69:dict(toe=(359,574),hee=(447,537),ank=(443,573),kne=(530,626)),
 70:dict(toe=(437,537),hee=(530,522),ank=(512,562),kne=(567,630)),
 71:dict(sho=(776,421),toe=(507,533),hee=(593,522),ank=(571,565),kne=(612,634)),
 72:dict(toe=(554,552),hee=(638,530),ank=(616,573),kne=(671,636)),
 73:dict(toe=(587,596),hee=(639,548),ank=(659,597),kne=(728,634),wri=(980,456)),
 74:dict(toe=(661,685),hee=(635,611),ank=(684,622),kne=(781,633)),
 75:dict(sho=(912,465),toe=(744,737),hee=(707,670),ank=(742,672),kne=(836,631)),
 76:dict(sho=(947,489),toe=(852,763),hee=(763,720),ank=(816,707),kne=(878,626)),
 77:dict(sho=(979,518),toe=(961,765),hee=(868,754),ank=(894,720),kne=(914,621)),
 78:dict(sho=(1010,550),elb=(1050,619),wri=(1110,675),toe=(1040,754),hee=(947,772),ank=(975,727),kne=(958,626)),
 79:dict(sho=(1036,592),elb=(1072,657),wri=(1134,706),toe=(1112,741),hee=(1050,778),ank=(1053,738),kne=(998,647)),
 80:dict(sho=(1064,624),elb=(1095,687),wri=(1148,733),toe=(1187,743),hee=(1120,785),ank=(1114,745),kne=(1037,675)),
 81:dict(sho=(1095,652),elb=(1131,716),wri=(1177,763),toe=(1212,770),hee=(1147,804),ank=(1141,762),kne=(1071,700)),
 82:dict(sho=(1124,683),elb=(1166,728),wri=(1202,780),toe=(1244,803),hee=(1163,808),ank=(1172,778),kne=(1108,712)),
 83:dict(sho=(1147,682),elb=(1212,720),wri=(1238,772),toe=(1250,813),hee=(1167,809),ank=(1176,779),kne=(1156,709)),
 84:dict(sho=(1173,675),elb=(1245,717),wri=(1262,772),toe=(1249,814),hee=(1166,811),ank=(1176,779),kne=(1174,700)),
 85:dict(sho=(1190,667),elb=(1266,708),wri=(1290,760),toe=(1249,814),hee=(1167,810),ank=(1179,777),kne=(1184,694)),
 86:dict(sho=(1192,653),elb=(1256,676),wri=(1298,716),toe=(1249,813),hee=(1167,809),ank=(1184,777),kne=(1196,688)),
 87:dict(toe=(1248,812),hee=(1168,808),ank=(1186,779),elb=(1268,659),wri=(1319,681)),
}
for i,o in E.items():
    for k,v in o.items():P[k][i]=v
PX=2.904                                  # px per cm along the mat: 302 cm from the start line (x 290) to the heel mark (x 1167)
X0=290.;Y0=811.                           # start line, floor
M=lambda k:np.stack([(P[k][:,0]-X0)/PX/100,(Y0-P[k][:,1])/PX/100],1)     # metres, y up
Q={k:M(k) for k in P}
def ang(a,b):v=Q[b]-Q[a];return np.unwrap(np.arctan2(v[:,1],v[:,0]))
idx=np.arange(F0,F1);t=T[idx]
A={}
raw={}
def smooth(name,a,lam,w=None):
    a=np.unwrap(a[idx]);raw[name]=a
    s=make_smoothing_spline(t,a,w=w,lam=lam);A[name]=s
# how much a frame counts: little while standing (slow, so smooth it well), much in the swing and the flight
hand=np.array([.25 if t0<3.75 else 1. if t0<4.05 else 3. if t0<5.02 else 1. for t0 in t])
smooth('trunk',ang('hip','sho'),2.0e-5,hand)
smooth('uarm',ang('sho','elb'),0.8e-5,hand)
smooth('farm',ang('elb','wri'),0.8e-5,hand)
smooth('thigh',ang('hip','kne'),1.2e-5,hand)
smooth('shin',ang('kne','ank'),0.8e-5,hand)
# the head from the top of the trunk (the shoulder point moves with the arm)
top=Q['hip']+.50*np.stack([np.cos(ang('hip','sho')),np.sin(ang('hip','sho'))],1)
hv=Q['ear']-top;head=np.unwrap(np.arctan2(hv[:,1],hv[:,0]))
smooth('head',head,2.0e-4,hand)
# the shoe: standing flat, up on the toes, trailing, reaching with the heel. Its angle is the line heel -> toe tip.
foot=ang('hee','toe').copy()
for i in range(F0,58):foot[i]=0.          # standing: flat (the analysis puts the heel at the ankle)
for i,v in {56:-.02,57:-.05,58:-.10,59:-.22,74:np.radians(-98)}.items():foot[i]=v
for i in range(84,F1):foot[i]=0.          # landed: the whole shoe is down
smooth('foot',foot,0.5e-5,hand)
if __name__=='__main__':
    print('smoothing leaves (rad):',{k:round(float(np.sqrt(np.mean((A[k](t)-raw[k])**2))),3) for k in raw})
