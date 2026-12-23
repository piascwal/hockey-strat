# Hockeyeur, étape 2 : protections, puis maillot, culotte et bas simulés comme de vrais tissus.
from common import *
import bmesh,numpy as np
from mathutils.kdtree import KDTree
bpy.ops.wm.open_mainfile(filepath='/opt/w/p1.blend')
rig=bpy.data.objects['squelette'];man=bpy.data.objects['mannequin'];C=bpy.context.scene.collection
B={b.name:(rig.matrix_world@b.head_local,rig.matrix_world@b.tail_local) for b in rig.data.bones}
H=lambda n:B[n][0]
def act(o): bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
def bake_mods(o):
    act(o)
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
gn={g.index:g.name for g in man.vertex_groups}
W=[{gn[g.group]:g.weight for g in v.groups} for v in man.data.vertices]
kd=KDTree(len(W))
for v in man.data.vertices: kd.insert(v.co,v.index)
kd.balance()
def wts(p,n=8,allow=None):
    out={};tot=0
    for co,i,d in kd.find_n(p,n if not allow else 60):
        w0=W[i]
        if allow: w0={k:x for k,x in w0.items() if allow(k)}
        if not w0: continue
        k=1/(d+.004);tot+=k
        for a,x in w0.items(): out[a]=out.get(a,0)+x*k
    s=sum(out.values()) or 1;return {a:x/s for a,x in out.items()}
grp=lambda w,*pre:sum(x for a,x in w.items() if a.startswith(pre))
def copy(o,n):
    c=o.copy();c.data=o.data.copy();c.name=n;C.objects.link(c);return c
def remesh(o,s,it=8):
    r=o.modifiers.new('r','REMESH');r.mode='VOXEL';r.voxel_size=s;t=o.modifiers.new('l','SMOOTH');t.iterations=it;t.factor=.5;bake_mods(o)
def inflate(o,f):
    n=[v.normal.copy() for v in o.data.vertices]
    for v in o.data.vertices: v.co+=n[v.index]*f(v,n[v.index])
S3=(H('neck_01')-H('pelvis')).normalized()  # axe du dos
F3=S3.cross(Vector((1,0,0))).normalized()
if F3.y>0: F3=-F3
P0=H('pelvis')
tt=lambda p:(p-P0).dot(S3)
def along(p,a,b): d=b-a;return (p-a).dot(d)/d.length_squared
# --- protections
pad=copy(man,'protections')
def th(v,n):
    w=W[v.index];x=0
    x+=grp(w,'spine')*(.024 if n.dot(F3)>0 else .02);x+=grp(w,'clavicle')*.026;x+=grp(w,'pelvis')*.02
    x+=grp(w,'upperarm')*.016;x+=grp(w,'lowerarm')*.013;x+=grp(w,'thigh')*.016;x+=grp(w,'calf')*.014;return x
inflate(pad,th)
bm=bmesh.new();bm.from_mesh(pad.data)
def ell(c,r,q=None):
    k=bmesh.ops.create_uvsphere(bm,u_segments=20,v_segments=12,radius=1)['verts']
    for v in k: v.co=(q@Vector((v.co.x*r[0],v.co.y*r[1],v.co.z*r[2])) if q else Vector((v.co.x*r[0],v.co.y*r[1],v.co.z*r[2])))+c
for q,k in(('l',1),('r',-1)):
    a=H('upperarm_'+q);d=(H('lowerarm_'+q)-a).normalized();rot=Vector((0,0,1)).rotation_difference(d)
    ell(a+Vector((k*.008,0,.010)),(.068,.078,.064));ell(a+d*.055,(.058,.064,.075),rot)
    e=H('lowerarm_'+q);ell(e+d*.004,(.044,.044,.052),rot)
    kn=H('calf_'+q);an=H('foot_'+q);d2=(an-kn).normalized();r2=Vector((0,0,1)).rotation_difference(d2)
    fw=(Vector((0,-1,0))-d2*d2.dot(Vector((0,-1,0)))).normalized()
    ell(kn+fw*.028-d2*.005,(.058,.05,.062),r2);ell(kn+fw*.022+d2*.16,(.05,.044,.15),r2)
    ell(kn-fw*.02+d2*.13,(.048,.045,.10),r2)
    tq=H('thigh_'+q);d3=(kn-tq).normalized();r3=Vector((0,0,1)).rotation_difference(d3)
    ell(tq+d3*.13+fw*.02+Vector((k*.012,0,0)),(.082,.084,.16),r3)
