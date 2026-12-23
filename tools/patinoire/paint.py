# Hockeyeur, étape 5 : couleurs du tissu. Chaque point connaît sa place sur le corps, donc les bandes suivent le vêtement.
import numpy as np,math,json
from PIL import Image,ImageFilter
from scipy.spatial import cKDTree
from scipy import ndimage as nd
d=np.load('/opt/w/posmap.npz');POS,NOR,ID,names,px=d['POS'],d['NOR'],d['ID'],d['names'],float(d['px']);N=POS.shape[0];B=np.load('/opt/w/bones.npz');H=lambda n:B[n]
nrm=lambda v:v/np.linalg.norm(v)
P0=H('pelvis');S3=nrm(H('neck_01')-P0);F3=nrm(np.cross(S3,[1,0,0]));F3=F3 if F3[1]<0 else -F3
HN=np.array([0,-math.sin(math.radians(13)),math.cos(math.radians(13))]);HP=P0-HN*.062;NECK=float((H('neck_01')-P0)@S3)
def col(h): return np.array([int(h[i:i+2],16) for i in(0,2,4)],'f4')
yy,xx=np.mgrid[0:N,0:N]
def scales(cell,seed,gap=.16,jit=.33):
    '''écailles de serpent : cellules irrégulières séparées par un filet'''
    r=np.random.default_rng(seed);c=cell*px;sy=c*.62;R=int(N/sy)+3;K=int(N/c)+3
    P=np.array([[(i+(j%2)*.5)*c,j*sy] for j in range(-1,R) for i in range(-1,K)]);P=P+r.uniform(-jit,jit,P.shape)*[c,sy]
    q=np.stack([xx.ravel()[::1],yy.ravel()*1.],1)[M.ravel()];dd,_=cKDTree(P*[1,1.25]).query(q*[1,1.25],k=2,workers=-1)
    o=np.zeros((N,N),'f4');o[M]=np.clip(((dd[:,1]-dd[:,0])/c-gap)/.10,0,1);return o
M=ID>0
fine=scales(.0125,3);big=scales(.0175,8,.14,.38)
X=POS[...,0];tt=(POS-P0)@S3;hem=(POS-HP)@HN;ff=(POS-P0)@F3
ss=lambda x,a,b:np.clip((x-a)/(b-a),0,1)
E=.0012
band=lambda x,a,b:ss(x,a-E,a+E)*(1-ss(x,b-E,b+E))
def along(a,b): dd=b-a;return ((POS-a)@dd)/(dd@dd)
sidex=X>0
def pick(f): return np.where(sidex,f('l'),f('r'))
nm=[tuple(n) for n in names];isj=np.zeros((N,N),bool);piece={}
for i,(o,n) in enumerate(nm): piece[(o,n)]=ID==i+1
jm=sum((v for (o,n),v in piece.items() if o=='maillot'),np.zeros((N,N),bool));pm=sum((v for (o,n),v in piece.items() if o=='culotte'),np.zeros((N,N),bool));sm=sum((v for (o,n),v in piece.items() if o=='bas'),np.zeros((N,N),bool))
slv=sum((v for (o,n),v in piece.items() if n.startswith('manche')),np.zeros((N,N),bool))
ua=pick(lambda q:along(H('upperarm_'+q),H('lowerarm_'+q)));fa=pick(lambda q:along(H('lowerarm_'+q),H('hand_'+q)))
def bis(q):
    a,b,c=H('upperarm_'+q),H('lowerarm_'+q),H('hand_'+q);return (POS-b)@nrm(nrm(b-a)+nrm(c-b))
bs=pick(bis);La=np.linalg.norm(H('hand_l')-H('lowerarm_l'))
arm=slv|((np.abs(X)>.2)&jm&(tt>.12))
th=pick(lambda q:along(H('thigh_'+q),H('calf_'+q)));ca=pick(lambda q:along(H('calf_'+q),H('foot_'+q)))
ao=np.asarray(Image.open('/opt/w/out/ao.png').convert('L').resize((N,N),3)).astype('f4')[::-1]/255
ao=np.where(M,ao,1);ao=nd.gaussian_filter(ao,1.5)
rn=np.linalg.norm(POS-H('neck_01'),axis=-1)
def mix(c,m,k): return c*(1-m[...,None])+k*m[...,None]
def scaled(base,sc,pat): return mix(np.broadcast_to(base,(N,N,3)).astype('f4'),pat,sc)
logo=Image.open('/opt/w/tex/logo.png')
def paste(c,im,cx,cy,w,front=True):
    '''image projetée sur la poitrine (x, hauteur le long du buste)'''
    a=np.asarray(im).astype('f4');h=w*a.shape[0]/a.shape[1];u=(X-cx)/w+.5 if front else (cx-X)/w+.5;v=.5-(tt-cy)/h
    m=jm&~slv&((ff>.03) if front else (ff<0))&(u>0)&(u<1)&(v>0)&(v<1);uu=u[m]*(a.shape[1]-1);vv=v[m]*(a.shape[0]-1)
    s=np.stack([nd.map_coordinates(a[...,k],[vv,uu],order=1) for k in range(4)],1);al=s[:,3:]/255;c[m]=c[m]*(1-al)+s[:,:3]*al
