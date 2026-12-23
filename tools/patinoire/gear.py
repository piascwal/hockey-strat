# Hockeyeur, étape 3 : tête, casque, grille, cheveux, gants, patins, crosse. Pièces rigides, chacune dans son repère :
# x devant, y à gauche, z en haut (Blender). Origines : base du crâne, prise de crosse, cheville.
from common import *
import bmesh,numpy as np
from mathutils import noise
bpy.ops.wm.open_mainfile(filepath='/opt/w/p2.blend')
C=bpy.context.scene.collection
def act(o): bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
def bake_mods(o):
    act(o)
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
lin=lambda h:tuple((int(h[i:i+2],16)/255)**2.2 for i in(0,2,4))
MATS={}
def mat(n,col,rough=.5,metal=0.):
    '''noms = rôles : la couleur de chaque équipe est appliquée à la cuisson'''
    if n in MATS: return MATS[n]
    m=bpy.data.materials.new(n);m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF'];b.inputs[0].default_value=lin(col)+(1,);b.inputs['Roughness'].default_value=rough;b.inputs['Metallic'].default_value=metal;MATS[n]=m;return m
def obj(n,v,f,m,sm=True):
    me=bpy.data.meshes.new(n);me.from_pydata(v,[],f);me.materials.append(m);o=bpy.data.objects.new(n,me);C.objects.link(o)
    if sm: me.shade_smooth()
    return o
def join(n,l):
    act(l[0])
    for o in l: o.select_set(True)
    bpy.ops.object.join();l[0].name=n;l[0].data.name=n;return l[0]
def grid(n,nu,nv,f,m,closed=False,thick=0,cap=False):
    v=[f(i/nu,j/nv) for j in range(nv+1) for i in range(nu if closed else nu+1)];w=nu if closed else nu+1
    F=[(j*w+i,j*w+(i+1)%w,(j+1)*w+(i+1)%w,(j+1)*w+i) for j in range(nv) for i in range(nu)]
    if cap: F+=[tuple(range(w))[::-1],tuple(nv*w+i for i in range(w))]
    o=obj(n,v,F,m)
    if thick: s=o.modifiers.new('s','SOLIDIFY');s.thickness=thick;s.offset=-1;bake_mods(o)
    return o
sg=lambda a,p:math.copysign(abs(a)**p,a)
def pillow(c,r,m,R=None,p=.55,nu=14,nv=8,n='p'):
    '''bloc rembourré (superellipsoïde)'''
    R=R or Matrix.Identity(3)
    def f(u,v):
        a=u*2*math.pi;b=(v-.5)*math.pi*.998
        return Vector(c)+R@Vector((r[0]*sg(math.cos(b),p)*sg(math.cos(a),p),r[1]*sg(math.cos(b),p)*sg(math.sin(a),p),r[2]*sg(math.sin(b),p)))
    o=grid(n,nu,nv,f,m,True,cap=True);return o
def tube(pts,r,m,n=8,closed=False,flat=1):
    P=[Vector(p) for p in pts];N=len(P);v=[];up=Vector((0,0,1));last=None
    for i,p in enumerate(P):
        t=((P[(i+1)%N] if closed or i<N-1 else p)-(P[i-1] if closed or i else p)).normalized()
        a=(last-t*last.dot(t)) if last is not None else t.cross(up if abs(t.z)<.9 else Vector((1,0,0)));a.normalize();last=a;b=t.cross(a)
        rr=r(i/(N-1)) if callable(r) else r
        v+=[p+a*rr*math.cos(2*math.pi*k/n)+b*rr*flat*math.sin(2*math.pi*k/n) for k in range(n)]
    M=N if closed else N-1
    F=[(i*n+k,i*n+(k+1)%n,((i+1)%N)*n+(k+1)%n,((i+1)%N)*n+k) for i in range(M) for k in range(n)]
    if not closed: F+=[tuple(range(n))[::-1],tuple((N-1)*n+k for k in range(n))]
    return obj('t',v,F,m)
