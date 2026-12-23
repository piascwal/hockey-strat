from common import *
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
Lx,W,CR=60.,30.,8.5
QUICK='quick' in sys.argv
rnd=random.Random(4)
def ringlen(g):
    r=max(.01,CR+g);return 2*((Lx-2*CR)+(W-2*CR))+2*math.pi*r
def ring(g,d):
    r=max(.01,CR+g);L=Lx-2*CR;w=W-2*CR;q=math.pi/2*r;T=2*(L+w)+4*q;d%=T;c=CR
    for ln,x,z,a,dx,dz in((L,c,c,-math.pi/2,1,0),(w,c+L,c,0,0,1),(L,c+L,c+w,math.pi/2,-1,0),(w,c,c+w,math.pi,0,-1)):
        if d<=ln: nx,nz=math.cos(a),math.sin(a);return x+dx*d+nx*r,z+dz*d+nz*r,nx,nz
        d-=ln
        if d<=q: t=a+d/r;nx,nz=math.cos(t),math.sin(t);return x+dx*ln+nx*r,z+dz*ln+nz*r,nx,nz
        d-=q
    return ring(g,0)
# même abscisse que l'app : d est mesuré sur le contour de la glace (g=0)
R0=ringlen(0)
def P(g,d,h):
    x,z,nx,nz=ring(0,d);return Vector((x+nx*g,-(z+nz*g),h))
def corner(d): 
    _,_,nx,nz=ring(0,d);return abs(nx)>1e-3 and abs(nz)>1e-3
C=bpy.context.scene.collection
def mesh(name,v,f,mat,uv=None,smooth=False):
    me=bpy.data.meshes.new(name);me.from_pydata(v,[],f)
    if uv:
        l=me.uv_layers.new()
        for p in me.polygons:
            for k in p.loop_indices: l.data[k].uv=uv[me.loops[k].vertex_index]
    if smooth: me.shade_smooth()
    if mat: me.materials.append(mat)
    o=bpy.data.objects.new(name,me);C.objects.link(o);return o
def loft(name,prof,mat,n=720,k=1.):
    v=[];uv=[];f=[]
    # chaque segment a ses propres sommets : arêtes franches
    acc=0
    for (g0,h0),(g1,h1) in zip(prof,prof[1:]):
        b=len(v);s=math.hypot(g1-g0,h1-h0)
        for i in range(n+1):
            d=R0*i/n;v+=[P(g0,d,h0),P(g1,d,h1)];uv+=[(d*k,acc*k),(d*k,(acc+s)*k)]
        for i in range(n): a=b+2*i;f.append((a,a+1,a+3,a+2))
        acc+=s
    return mesh(name,v,f,mat,uv)
def mat(name,col=(1,1,1),rough=.6,metal=0,emit=0,tex=None,scale=1.,gain=1.,rot=0,bump=0):
    m=bpy.data.materials.new(name);m.use_nodes=True;n=m.node_tree;b=n.nodes['Principled BSDF']
    c=tuple(col)+(1,);b.inputs['Base Color'].default_value=c;b.inputs['Roughness'].default_value=rough;b.inputs['Metallic'].default_value=metal
    if emit: b.inputs['Emission Color'].default_value=c;b.inputs['Emission Strength'].default_value=emit
    if tex:
        base=f'/opt/w/acg/{tex}/{tex}_1K-JPG_'
        u=n.nodes.new('ShaderNodeUVMap');mp=n.nodes.new('ShaderNodeMapping');mp.inputs['Scale'].default_value=(scale,scale,1);mp.inputs['Rotation'].default_value=(0,0,rot);n.links.new(u.outputs[0],mp.inputs[0])
        t=n.nodes.new('ShaderNodeTexImage');t.image=bpy.data.images.load(base+'Color.jpg',check_existing=True);n.links.new(mp.outputs[0],t.inputs[0])
        x=n.nodes.new('ShaderNodeMix');x.data_type='RGBA';x.blend_type='MULTIPLY';x.inputs[0].default_value=1;n.links.new(t.outputs[0],x.inputs[6]);x.inputs[7].default_value=(col[0]*gain,col[1]*gain,col[2]*gain,1);x.clamp_result=False
        n.links.new(x.outputs[2],b.inputs['Base Color'])
        nt=n.nodes.new('ShaderNodeTexImage');nt.image=bpy.data.images.load(base+'NormalGL.jpg',check_existing=True);nt.image.colorspace_settings.name='Non-Color';n.links.new(mp.outputs[0],nt.inputs[0])
        nm=n.nodes.new('ShaderNodeNormalMap');nm.inputs[0].default_value=.8;n.links.new(nt.outputs[0],nm.inputs['Color']);n.links.new(nm.outputs[0],b.inputs['Normal'])
    return m