ell(P0+Vector((0,.012,.01)),(.15,.098,.10));ell(P0+S3*.30+F3*.02,(.155,.105,.16))
bm.to_mesh(pad.data);bm.free();remesh(pad,.011,10);print('protections',len(pad.data.vertices))
def shell(name,off,vox,test,it=6):
    o=copy(pad,name);inflate(o,lambda v,n:off);remesh(o,vox,it)
    ww=[wts(v.co) for v in o.data.vertices]
    bm=bmesh.new();bm.from_mesh(o.data);bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if not test(v.co,ww[v.index])],context='VERTS')
    # seul le plus grand morceau
    seen=set();best=[];
    for v in bm.verts:
        if v in seen: continue
        st=[v];comp=[];seen.add(v)
        while st:
            a=st.pop();comp.append(a)
            for e in a.link_edges:
                q=e.other_vert(a)
                if q not in seen: seen.add(q);st.append(q)
        best.append(comp)
    best.sort(key=len);n=2 if name=='bas' else 1
    bmesh.ops.delete(bm,geom=[v for c in best[:-n] for v in c],context='VERTS')
    bm.to_mesh(o.data);bm.free();o.data.shade_smooth();o.data.materials.clear();return o
def flat_edge(o,test,plane):
    '''bord net : les sommets du bord sont posés sur une ligne'''
    bm=bmesh.new();bm.from_mesh(o.data)
    for it in range(3):
        for v in bm.verts:
            if v.is_boundary and test(v.co): v.co=v.co.lerp(plane(v.co),.8)
        bmesh.ops.smooth_vert(bm,verts=[v for v in bm.verts if v.is_boundary],factor=.4,use_axis_x=True,use_axis_y=True,use_axis_z=True)
    bm.to_mesh(o.data);bm.free()
def cut(o,reg,pt,n):
    '''coupe nette par un plan, dans une zone seulement ; on retire le côté de la normale'''
    bm=bmesh.new();bm.from_mesh(o.data);R={v for v in bm.verts if reg(v.co)}
    f=[f for f in bm.faces if all(v in R for v in f.verts)];g=set(f)
    for x in f: g.update(x.edges);g.update(x.verts)
    bmesh.ops.bisect_plane(bm,geom=list(g),plane_co=pt,plane_no=n,dist=1e-4)
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if (v.co-pt).dot(n)>2e-4 and (v in R or reg(v.co))],context='VERTS')
    bmesh.ops.dissolve_degenerate(bm,dist=.0015,edges=bm.edges[:]);bm.to_mesh(o.data);bm.free();o.data.shade_smooth()
HN=Vector((0,-math.sin(math.radians(13)),math.cos(math.radians(13))));HP=P0-HN*.062
HEM=-.135;NECK=tt(H('neck_01'))+.012
wr={q:(H('lowerarm_'+q),H('hand_'+q)) for q in'lr'}
def tj(p,w):
    if grp(w,'head')>.5: return False
    if grp(w,'spine','pelvis','neck','head','clavicle')>.45 and tt(p)>NECK+.03 and (p-H('neck_01')).length<.12: return False
    q='l' if p.x>0 else 'r'
    if grp(w,'upperarm','lowerarm','hand','index','middle','ring','pinky','thumb')>.5: return along(p,*wr[q])<.86
    return (p-HP).dot(HN)>-.02 and grp(w,'calf')<.1
jersey=shell('maillot',.013,.0125,tj)
for q,k in(('l',1),('r',-1)): cut(jersey,lambda p:p.x*k>.09 and (p-HP).dot(HN)>.0 and (p-wr[q][1]).length<.13,wr[q][0].lerp(wr[q][1],.78),(wr[q][1]-wr[q][0]).normalized())
nn=(H('head')-H('neck_01')).normalized()
cut(jersey,lambda p:(p-H('neck_01')).length<.14,H('neck_01')+nn*.012,(nn*.8+Vector((0,-.35,.5))).normalized())
cut(jersey,lambda p:(p-HP).dot(HN)<.05,HP,-HN)
# ampleur : le maillot tombe droit, manches larges
def fl(v,n):
    p=v.co;w=wts(p,3);a=grp(w,'upperarm','lowerarm','hand');q='l' if p.x>0 else 'r'
    x=.006+.026*max(0,min(1,(.22-tt(p))/.33))*(1-a)
    return x+a*(.010+.006*max(0,1-abs(along(p,*wr[q])-.2)))
inflate(jersey,fl)
def tp(p,w):
    if grp(w,'spine')>.6 or tt(p)>.07: return False
    q='l' if p.x>0 else 'r';return along(p,H('thigh_'+q),H('calf_'+q))<1.05