def rot(x=0,y=0,z=0): return Euler((math.radians(x),math.radians(y),math.radians(z))).to_matrix()
def spline(P,n):
    P=[Vector(p) for p in P];out=[]
    Q=[P[0]*2-P[1]]+P+[P[-1]*2-P[-2]]
    for s in range(len(P)-1):
        a,b,c,d=Q[s:s+4]
        for i in range(n): t=i/n;out.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return out+[P[-1]]
# ------------------------------------------------------------- tête
rig=bpy.data.objects['squelette'];HB=rig.matrix_world@rig.data.bones['head'].head_local
M=Matrix.Rotation(math.pi/2,4,'Z')@Matrix.Rotation(math.radians(-8),4,'X')@Matrix.Translation(-HB)
tete=bpy.data.objects['tete'];yeux=bpy.data.objects['yeux']
for o in(tete,yeux):
    o.data=o.data.copy();o.parent=None;o.data.transform(M@o.matrix_world);o.matrix_world=Matrix.Identity(4);o.modifiers.clear()
bm=bmesh.new();bm.from_mesh(tete.data);bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.co.z<-.125-.25*max(0,v.co.x-.02) or abs(v.co.y)>.085],context='VERTS');bm.to_mesh(tete.data);bm.free()
co=np.array([v.co for v in tete.data.vertices]);sk=co[co[:,2]>.06]
lo,hi=sk.min(0),sk.max(0);print('tete',lo,hi)
front=co[(abs(co[:,1])<.004)&(co[:,0]>0)];nose=front[front[:,0].argmax()];chin=co[(abs(co[:,1])<.01)&(co[:,0]>.03)];print('nez',nose,'menton',chin[chin[:,2].argmin()],'yeux',np.array([v.co for v in yeux.data.vertices]).mean(0))
top=hi[2];cx=(lo[0]+hi[0])/2-.004;ex=(hi[0]-lo[0])/2;eyz=float(np.mean([v.co.z for v in yeux.data.vertices]));brow=eyz+.030
wy=np.abs(co[(co[:,2]>eyz+.03)][:,1]).max();cz=eyz+.012;print('front',brow,'largeur',wy,'sommet',top)
# ------------------------------------------------------------- casque
shellm=mat('casque','f4f5f7',.28);foam=mat('mousse','16181c',.9);dark=mat('plastique noir','121317',.4);chrome=mat('grille','c9ced4',.25,1.);visc=mat('vis','9aa0a6',.35,1.)
A,Bw,Hh=ex+.024,wy+.022,top-cz+.024
def hs(az,el,k=0.):
    '''point du casque : az autour (0 = devant), el de 0 (bas) à 90° (sommet)'''
    a,e=az,el;ce=sg(math.cos(e),.86);se=sg(math.sin(e),.92) if e>=0 else math.sin(e)
    r=1+k;return Vector((cx+A*r*ce*sg(math.cos(a),.94),Bw*r*ce*sg(math.sin(a),.94),cz+Hh*r*se))
def rim(a):
    '''bord bas : haut sur le front, descend derrière les oreilles, couvre la nuque'''
    d=abs((a+math.pi)%(2*math.pi)-math.pi)/math.pi*180
    e=np.interp(d,[0,30,55,75,95,125,150,180],[20,19,10,-22,-38,-36,-32,-30]);return math.radians(float(e))
def bump(a,e):
    d=abs((a+math.pi)%(2*math.pi)-math.pi);x=0
    s=lambda q,w:math.exp(-(q/w)**2)
    y=math.degrees(e);D=math.degrees(d)
    lat=math.cos(e)*math.sin(d) # écart à l'axe
    x+=.030*s(lat-.42,.10)*max(0,min(1,(y-12)/20))      # deux nervures le long du crâne
    x-=.014*s(lat,.16)*max(0,min(1,(y-20)/20))
    x+=.020*(1/(1+math.exp(-(D-100)/4)))*(1/(1+math.exp((y-38)/3)))  # coque arrière posée par-dessus
    x+=.016*s(y-math.degrees(rim(a))-3,4)
    return x