def lin(h): return tuple((int(h[i:i+2],16)/255)**2.2 for i in(0,2,4))
NAVY=lin('14264d');ORANGE=lin('f2600c')
concrete=mat('beton',(.55,.58,.64),.85,tex='Concrete034',scale=.35)
navy=mat('panneau',lin('101c3a'),.35)
steel=mat('acier',(.55,.57,.6),.3,1)
carter=mat('carter',(.02,.025,.035),.6)
dark=mat('sombre',(.02,.025,.035),.6)
glulam=mat('lamelle',(1.35,1.02,.72),.5,tex='Wood049',scale=.8,gain=1.5)
deck=mat('voliges',(1.5,1.2,.9),.6,tex='Planks012',scale=.28,gain=2.1)
slat=mat('claire-voie',(1.4,1.05,.75),.55,tex='Wood049',scale=.8,gain=1.35,rot=math.pi/2)
ledo=mat('led orange',lin('ff6a14'),emit=5)
ledw=mat('led blanche',(1,.97,.92),emit=70)
seatN=mat('siege bleu',lin('17305f'),.38);seatO=mat('siege orange',lin('e85a0c'),.38)

ROWS,RD,FR=6,.95,1.9
rowh=lambda i:2+i*.52
X0=FR-.45
# --- gradins
prof=[(X0,1.2)]
for i in range(ROWS): prof+=[(X0+i*RD,rowh(i)-.43),(X0+(i+1)*RD,rowh(i)-.43)]
prof+=[(X0+ROWS*RD,rowh(ROWS-1)-.43),(X0+ROWS*RD+.9,rowh(ROWS-1)-.43)]
loft('gradins',prof,concrete,k=1.)
loft('sol',[(-.5,-.01),(X0+.05,-.01)],mat('caoutchouc',(.03,.032,.036),.8))
# mur avant : panneaux bleu nuit, filet orange lumineux, garde-corps
loft('mur',[(X0-.02,0),(X0-.02,1.5)],navy)
loft('filet',[(X0-.05,1.38),(X0-.05,1.42)],ledo)
loft('lisse',[(X0-.1,1.5),(X0-.1,1.56),(X0+.1,1.56)],mat('bois lisse',(1.3,1,.75),.4,tex='Wood049',scale=1,gain=1.6))
def box(a,b,w,h,m,up=Vector((0,0,1))):
    '''poutre de a à b, largeur w, hauteur h'''
    d=b-a;l=d.length;d=d/l;s=d.cross(up);s=s.normalized() if s.length>1e-4 else Vector((1,0,0));u=s.cross(d)
    v=[a+s*x*w/2+u*y*h/2+d*z*l for z in(0,1) for x,y in((-1,-1),(1,-1),(1,1),(-1,1))]
    BV.setdefault(m,[[],[],[]]);V,F,U=BV[m];k=len(V)
    # sommets séparés par face, pour les coordonnées de texture
    for q,(uu,vv) in(((0,1,5,4),(w,l)),((1,2,6,5),(h,l)),((2,3,7,6),(w,l)),((3,0,4,7),(h,l)),((0,3,2,1),(w,h)),((4,5,6,7),(w,h))):
        k=len(V);V+=[v[i] for i in q];U+=[(0,0),(0,uu),(vv,uu),(vv,0)];F.append((k,k+1,k+2,k+3))