pants=shell('culotte',.012,.0125,tp)
for q,k in(('l',1),('r',-1)):
    d=(H('calf_'+q)-H('thigh_'+q)).normalized();cut(pants,lambda p:p.x*k>0 and along(p,H('thigh_'+q),H('calf_'+q))>.5,H('thigh_'+q).lerp(H('calf_'+q),.95),d)
cut(pants,lambda p:tt(p)>0,P0+S3*.06,S3)
def fp(v,n):
    p=v.co;q='l' if p.x>0 else 'r';k=max(0,min(1,along(p,H('thigh_'+q),H('calf_'+q))));return .004+.012*k
inflate(pants,fp)
def ts(p,w):
    q='l' if p.x>0 else 'r';return along(p,H('thigh_'+q),H('calf_'+q))>.70 and along(p,H('calf_'+q),H('foot_'+q))<.86 and grp(w,'foot','ball')<.5
socks=shell('bas',.003,.0115,ts)
for q,k in(('l',1),('r',-1)):
    a,b2,c=H('thigh_'+q),H('calf_'+q),H('foot_'+q);cut(socks,lambda p:p.x*k>0 and along(p,a,b2)>.6 and p.z>b2.z-.03,a.lerp(b2,.80),(a-b2).normalized());cut(socks,lambda p:p.x*k>0 and p.z<c.z+.12,b2.lerp(c,.83),(c-b2).normalized())
print({o.name:len(o.data.vertices) for o in(jersey,pants,socks)})
# --- simulation
sc=bpy.context.scene;sc.gravity=(0,0,-9.8)
def sim(o,frames,mass,bend,pins,coll,damp=6,shrink=0,tens=18):
    for c in bpy.data.objects:
        for m in list(c.modifiers):
            if m.type=='COLLISION': c.modifiers.remove(m)
    for c in coll:
        m=c.modifiers.new('c','COLLISION');c.collision.thickness_outer=.004;c.collision.cloth_friction=12
    g=o.vertex_groups.new(name='pin')
    for v in o.data.vertices:
        k=pins(v.co)
        if k>0: g.add([v.index],k,'REPLACE')
    m=o.modifiers.new('cl','CLOTH');s=m.settings;s.quality=6;s.mass=mass;s.tension_stiffness=tens;s.compression_stiffness=tens;s.shear_stiffness=6;s.bending_stiffness=bend;s.air_damping=damp;s.vertex_group_mass='pin';s.shrink_min=shrink
    m.collision_settings.collision_quality=3;m.collision_settings.distance_min=.004;m.collision_settings.use_self_collision=False
    m.point_cache.frame_start=1;m.point_cache.frame_end=frames
    for f in range(1,frames+1): sc.frame_set(f);bpy.context.view_layer.update()
    act(o);bpy.ops.object.modifier_apply(modifier='cl');sc.frame_set(1);o.vertex_groups.remove(o.vertex_groups['pin'])
qk='quick' in sys.argv
sim(pants,10 if qk else 26,.4,3,lambda p:max(0,min(1,(tt(p)-.02)/.03)),[pad],shrink=-.02)
sim(socks,8 if qk else 20,.2,.4,lambda p:1. if min(along(p,H('calf_'+q),H('foot_'+q)) for q in(('l' if p.x>0 else 'r'),))>.82 else 0,[pad],shrink=.0)
sim(jersey,12 if qk else 46,.22,.35,lambda p:max(.9 if tt(p)>NECK-.012 and (p-H('neck_01')).length<.12 else 0,.35 if along(p,*wr['l' if p.x>0 else 'r'])>.76 and abs(p.x)>.1 and tt(p)>-.05 else 0),[pad,pants],shrink=-.06)
for o in(jersey,pants,socks):
    # ourlet : le bord rentre d'un centimètre, le tissu a une épaisseur
    bm=bmesh.new();bm.from_mesh(o.data);e=[x for x in bm.edges if x.is_boundary]
    r=bmesh.ops.extrude_edge_only(bm,edges=e)['geom'];nv=[x for x in r if isinstance(x,bmesh.types.BMVert)];bm.normal_update()
    for v in nv: v.co-=sum((f.normal for f in v.link_faces),Vector()).normalized()*0
    old={v:[x.other_vert(v) for x in v.link_edges if x.other_vert(v) not in nv] for v in nv}
    for v in nv:
        if old[v]: v.co-=old[v][0].normal*.009
    bm.to_mesh(o.data);bm.free()
    t=o.modifiers.new('l','SMOOTH');t.iterations=1;t.factor=.35;bake_mods(o)
bpy.ops.wm.save_as_mainfile(filepath='/opt/w/p2.blend')
