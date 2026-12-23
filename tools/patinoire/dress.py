# Hockeyeur, étape 4 : patrons (UV) du maillot, de la culotte et des bas, puis dessin du tissu point par point.
from common import *
import bmesh,numpy as np
from PIL import Image,ImageFilter,ImageDraw
bpy.ops.wm.open_mainfile(filepath='/opt/w/p3.blend')
rig=bpy.data.objects['squelette'];B={b.name:np.array(rig.matrix_world@b.head_local) for b in rig.data.bones};H=lambda n:B[n]
N=2048;PX=1230.
nrm=lambda v:v/np.linalg.norm(v)
P0=H('pelvis');S3=nrm(H('neck_01')-P0);F3=nrm(np.cross(S3,[1,0,0]));F3=F3 if F3[1]<0 else -F3
HN=np.array([0,-math.sin(math.radians(13)),math.cos(math.radians(13))]);HP=P0-HN*.062;NECK=float((H('neck_01')-P0)@S3)
def along(p,a,b): d=b-a;return (p-a)@d/(d@d)
def act(o): bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
def armt(p,q):
    '''position le long de la manche : 0 épaule, 1 coude, 2 poignet'''
    a,b,c=H('upperarm_'+q),H('lowerarm_'+q),H('hand_'+q);u=along(p,a,b);v=along(p,b,c);bis=nrm(nrm(b-a)+nrm(c-b));s=(p-b)@bis
    return np.where(s<0,np.minimum(u,1),1+np.maximum(v,0))
# --- découpe en pièces de tissu
rects=[];objs={}
def pieces(o,tag,frame):
    me=o.data;bm=bmesh.new();bm.from_mesh(me);bm.faces.ensure_lookup_table()
    T=[tag(np.array(f.calc_center_median()),np.array(f.normal)) for f in bm.faces]
    for _ in range(4):
        T2=T[:]
        for f in bm.faces:
            ng=[T[g.index] for e in f.edges for g in e.link_faces if g is not f]
            c=max(set(ng),key=ng.count) if ng else T[f.index]
            if ng.count(c)>len(ng)/2: T2[f.index]=c
        T=T2
    for e in bm.edges: e.seam=len(e.link_faces)==2 and T[e.link_faces[0].index]!=T[e.link_faces[1].index]
    for f in bm.faces: f.select=True
    bm.to_mesh(me);bm.free()
    if not me.uv_layers: me.uv_layers.new(name='UVMap')
    act(o);bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.unwrap(method='ANGLE_BASED',margin=.001);bpy.ops.object.mode_set(mode='OBJECT')
    co=np.array([v.co for v in me.vertices]);li=np.array([l.vertex_index for l in me.loops]);uv=np.zeros(len(li)*2);me.uv_layers[0].data.foreach_get('uv',uv);uv=uv.reshape(-1,2)
    lt=np.zeros(len(li),int);tags=sorted(set(T))
    for p in me.polygons: lt[list(p.loop_indices)]=tags.index(T[p.index])
    for t,name in enumerate(tags):
        k=lt==t;X=uv[k];Y=np.array(frame(name,co[li[k]]));cx,cy=X.mean(0),Y.mean(0)
        a=X-cx;b=Y-cy
        # similitude sans miroir : on tourne et on met à l'échelle, en mètres
        c=(a*b).sum();s=(a[:,0]*b[:,1]-a[:,1]*b[:,0]).sum();c2=(a[:,0]*b[:,0]-a[:,1]*b[:,1]).sum();s2=(a[:,0]*b[:,1]+a[:,1]*b[:,0]).sum()
        if math.hypot(c2,s2)>math.hypot(c,s): print('sens douteux',name)
        th=math.atan2(s,c);R=np.array([[math.cos(th),math.sin(th)],[-math.sin(th),math.cos(th)]]);Z=a@R
        # échelle : longueurs d'arêtes
        V=co[li[k]];ar3=ar2=0
        i=np.nonzero(k)[0];d3=np.linalg.norm(V[1:]-V[:-1],axis=1);d2=np.linalg.norm(Z[1:]-Z[:-1],axis=1);ok=np.diff(i)==1;Z=Z*np.median(d3[ok])/np.median(d2[ok])
        rects.append([o.name,name,k,Z-Z.min(0),np.ptp(Z,axis=0)])
        print(o.name,name,np.ptp(Z,axis=0).round(3))
    objs[o.name]=(me,uv)