BV={}
n=int(R0/1.6)
for i in range(n):
    d=R0*i/n;box(P(X0+.02,d,1.56),P(X0+.02,d,2.25),.035,.035,steel)
for i in range(int(R0/.4)):
    d=R0*i/int(R0/.4);e=R0*(i+1)/int(R0/.4)
    for h in(2.25,2.0,1.78): box(P(X0+.02,d,h),P(X0+.02,e,h),.03 if h<2.2 else .05,.03,steel)
    # nez de marche lumineux dans les allées, plinthes
# --- sièges et public
def seat():
    v=[];f=[]
    def slab(pts,t):
        k=len(v);N=len(pts)
        for y in(-.21,.21):
            for x,z in pts: v.append((y,x,z))
        for i in range(N-1): f.append((k+i,k+i+1,k+N+i+1,k+N+i))
    slab([(-.02,.40),(-.0,.43),(.05,.445),(.2,.43),(.38,.44),(.42,.47),(.45,.6),(.48,.86),(.47,.885)],.02)
    me=bpy.data.meshes.new('siege');me.from_pydata(v,[],f);me.shade_smooth();return me
sm=seat();smo=sm.copy();sm.materials.append(seatN);smo.materials.append(seatO)
for me in(sm,smo):
    o=bpy.data.objects.new('tmp',me);C.objects.link(o);bpy.context.view_layer.objects.active=o
    a=o.modifiers.new('s','SUBSURF');a.levels=2;a=o.modifiers.new('e','SOLIDIFY');a.thickness=.018
    dg=bpy.context.evaluated_depsgraph_get();new=bpy.data.meshes.new_from_object(o.evaluated_get(dg));new.name='siege_ok_'+me.materials[0].name;bpy.data.objects.remove(o)
SN=[m for m in bpy.data.meshes if m.name.startswith('siege_ok_siege bleu')][0];SO=[m for m in bpy.data.meshes if m.name.startswith('siege_ok_siege orange')][0]
with bpy.data.libraries.load('/opt/w/fans.blend') as (a,b): b.objects=[o for o in a.objects if o.startswith('fan')]
fans=[o for o in b.objects if o and o.name.count('.')==0 and 'hip' in o]
print('spectateurs',len(fans))
AIS=[R0*(k+.5)/12 for k in range(12)]
nf=0
for i in range(ROWS):
    g=FR+i*RD-.05;T=R0
    # pas constant le long du rang réel
    d=0.
    while d<R0:
        r=(CR+g)/CR if corner(d) else 1.;step=.54/r
        if min(abs(d-a) for a in AIS)*r>.62:
            x,z,nx,nz=ring(0,d);p=P(g,d,rowh(i)-.43);rot=math.atan2(-nx,-nz)  # +Y du siège vers l'extérieur
            pat=(math.sin(d*.55+i*.9)>.72)
            o=bpy.data.objects.new('s',SO if pat else SN);o.location=p;o.rotation_euler=(0,0,rot);C.objects.link(o)
            if rnd.random()<(.8 if i<5 else .68):
                f=rnd.choice(fans);k=rnd.uniform(.95,1.05) ;q=bpy.data.objects.new('f',f.data);h=f['hip']*k
                q.rotation_euler=(0,0,rot+math.radians(rnd.uniform(-14,14)));q.scale=(k*rnd.choice((-1,1)),k,k)
                n3=Vector((nx,-nz,0));q.location=p+n3*(.3-f['hy']*k)+Vector((0,0,.45+.115*k-h));C.objects.link(q);nf+=1
        d+=step
print('public',nf)
# marches des allées, éclairées
for a in AIS:
    for i in range(ROWS):
        for s,dh in((-.0,.0),(.45,.0)):
            w=.55;r=1
            c0=P(X0+i*RD+.02,a-w,rowh(i)-.415);c1=P(X0+i*RD+.02,a+w,rowh(i)-.415);box(c0,c1,.03,.02,ledo)
        c0=P(X0+i*RD-.24,a-w,rowh(i)-.69);c1=P(X0+i*RD-.24,a+w,rowh(i)-.69)
        if i: box(c0,c1,.48,.26,concrete)