def shellf(u,v): a=u*2*math.pi;r=rim(a);e=r+(math.pi/2-.0005-r)*v;return hs(a,e,bump(a,e))
casque=grid('coque',112,40,shellf,shellm,True,thick=.007)
parts=[casque]
# mousse intérieure au bord
pts=[hs(2*math.pi*i/90,rim(2*math.pi*i/90)+.01,-.035) for i in range(90)];parts.append(tube(pts,.008,foam,8,True))
def patch(a0,e0,da,de,m,k,p=.5,nu=20,nv=5):
    '''pièce posée sur la coque'''
    def f(u,v):
        t=u*2*math.pi;r=v;a=a0+da*r*sg(math.cos(t),p);e=e0+de*r*sg(math.sin(t),p);return hs(a,e,bump(a,e)+k*(1-r**6))
    return grid('pp',nu,nv,f,m,True)
R=math.radians
for s in(1,-1):
    for a,e,da,de in((14,48,3,8),(24,64,6,5),(46,40,9,3.4),(74,40,9,3.4),(52,57,9,3.2),(128,42,8,3.2),(152,42,8,3.2),(140,24,9,3)): parts.append(patch(s*R(a),R(e),R(da),R(de),dark,.004))
    parts.append(patch(s*R(92),R(10),R(14),R(15),shellm,.045,.7))
    for a,e in((62,20),(100,34),(118,6)): parts.append(patch(s*R(a),R(e),R(3),R(3.4),visc,.03,1,12,4))
casque=join('casque',parts)
# ------------------------------------------------------------- grille
nz=nose[2];ch=float(chin[chin[:,2].argmin()][2]);Gx=float(nose[0])+.030-cx;Gy=Bw+.004
def g(a,z):
    k=1-.10*max(0,(ch+.03-z)/.05)**2;b=sg(math.cos(a),.72);return Vector((cx+.012+(Gx-.012)*k*b,Gy*k*sg(math.sin(a),.86),z))
zt=brow+.012;zb=ch-.012;w=[];am=R(78)
arc=lambda z,a=am,n=24:[g(-a+2*a*i/n,z(-a+2*a*i/n) if callable(z) else z) for i in range(n+1)]
bot=lambda a:zb+.055*(abs(a)/am)**2.6
topf=lambda a:zt+.004-.030*(abs(a)/am)**3
w.append(tube(arc(topf),.0034,chrome,8));w.append(tube(arc(bot),.0036,chrome,8))
for t in(.2,.40,.62,.82): w.append(tube(arc(lambda a:bot(a)+(topf(a)-bot(a))*t),.0021,chrome,6))
for s in(1,-1):
    for a in(6.5,21,36,53): w.append(tube([g(s*R(a),bot(R(a))+(topf(R(a))-bot(R(a)))*i/14) for i in range(15)],.0021,chrome,6))
    w.append(tube([g(s*am,bot(am)+(topf(am)-bot(am))*i/6) for i in range(7)],.0034,chrome,8))
    w.append(pillow(g(s*R(74),nz+.02)+Vector((-.012,s*.004,0)),(.016,.005,.007),dark))
    w.append(pillow(g(s*R(24),zt+.006)+Vector((-.004,0,.006)),(.006,.010,.010),dark))
    st=spline([hs(s*R(96),R(-20),-.01),Vector((cx+.045,s*wy*.86,ch+.012)),Vector((cx+.072,s*.02,ch-.008))],8);w.append(tube(st,.0055,foam,6,flat=.3))
def cup(u,v):
    a=(u-.5)*R(116);z=ch-.012+.040*v;q=.006*math.sin(v*math.pi);return Vector((cx+.004+(float(nose[0])-.012-cx+q)*sg(math.cos(a),.8)*(.90+.1*v),.044*math.sin(a),z-.012*math.cos(a)*(1-v)))