j=bpy.data.objects['maillot'];gi={g.index:g.name for g in j.vertex_groups}
def side(p): return 'l' if p[0]>0 else 'r'
def jt(p,n):
    q=side(p);a=H('upperarm_'+q);k=1 if q=='l' else -1
    d=nrm(H('lowerarm_'+q)-a);ang=(p-a)@nrm(np.array([k,0,0])+d*.55)
    t=armt(p,q)
    if (ang>-.012 and (p-P0)@S3>.18 and abs(p[0])>.10) or (t>.62 and abs(p[0])>.17 and np.linalg.norm(p-a-d*((p-a)@d))<.12 and (p-P0)@S3>.10) or t>1.15 and np.linalg.norm(np.cross(p-H('lowerarm_'+q),nrm(H('hand_'+q)-H('lowerarm_'+q))))<.10 and p[1]<-.2: return 'manche_'+('a' if (p-H('lowerarm_'+q))@nrm(np.array([k,0,.25]))>-.0+.02*min(1,abs(t-1)) *0 - (.035 if t<.7 else 0) else 'b')+'_'+q
    c=(p-P0)@F3;tt=(p-P0)@S3
    return 'devant' if c>.0-.02*0 and not(n@F3<-.55) else 'dos'
def jf(n,p):
    if n=='devant': return np.stack([p[:,0],(p-P0)@S3],1)
    if n=='dos': return np.stack([-p[:,0],(p-P0)@S3],1)
    q=n[-1];k=1 if q=='l' else -1;t=np.array([float(armt(x[None],q)[0]) for x in p]);a=H('upperarm_'+q);d=nrm(H('hand_'+q)-a);out=np.array([k,0,0.]);out=nrm(out-d*(out@d));w=np.cross(d,out);rr=p-a;return np.stack([-np.arctan2(rr@w,rr@out)*.07,-t*.2],1)

pieces(j,jt,jf)
def leg(p,a,b): return along(p,H(a+side(p)),H(b+side(p)))
def pt(p,n):
    q=side(p);k=1 if q=='l' else -1;return ('devant_' if n@nrm(F3*.6+np.array([0,-.3,.75]))>-.1 else 'dos_')+q
def pf(n,p):
    q=n[-1];k=1 if q=='l' else -1;t=along(p,H('thigh_'+q),H('calf_'+q));return np.stack([p[:,0]*(1 if n[1]=='e' else -1),-t*.35],1)
pieces(bpy.data.objects['culotte'],pt,pf)
def st(p,n):
    q=side(p);d=nrm(H('foot_'+q)-H('calf_'+q));f=np.array([0,-1,0.]);f=nrm(f-d*(f@d));c=H('calf_'+q);return ('devant_' if (p-c)@f>.012 else 'dos_')+q
def sf(n,p):
    q=n[-1];t=along(p,H('calf_'+q),H('foot_'+q));return np.stack([p[:,0]*(1 if n[1]=='e' else -1),-t*.35],1)
pieces(bpy.data.objects['bas'],st,sf)
# --- rangement des pièces
def pack(px):
    pad=8/N;x=y=h=0;out=[]
    for i in sorted(range(len(rects)),key=lambda i:-rects[i][4][1]):
        w,hh=rects[i][4]*px/N+2*pad
        if x+w>1: x=0;y+=h;h=0
        if y+hh>1 or w>1: return None
        out.append((i,x+pad,y+pad));x+=w;h=max(h,hh)
    return out