# --- mur du fond : claire-voie de bois, grandes baies, dehors le soir
WALL=FR+ROWS*RD+.6+.3;WL=rowh(ROWS-1)-.4;WT=WL+4.2;RISE=11.5
loft('fond',[(WALL,WL-1),(WALL,WL+1.55)],dark)
ns=int(R0/.16)
for i in range(ns):
    d=R0*i/ns;box(P(WALL-.06,d,WL-.2),P(WALL-.06,d,WL+1.5),.07,.05,slat,up=Vector((ring(0,d)[2],-ring(0,d)[3],0)))
loft('appui',[(WALL-.25,WL+1.5),(WALL-.25,WL+1.62),(WALL,WL+1.62)],glulam)
loft('led mur',[(WALL-.2,WL+1.46),(WALL-.1,WL+1.46)],mat('led chaude',lin('ff9a4a'),emit=16))
# ciel du soir sur la garrigue
IW,IH=4096,512
im=Image.new('RGB',(IW,IH));px=np.zeros((IH,IW,3),'f4');t=np.linspace(0,1,IH)[:,None]
stops=[(0,(28,44,92)),(.4,(74,92,142)),(.68,(196,140,130)),(.82,(246,170,108)),(1,(250,196,140))]
for c in range(3): px[:,:,c]=np.interp(t[:,0],[s[0] for s in stops],[s[1][c] for s in stops])[:,None]
im=Image.fromarray(px.astype('u1'));g=ImageDraw.Draw(im)
r2=random.Random(9)
def ridge(y,amp,col,seed,peak=0):
    q=random.Random(seed);ph=[(q.uniform(0,6.3),k,q.uniform(.4,1)/k) for k in(2,3,5,9,17,31,63)]
    pts=[(0,IH)]
    for x in range(0,IW+1,4):
        u=x/IW*2*math.pi;h=sum(a*math.sin(k*u+p) for p,k,a in ph)*amp
        for c in(900,2950):
            e=(x-c)/170
            if peak: h+=peak*max(0,1-abs(e)*(1 if e<0 else 2.6))**1.2
        pts.append((x,y-h))
    g.polygon(pts+[(IW,IH)],fill=col)
ridge(400,16,(104,92,128),3,150);ridge(432,12,(58,62,92),5)
ridge(470,8,(24,32,44),7)
for i in range(46):
    x=r2.uniform(0,IW);k=r2.uniform(.6,1.2);y=476
    g.line([(x,y),(x+6*k,y-60*k)],fill=(14,18,26),width=int(6*k))
    for a,b,w in((-22,64,30),(24,66,32),(2,78,40)): g.ellipse([x+a*k-w*k,y-b*k-14*k,x+a*k+w*k,y-b*k+14*k],fill=(14,20,26))
im=im.filter(ImageFilter.GaussianBlur(1.6));im.save('/opt/w/tex/ciel.png')
m=bpy.data.materials.new('dehors');m.use_nodes=True;nt=m.node_tree;nt.nodes.clear();e=nt.nodes.new('ShaderNodeEmission');e.inputs[1].default_value=.75;tx=nt.nodes.new('ShaderNodeTexImage');tx.image=bpy.data.images.load('/opt/w/tex/ciel.png');nt.links.new(tx.outputs[0],e.inputs[0]);ou=nt.nodes.new('ShaderNodeOutputMaterial');nt.links.new(e.outputs[0],ou.inputs[0])
v=[];uv=[];f=[]
for i in range(361):
    d=R0*i/360;v+=[P(WALL+2.5,d,WL+1.9),P(WALL+2.5,d,WT+2)];uv+=[(i/360,0),(i/360,1)]
for i in range(360): f.append((2*i,2*i+1,2*i+3,2*i+2))
mesh('dehors',v,f,m,uv)
# menuiseries
nm=60
for i in range(nm):
    d=R0*i/nm;box(P(WALL,d,WL+1.6),P(WALL,d,WT),.07,.16,dark,up=Vector((ring(0,d)[2],-ring(0,d)[3],0)))