w.append(grid('menton',20,6,cup,dark,thick=.005))
grille=join('grille',w)
# ------------------------------------------------------------- cheveux : mèches en rubans
cheveu=mat('cheveux','8f4a24',.45)
def lock(pts,wd,m,n=6,curl=.0):
    '''ruban bombé qui s'affine vers la pointe ; u en largeur, v en longueur'''
    P=spline(pts,n);v=[];uv=[];cen=Vector((cx,0,cz));L=len(P);q=rnd.randrange(4)
    for i,p in enumerate(P):
        t=(P[min(i+1,L-1)]-P[max(i-1,0)]).normalized();o=(p-cen).normalized();s=t.cross(o).normalized();k=i/(L-1);ww=wd*(1-.55*k**2.2)
        for j,x in enumerate((-1,-.4,.4,1)): v.append(p+s*ww*x+o*(-.0035*x*x));uv.append(((q+.04+.92*(x+1)/2)/4,1-k))
    F=[(i*4+j,i*4+j+1,i*4+j+5,i*4+j+4) for i in range(L-1) for j in range(3)]
    o=obj('m',v,F,m);l=o.data.uv_layers.new(name='UVMap')
    for p in o.data.polygons:
        for li in p.loop_indices: l.data[li].uv=uv[o.data.loops[li].vertex_index]
    return o
rnd=random.Random(12);hair=[]
def ghair(name,length,fringe,seed):
    global rnd
    rnd=random.Random(seed);L=[]
    for layer in(0,1):
        for i in range(26):
            a=R(74+ (360-148)*(i+rnd.uniform(-.3,.3)+.5*layer)/25);k=-.055+layer*.022
            p0=hs(a,rim(a)+R(10),k);p1=hs(a,rim(a)-R(6),k+.01);d=abs((math.degrees(a)+180)%360-180)
            ln=length*rnd.uniform(.75,1.15)*(1 if d>95 else .8);o=Vector((math.cos(a),math.sin(a),0));back=1 if d>120 else .35
            p2=p1+Vector((0,0,-ln*.55))+o*(.006+.01*rnd.random())-o*(.0 if back<1 else .010)
            p3=p2+Vector((rnd.uniform(-.008,.008),rnd.uniform(-.008,.008),-ln*.45))+o*(.012*rnd.uniform(.3,1.4))
            L.append(lock([p0,p1,p2,p3],rnd.uniform(.010,.015),cheveu))
    if fringe:
        for i in range(15):
            y=-.046+.092*(i+rnd.uniform(-.3,.3))/14;a=math.asin(max(-1,min(1,y/Bw)))
            sw=(.018 if y>-.012 else -.014)+rnd.uniform(-.008,.008);ln=fringe*rnd.uniform(.7,1.2)*(1.12 if abs(y)>.02 else .8)
            fx=float(nose[0]);p0=hs(a,rim(a)+R(12),-.05);p1=hs(a,rim(a)-R(1),-.035)+Vector((.002,0,0))
            p2=Vector((p1.x+.004,p1.y+sw*.5,p1.z-ln*.5));p3=Vector((p2.x-.003-.10*abs(p2.y+sw*.6),p2.y+sw*.6,p1.z-ln))
            L.append(lock([p0,p1,p2,p3],rnd.uniform(.007,.011),cheveu))
    return join(name,L)
ghair('cheveux moi',.092,.044,12);ghair('cheveux courts',.034,0,5)
# ------------------------------------------------------------- gants (gauche ; le droit est son miroir)
# prise au centre, manche le long de z, avant-bras vers -x, dos de la main vers +y
gm=mat('gant','14244c',.55);gp=mat('gant 2','14244c',.5);gt=mat('gant filet','f26a14',.5);palm=mat('paume','b9a27e',.85)
q=[]
for i,z in enumerate((.040,.0135,-.0135,-.040)):
    r=.0135;ln=1-.10*abs(i-1.2)/2
    q.append(pillow((.030*ln+.006,.040,z),(.021*ln,.0135,r),gm,rot(0,0,-14),.6))
    q.append(pillow((.056*ln,.017,z),(.0135,.0205,r),gp,rot(0,0,8),.6))
    q.append(pillow((.050*ln,-.018,z),(.0125,.0185,r*.96),gm,rot(0,0,-22),.65))
    q.append(pillow((.028*ln,-.034,z),(.017,.0115,r*.92),palm,rot(0,0,10),.7))