def make(team):
    home=team=='home'
    if home: main,soft,sec,trim,dark,pa,pas=map(col,('10254d','1b3a6d','f2610f','f4f5f7','0b1730','0f2145','19345f'))
    else: main,soft,sec,trim,dark,pa,pas=map(col,('f1f2f4','dfe2e7','16181d','16181d','16181d','1b1d23','24272f'))
    c=np.zeros((N,N,3),'f4')
    # maillot
    J=scaled(main,soft,fine*.75)
    slope=NECK-.050-.34*np.maximum(0,np.abs(X)-.055)-.5*np.maximum(0,np.abs(X)-.17)-.02*(ff<0)
    sl2=np.minimum(tt-slope,np.where(arm&(np.abs(X)>.15),-.058-bs,9));shoulder=ss(sl2,-E,E);yoke=scaled(col('150c0a') if home else dark,sec if home else col('23262d'),big)
    J=J*(1-shoulder[...,None])+yoke*shoulder[...,None]
    J=mix(J,1-ss(np.abs(sl2),.0045,.006),sec)
    # col en V
    v=(NECK-.012-tt)-1.5*np.abs(X);col_=(ff>0)*(~slv)*ss(-(v-(-.0)),-1,-.0)
    vin=(tt>NECK-.085+1.25*np.abs(X))&(ff>.02)&(~slv)&(np.abs(X)<.09);ved=(np.abs(tt-(NECK-.085+1.25*np.abs(X)))<.0125)&(ff>.02)&(~slv)&(np.abs(X)<.09)
    J=mix(J,vin*1.,dark);J=mix(J,ved*1.,sec)
    # manches : bande orange puis blanche ; bas du maillot : bandes sur les côtés seulement
    m=arm*(bs>0)
    J=mix(J,m*band(bs,.030,.062),sec);J=mix(J,m*band(bs,.074,.106),trim if home else col('8d939e'))
    ang=np.abs(np.arctan2(X,np.where(ff>-.03,1,-1)*np.maximum(.02,np.abs(ff+.03))))
    sd=(~arm)*ss(np.abs(X),.112,.115) if home else (~arm)*1.
    J=mix(J,sd*band(hem,.022,.044),sec);J=mix(J,sd*band(hem,.044,.060),trim if home else col('8d939e'));J=mix(J,sd*band(hem,.060,.082),sec)
    c[jm]=J[jm]
    if home: paste(c,logo,0,.262,.212)
    # culotte : bande latérale
    out=np.abs(X)-pick(lambda q:(H('thigh_'+q)+(H('calf_'+q)-H('thigh_'+q))*np.clip(th,0,1)[...,None])[...,0]*(1 if q=='l' else -1))
    fz=pick(lambda q:(POS-(H('thigh_'+q)+(H('calf_'+q)-H('thigh_'+q))*np.clip(th,0,1.2)[...,None]))@nrm(np.array([0,-.72,.69])))
    K=scaled(pa,pas,fine*.7);s=(out>.02)
    K=mix(K,s*band(fz,-.026,.026),sec if home else col('8d939e'));K=mix(K,s*band(fz,-.008,.008),trim if home else col('f1f2f4'));c[pm]=K[pm]
    # bas : large bandeau à écailles, ruban transparent au-dessus et en dessous
    G=scaled(dark if home else col('f1f2f4'),dark if home else col('e8eaee'),fine)
    if home:
        bd=band(ca,.30,.74);G=mix(G,bd,col('f2610f'));G=mix(G,band(ca,.32,.72)*(1-big)*.0+band(ca,.325,.715)*(1-big),col('160c08'))
    else:
        G=mix(G,band(ca,.32,.62),dark);G=mix(G,band(ca,.40,.54),col('8d939e'))
    rng=np.random.default_rng(1);nz=nd.gaussian_filter(rng.random((N,N)),(1.2,9));nz=(nz-nz.min())/np.ptp(nz)
    tp=np.maximum(band(ca,.20,.265),band(ca,.80,.90));G=mix(G,tp*(.16+.5*(nz>.56)),col('b9c0c9'))
    c[sm]=G[sm]
    # trame, usure légère, ombres dans les plis
    c*=(1+.05*(nz[...,None]-.5));c*=(.50+.50*ao**1.25)[...,None]
    # débord des pièces : pas de liseré noir aux coutures
    idx=nd.distance_transform_edt(~M,return_distances=False,return_indices=True);c=c[idx[0],idx[1]]
    im=Image.fromarray(c[::-1].clip(0,255).astype('u1'));im.save(f'/opt/w/out/tissu_{team}.png');im.save(f'/opt/w/out/tissu_{team}.webp',quality=86,method=6);return im
for t in('home','away'): make(t)
k=piece[('maillot','dos')];q=np.argwhere(k&(np.abs(X)<.004)&(np.abs(tt-.30)<.004)).mean(0);q2=np.argwhere(k&(np.abs(X)<.004)&(np.abs(tt-.20)<.004)).mean(0);print('dos',q,q2,'px/m',px)
k=piece[('maillot','devant')];q3=np.argwhere(k&(np.abs(X)<.004)&(np.abs(tt-.215)<.004)).mean(0);q4=np.argwhere(k&(np.abs(X)<.004)&(np.abs(tt-.12)<.004)).mean(0);print('devant',q3,q4)
json.dump(dict(size=N,pxPerM=px,dos=[float(q[1]),float(N-q[0])],dos2=[float(q2[1]),float(N-q2[0])],devant=[float(q3[1]),float(N-q3[0])]),open('/opt/w/out/tissu.json','w'))