loft('traverse',[(WALL-.05,WL+3.05),(WALL-.05,WL+3.12)],dark)
loft('sabliere',[(WALL-.2,WT-.45),(WALL-.2,WT+.1),(WALL,WT+.1)],glulam);loft('sab2',[(WALL-.2,WT-.45),(WALL,WT-.45)],glulam)
# --- charpente
def vault(d,k,dy=0):
    x,z,nx,nz=ring(0,d);x0=x+nx*WALL;z0=z+nz*WALL;h=W/2;cx=max(h,min(Lx-h,x0));r=math.sin(k*math.pi/2)
    return Vector((x0+(cx-x0)*k,-(z0+(h-z0)*k),WT+r*RISE+dy))
v=[];uv=[];f=[];n=240;rr=24
for j in range(rr+1):
    for i in range(n+1): p=vault(R0*i/n,j/rr);v.append(p);uv.append((R0*i/n,j/rr*22))
for j in range(rr):
    for i in range(n): a=j*(n+1)+i;f.append((a,a+1,a+n+2,a+n+1))
mesh('voute',v,f,deck,uv,True)
cnt=30
for i in range(cnt):
    d=R0*(i+.5)/cnt;pts=[vault(d,k/14,-.35) for k in range(15)]
    for a,b in zip(pts,pts[1:]): box(a,b+(b-a)*.03,.24,.7,glulam)
    box(P(WALL-.3,d,WL-.4),pts[0],.26,.5,glulam,up=Vector((ring(0,d)[2],-ring(0,d)[3],0)))
for j in range(1,14):
    k=j/14;m2=180
    for i in range(m2): box(vault(R0*i/m2,k,-.1),vault(R0*(i+1)/m2,k,-.1),.09,.18,glulam)
box(Vector((W/2,-W/2,WT+RISE-.4)),Vector((Lx-W/2,-W/2,WT+RISE-.4)),.4,.9,glulam)
# gaine et projecteurs
LAMPS=[]
for y in(6.5,15,23.5):
    for x in range(6,60,8): LAMPS.append((x,y))
for x,y in LAMPS:
    box(Vector((x-1.1,-y,10.2)),Vector((x+1.1,-y,10.2)),.42,.1,ledw);box(Vector((x-1.15,-y,10.29)),Vector((x+1.15,-y,10.29)),.5,.09,carter)
    for s in(-1,1): box(Vector((x+s,-y,10.3)),Vector((x+s,-y,17.5)),.012,.012,dark)
for m,(V,F,U) in BV.items(): mesh('pieces '+m.name,V,F,m,U)
# éclairage doux des gradins et de la charpente (sources invisibles)
def area(loc,to,size,power,col,sy=None):
    l=bpy.data.lights.new('a','AREA');l.energy=power;l.color=col;l.size=size;l.shape='RECTANGLE';l.size_y=sy or size
    o=bpy.data.objects.new('a',l);o.location=loc;o.rotation_euler=(to-loc).to_track_quat('-Z','Y').to_euler();o.visible_camera=False;C.objects.link(o)
for i in range(16):
    d=R0*(i+.5)/16
    area(P(-1.5,d,9.2),P(5,d,3.2),5,560,(1,.88,.74),1.2)
    area(P(5.5,d,WT-.3),vault(d,.45),5,230,(1,.72,.45),1)
glace=mesh('glace',[(0,0,0),(Lx,0,0),(Lx,-W,0),(0,-W,0)],[(0,3,2,1)],mat('glace',(.82,.88,.94),.25))
bpy.context.view_layer.update()
w=bpy.data.worlds.new('w');bpy.context.scene.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.25,.35,.6,1);w.node_tree.nodes['Background'].inputs[1].default_value=.12
s=bpy.context.scene;s.view_settings.view_transform='AgX';s.view_settings.look='AgX - Medium High Contrast';s.view_settings.exposure=0
bpy.ops.wm.save_as_mainfile(filepath='/opt/w/arena.blend',compress=False)