q.append(pillow((-.018,.010,0),(.040,.030,.050),palm,None,.7))
for j,x in enumerate((-.002,-.030,-.058)): q.append(pillow((x,.044-.0035*j,.002),(.0135,.0145,.052-.002*j),gm if j%2==0 else gp,rot(0,0,-3),.5))
q.append(pillow((-.020,.022,.056),(.034,.017,.012),gm,rot(0,-12,0),.6))
q.append(pillow((-.004,-.004,.060),(.026,.0165,.0145),gm,rot(10,-24,-12),.65));q.append(pillow((.026,-.024,.063),(.021,.0145,.0135),gp,rot(4,-4,-38),.65))
def cuffp(a0,a1,x0,x1,m,k=0):
    def f(u,v):
        a=R(a0+(a1-a0)*u);x=x0+(x1-x0)*v;r=.043+.105*(-x-.06)+k+.007*math.sin(v*math.pi)*math.sin(u*math.pi)**.5
        return Vector((x,.006+r*math.cos(a)*.94,r*math.sin(a)*1.12))
    return grid('m',12,6,f,m,thick=-.010)
for a0,a1 in((-42,42),(48,112),(-112,-48)): q.append(cuffp(a0,a1,-.072,-.150,gm,.004))
q.append(cuffp(110,250,-.060,-.128,palm,-.003));q.append(cuffp(-114,114,-.146,-.156,gt,.004))
gant=join('gant',q)
# ------------------------------------------------------------- patin (droit et gauche identiques)
# origine à la glace, sous la cheville ; x devant
boot=mat('patin','101114',.32);toe=mat('patin bout','1a1b1f',.22);tong=mat('languette','2a2c31',.75);lace=mat('lacets','f1f2f3',.8);hold=mat('porte-lame','eef1f4',.3);steel=mat('lame','c4cbd2',.16,1.)
bx=[(-.083,.022,.078,.150),(-.074,.029,.070,.185),(-.045,.034,.066,.19),(-.01,.034,.064,.17),(.03,.036,.063,.142),(.07,.040,.063,.122),(.10,.040,.064,.112),(.125,.034,.067,.104),(.140,.020,.072,.095)]
def bf(u,v):
    x=-.083+.223*v;w_,b_,t_=(float(np.interp(x,[k[0] for k in bx],[k[i] for k in bx])) for i in(1,2,3));a=u*2*math.pi
    return Vector((x,w_*sg(math.cos(a),.72),(b_+t_)/2+(t_-b_)/2*sg(math.sin(a),.78)))
b1=grid('chausson',28,30,bf,boot,True,cap=True)
def ank(u,v):
    a=u*2*math.pi;z=.10+.118*v;c=-.036-.030*v+.004;rx=.050-.004*v+.006*v*v*4*.5;ry=.0335+.003*v
    return Vector((c+rx*sg(math.cos(a),.85)-.0,ry*sg(math.sin(a),.85),z+(.012*(-math.cos(a)) if v>.95 else 0)))
b2=grid('tige',28,12,ank,boot,True,cap=True)
o=join('coque patin',[b1,b2]);r=o.modifiers.new('r','REMESH');r.mode='VOXEL';r.voxel_size=.0052;s=o.modifiers.new('l','SMOOTH');s.iterations=9;s.factor=.6;d=o.modifiers.new('d','DECIMATE');d.ratio=.42;bake_mods(o);o.data.materials.clear();o.data.materials.append(boot);o.data.shade_smooth();q=[o]
def capf(u,v):
    p=bf(u,.70+.30*v);c=Vector((p.x,0,.088));return c+(p-c)*1.06+Vector((.003*v,0,.0))
q.append(grid('bout',28,8,capf,toe,True,cap=True))
def ton(u,v):
    a=(u-.5)*2;p=spline([(.062,0,.128),(.028,0,.158),(.006,0,.196),(-.006,0,.232),(.004,0,.262)],6);i=v*(len(p)-1);k=int(min(i,len(p)-2));c=p[k].lerp(p[k+1],i-k);return c+Vector((-.013*a*a,.029*a*(1+.12*v),0))