px=2600.
while not(L:=pack(px)): px*=.985
print('px/m',px);meta={'pxPerM':px,'size':N}
MAP={}
for i,x,y in L:
    on,name,k,Z,_=rects[i];me,uv=objs[on];uv[k]=Z*px/N+[x,y];MAP[(on,name)]=(k,)
for on,(me,uv) in objs.items(): me.uv_layers[0].data.foreach_set('uv',uv.ravel());me.update()
# --- carte des positions : pour chaque point du tissu, où est-il sur le joueur ?
POS=np.zeros((N,N,3),'f4');NOR=np.zeros((N,N,3),'f4');ID=np.zeros((N,N),'u1');UVM=np.zeros((N,N,2),'f4')
names=[(r[0],r[1]) for r in rects]
for on,(me,uv) in objs.items():
    me.calc_loop_triangles();co=np.array([v.co for v in me.vertices]);no=np.array([v.normal for v in me.vertices]);li=np.array([l.vertex_index for l in me.loops]);lab=np.zeros(len(li),int)
    for i,r in enumerate(rects):
        if r[0]==on: lab[r[2]]=i+1
    for t in me.loop_triangles:
        l=list(t.loops);a=uv[l]*N;x0,y0=np.floor(a.min(0)-1.2).astype(int);x1,y1=np.ceil(a.max(0)+1.2).astype(int);x0,y0=max(0,x0),max(0,y0);x1,y1=min(N,x1),min(N,y1)
        X,Y=np.meshgrid(np.arange(x0,x1)+.5,np.arange(y0,y1)+.5);e1,e2=a[1]-a[0],a[2]-a[0];dt=e1[0]*e2[1]-e1[1]*e2[0]
        if abs(dt)<1e-6: continue
        q=np.stack([X-a[0,0],Y-a[0,1]],-1);u=(q[...,0]*e2[1]-q[...,1]*e2[0])/dt;v=(e1[0]*q[...,1]-e1[1]*q[...,0])/dt;m=(u>-.12)&(v>-.12)&(u+v<1.12)
        w=np.stack([1-u-v,u,v],-1)[m];sub=(slice(y0,y1),slice(x0,x1));g=ID[sub];inside=((u>=0)&(v>=0)&(u+v<=1))[m];cur=g[m];use=inside|(cur==0)
        P=POS[sub];P[tuple(z[use] for z in np.nonzero(m))]=(w@co[li[l]])[use];Q=NOR[sub];Q[tuple(z[use] for z in np.nonzero(m))]=(w@no[li[l]])[use];g[tuple(z[use] for z in np.nonzero(m))]=lab[l[0]]
np.savez('/opt/w/posmap.npz',POS=POS,NOR=NOR,ID=ID,names=np.array(names),px=px)
np.savez('/opt/w/bones.npz',**B)
# --- ombres douces dans les plis
import bpy
for o in bpy.data.objects: o.hide_render=o.name not in('maillot','culotte','bas','protections')
bpy.data.objects['protections'].hide_render=True
img=bpy.data.images.new('ao',1024,1024);img.colorspace_settings.name='Non-Color'
S=cycles(64,64,48,'');S.cycles.use_denoising=False;S.render.bake.margin=6
w=bpy.data.worlds.new('w');S.world=w;w.light_settings.distance=.12
for on in objs:
    o=bpy.data.objects[on];m=bpy.data.materials.new('b'+on);m.use_nodes=True;t=m.node_tree.nodes.new('ShaderNodeTexImage');t.image=img;m.node_tree.nodes.active=t;o.data.materials.clear();o.data.materials.append(m)
bpy.ops.object.select_all(action='DESELECT')
S.render.bake.use_clear=True
for i,on in enumerate(objs):
    act(bpy.data.objects[on]);S.render.bake.use_clear=i==0;bpy.ops.object.bake(type='AO')
img.filepath_raw='/opt/w/out/ao.png';img.file_format='PNG';img.save()
bpy.ops.wm.save_as_mainfile(filepath='/opt/w/p4.blend')