q.append(grid('languette',10,14,ton,tong,thick=.008))
path=spline([(.066,0,.131),(.036,0,.155),(.014,0,.188),(.004,0,.222)],10)
for i in range(8):
    k=i/7*(len(path)-3);j=int(k);c=path[j].lerp(path[j+1],k-j);c2=path[min(j+3,len(path)-1)];w_=.024+.003*i/7
    for s in(1,-1): q.append(tube(spline([c+Vector((-.012,s*w_,-.003)),c.lerp(c2,.4)+Vector((.0075,s*w_*.35,.003)),c2+Vector((-.009,-s*w_*.92,-.002))],4),.0026,lace,6,flat=.75))
kn=path[-1]+Vector((.012,0,.006))
for s in(1,-1):
    q.append(tube(spline([kn,kn+Vector((.014,s*.022,.012)),kn+Vector((.012,s*.034,-.010)),kn+Vector((.004,s*.012,-.004))],5),.0022,lace,6));q.append(tube(spline([kn,kn+Vector((.014,s*.012,-.012)),kn+Vector((.010,s*.020,-.040))],5),.0022,lace,6))
q.append(pillow((kn.x+.002,0,kn.z),(.006,.007,.005),lace,None,.8,10,6))
def prism(P,y,m,bev=.0015):
    n=len(P);v=[(x,s*y(x,z) if callable(y) else s*y,z) for s in(-1,1) for x,z in P];F=[tuple(range(n))[::-1],tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
    o=obj('pr',v,F,m,False);b=o.modifiers.new('b','BEVEL');b.width=bev;b.segments=2;b.limit_method='ANGLE';bake_mods(o);act(o);bpy.ops.object.shade_smooth_by_angle(angle=.7);return o
yy=lambda x,z:.0055+.022*max(0,(z-.042)/.026)**1.6
q.append(prism([(-.080,.068),(-.028,.066),(-.034,.050),(-.020,.040),(.040,.040),(.054,.050),(.050,.065),(.122,.069),(.118,.050),(.132,.032),(.126,.024),(-.084,.024),(-.092,.034),(-.078,.048)],yy,hold))
q.append(prism([(-.092,.028),(-.098,.016),(-.088,.004),(-.05,.0004),(.0,0),(.08,.0004),(.118,.005),(.136,.018),(.132,.028)],.0016,steel,.0004))
q.append(prism([(-.055,.108),(-.010,.108),(.0,.086),(-.05,.082)],lambda x,z:.0362,mat('patin logo','3a3d44',.3),.002))
patin=join('patin',q)
# ------------------------------------------------------------- crosse : manche carré, palette courbe rubanée
# manche unité le long de z (0..1) ; palette : talon à l'origine, pointe vers +x
car=mat('manche','15171b',.3);tape=mat('ruban','15161a',.9);dec=mat('manche 2','f26a14',.35)
def shf(z0,z1,m,k=1): 
    def f(u,v): a=u*2*math.pi+.0;return Vector((.0105*k*sg(math.cos(a),.35),.0145*k*sg(math.sin(a),.35),z0+(z1-z0)*v))
    return grid('s',16,1,f,m,True,cap=True)
manche=join('manche',[shf(0,1,car),shf(.62,.74,dec,1.02),shf(.755,.765,dec,1.02)])
bout=join('embout',[shf(0,1,tape,1.16),shf(.0,.12,tape,1.4)])
def bl(m,x0,x1,k,n):
    def f(u,v):
        a=u*2*math.pi;x=x0+(x1-x0)*v;t=max(0,x)/.24;h=.030+.004*math.sin(t*3)-.012*max(0,(t-.86)/.14)**2;th=(.0052-.002*t)*k
        z=.032+h*k*sg(math.sin(a),.5) if True else 0;y=th*sg(math.cos(a),.6)-.030*t*t+.0*z
        return Vector((x,y,z+.002+.10*max(0,-x)))
    return grid(n,20,18,f,m,True,cap=True)
hosel=tube(spline([(-.052,0,.120),(-.028,0,.066),(.002,0,.040),(.03,0,.034)],6),.0115,car,10,flat=1.25)
palette=join('palette',[bl(car,-.012,.245,1,'b'),bl(tape,.035,.212,1.14,'bt'),hosel])
bpy.ops.wm.save_as_mainfile(filepath='/opt/w/p3.blend')
for o in bpy.data.objects:
    if o.type=='MESH': print(o.name,len(o.data.polygons),end=' | ')
