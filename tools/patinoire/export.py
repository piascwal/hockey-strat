# Hockeyeur, étape 6 : tout dans un seul fichier compact (positions 16 bits, normales 8 bits), en deux finesses.
from common import *
import numpy as np,json,struct
from mathutils.kdtree import KDTree
from PIL import Image
bpy.ops.wm.open_mainfile(filepath='/opt/w/p4.blend')
with bpy.data.libraries.load('/opt/w/p6.blend') as (a,b): b.objects=['jambiere','bouclier','mitaine','masque','pale']
for o in b.objects: bpy.context.scene.collection.objects.link(o)
rig=bpy.data.objects['squelette'];man=bpy.data.objects['mannequin'];S=bpy.context.scene
def act(o): bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
# --- ombres propres à chaque pièce, dans les sommets
S.render.engine='CYCLES';S.cycles.samples=40
W0=bpy.data.worlds.new('w');S.world=W0;W0.light_settings.distance=.08
groups=dict(jambiere=['jambiere'],bouclier=['bouclier'],mitaine=['mitaine'],masque=['masque','tete'],pale=['pale'],casque=['casque'],grille=['grille'],gant=['gant'],patin=['patin'],manche=['manche'],embout=['embout'],palette=['palette'],tete=['tete','casque','cheveux moi','yeux'],yeux=['yeux','tete','casque'],**{'cheveux moi':['cheveux moi','casque','tete'],'cheveux courts':['cheveux courts','casque','tete']})
S.render.bake.target='VERTEX_COLORS'
for n,vis in groups.items():
    o=bpy.data.objects[n]
    for q in bpy.data.objects: q.hide_render=q.name not in vis
    a=o.data.color_attributes.new(name='ao',type='FLOAT_COLOR',domain='POINT');o.data.color_attributes.active_color=a;act(o)
    if n in('manche','embout','palette','grille'):
        a.data.foreach_set('color',np.ones(len(a.data)*4,'f4'));continue
    bpy.ops.object.bake(type='AO')
# --- os : 10 suffisent
BN=['bassin','buste','brasG','brasD','avantG','avantD','cuisseG','cuisseD','tibiaG','tibiaD']
def bone(n):
    k=n[-1]=='r'
    if n in('pelvis','Root'): return 0
    if n.startswith(('spine','clavicle','neck','head')): return 1
    if n.startswith('upperarm'): return 2+k
    if n.startswith('thigh'): return 6+k
    if n.startswith(('calf','foot','ball')): return 8+k
    return 4+k
gn={g.index:bone(g.name) for g in man.vertex_groups}
WM=np.zeros((len(man.data.vertices),10))
kd=KDTree(len(man.data.vertices))
for v in man.data.vertices:
    kd.insert(v.co,v.index)
    for g in v.groups: WM[v.index,gn[g.group]]+=g.weight
kd.balance()
H=lambda n:rig.matrix_world@rig.data.bones[n].head_local
def skin(o,ks):
    out=np.zeros((len(o.data.vertices),10))
    for v in o.data.vertices:
        w=np.zeros(10)
        for co,i,d in kd.find_n(v.co,14): w+=WM[i]/(d*d+.0004)
        if o.name.startswith('maillot'):
            # le bas du maillot suit surtout le bassin, un peu les cuisses
            w[8:]=0;t=w[6]+w[7];w[0]+=t*.55;w[6]*=.45;w[7]*=.45
            if abs(v.co.x)<.12: w[2:6]*=.15
        if o.name.startswith('culotte'): w[1]*=.2;w[2:6]=0
        if o.name.startswith('bas'): w[:6]=0
        q=np.argsort(w)[:-4];w[q]=0;out[v.index]=w/w.sum()
    # lissage : pas de cassure aux articulations
    e=np.array([x.vertices for x in o.data.edges])
    for _ in range(6 if ks else 0):
        s=out.copy();c=np.ones(len(out));np.add.at(s,e[:,0],out[e[:,1]]);np.add.at(s,e[:,1],out[e[:,0]]);np.add.at(c,e[:,0],1);np.add.at(c,e[:,1],1);out=s/c[:,None]
    return out
app=lambda P,rigid:np.stack([P[:,0],P[:,2],-P[:,1]],1) if rigid else np.stack([-P[:,1],P[:,2],-P[:,0]],1)
roles=[];blob=bytearray();meshes={}
def add(a):
    while len(blob)%4: blob.append(0)
    o=len(blob);blob.extend(a.tobytes());return o
def emit(name,objs,rigid=True,ratio=1.,uvn=None):
    P=[];NO=[];U=[];R=[];A=[];SK=[];IDX=[];base=0
    for on in objs:
        o0=bpy.data.objects[on];o=o0.copy();o.data=o0.data.copy();bpy.context.scene.collection.objects.link(o);o.name=on+'_x';W=None
        r=ratio[on] if isinstance(ratio,dict) else ratio
        if r<1:
            act(o);m=o.modifiers.new('d','DECIMATE');m.ratio=r;m.use_collapse_triangulate=True;bpy.ops.object.modifier_apply(modifier='d')
        if not rigid: W=skin(o,True)
        me=o.data;me.calc_loop_triangles();L=len(me.loops);co=np.array([v.co for v in me.vertices]);vi=np.array([l.vertex_index for l in me.loops]);nn=np.array([c.vector for c in me.corner_normals]) if len(me.corner_normals) else np.zeros((L,3))
        uv=np.zeros(L*2)
        if me.uv_layers: me.uv_layers[0].data.foreach_get('uv',uv)
        uv=uv.reshape(-1,2);mi=np.zeros(L,int)
        for p in me.polygons: mi[p.loop_start:p.loop_start+p.loop_total]=p.material_index
        ro=[]
        for m in me.materials:
            k=('peau' if m.name.startswith('Human.') and on=='tete' else 'yeux' if on=='yeux' else m.name) if rigid else 'tissu'
            if k not in roles: roles.append(k)
            ro.append(roles.index(k))
        ro=np.array(ro or [0]);ao=np.ones(len(co))
        if 'ao' in me.color_attributes:
            t=np.zeros(len(co)*4);me.color_attributes['ao'].data.foreach_get('color',t);ao=t.reshape(-1,4)[:,0]
        key=np.concatenate([vi[:,None],np.round(nn*40),np.round(uv*4096),mi[:,None]],1);_,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True);inv=inv.ravel()
        P.append(app(co[vi[first]],rigid));NO.append(app(nn[first],rigid));U.append(uv[first]);R.append(ro[np.minimum(mi[first],len(ro)-1)]);A.append(ao[vi[first]])
        if W is not None: SK.append(W[vi[first]])
        IDX.append(inv[np.array([t.loops for t in me.loop_triangles])].ravel()+base);base+=len(first)
        bpy.data.objects.remove(o,do_unlink=True)
    P=np.concatenate(P);NO=np.concatenate(NO);U=np.concatenate(U);R=np.concatenate(R);A=np.concatenate(A);I=np.concatenate(IDX)
    c=(P.max(0)+P.min(0))/2;s=float(np.abs(P-c).max());d=dict(n=len(P),tri=len(I)//3,c=[round(float(x),5) for x in c],s=s)
    d['p']=add(np.round((P-c)/s*32767).astype('<i2'));d['q']=add(np.round(NO/np.maximum(1e-6,np.linalg.norm(NO,axis=1,keepdims=True))*127).astype('i1'))
    d['r']=add(np.stack([R,np.clip(A*255,0,255)],1).astype('u1'))
    if uvn is not None or not rigid:
        if uvn is not None: u0,v0,u1,v1=uvn;U=(U-[u0,v0])/[u1-u0,v1-v0]
        d['u']=add(np.round(U.clip(0,1)*65535).astype('<u2'))
    if SK:
        W=np.concatenate(SK);o=np.argsort(-W,1)[:,:4];w=np.take_along_axis(W,o,1);w=w/w.sum(1,keepdims=True);d['j']=add(o.astype('u1'));d['w']=add(np.round(w*255).astype('u1'))
    d['i']=add(I.astype('<u2') if len(P)<65536 else I.astype('<u4'));assert len(P)<65536
    meshes[name]=d;print(name,d['n'],d['tri'])
# textures du visage : on ne garde que la tête
t=bpy.data.objects['tete'].data;uv=np.zeros(len(t.loops)*2);t.uv_layers[0].data.foreach_get('uv',uv);uv=uv.reshape(-1,2)
box=[max(0,uv[:,0].min()-.004),max(0,uv[:,1].min()-.004),min(1,uv[:,0].max()+.004),min(1,uv[:,1].max()+.004)];print('visage uv',box)
import glob
sk=glob.glob(f'{D}/skins/young_caucasian_male/*diffuse*')+glob.glob(f'{D}/skins/young_caucasian_male/*.png');print(sk[:3])
im=Image.open(sk[0]).convert('RGB');w,h=im.size;im=im.crop((int(box[0]*w),int((1-box[3])*h),int(box[2]*w),int((1-box[1])*h)));print('visage',im.size);im=im.resize((1024,1024),1)
# le reste de la peau n'est pas utile : seul le visage est gardé, le fond devient uni
from PIL import ImageDraw,ImageFilter
mk=Image.new('L',(1024,1024));dr=ImageDraw.Draw(mk);Q=((uv-[box[0],box[1]])/[box[2]-box[0],box[3]-box[1]]*[1024,-1024]+[0,1024])
for p in t.polygons: dr.polygon([tuple(Q[i]) for i in p.loop_indices],fill=255)
mk=mk.filter(ImageFilter.MaxFilter(9));a=np.asarray(im);tone=tuple(int(x) for x in np.median(a[np.asarray(mk)>0],0));Image.composite(im,Image.new('RGB',im.size,tone),mk).save('/opt/w/out/visage.webp',quality=86)
e=sorted(glob.glob(f'{D}/eyes/materials/*'));print([x.split('/')[-1] for x in e][:20])
for lod,k in(('',1.),('_loin',.3)):
    f=k<1
    emit('tenue'+lod,['maillot','culotte','bas'],False,dict(maillot=.55*k if f else .8,culotte=.6*k if f else .8,bas=.6*k if f else .8))
    emit('casque'+lod,['casque'],ratio=.10 if f else .36);emit('grille'+lod,['grille'],ratio=.35 if f else .8)
    emit('gant'+lod,['gant'],ratio=.2 if f else .7);emit('patin'+lod,['patin'],ratio=.16 if f else .7)
    for n,x,y in(('jambiere',.12,.6),('bouclier',.15,.6),('mitaine',.18,.7),('masque',.1,.32)): emit(n+lod,[n],ratio=x if f else y)
    emit('tete'+lod,['tete'],ratio=.22 if f else .9,uvn=box);emit('cheveux_moi'+lod,['cheveux moi'],ratio=.5 if f else 1,uvn=(0,0,1,1));emit('cheveux'+lod,['cheveux courts'],ratio=.4 if f else 1,uvn=(0,0,1,1))
emit('yeux',['yeux'],uvn=(0,0,1,1));emit('manche',['manche']);emit('embout',['embout']);emit('pale',['pale']);emit('palette',['palette'])
def J(n): return [round(float(x),4) for x in app(np.array([H(n)]),False)[0]]
P0=np.array(H('pelvis'));S3=np.array(H('neck_01'))-P0;S3/=np.linalg.norm(S3)
head=dict(meshes=meshes,roles=roles,bones=BN,joints={k:J(v) for k,v in dict(bassin='pelvis',cou='neck_01',tete='head',epauleG='upperarm_l',epauleD='upperarm_r',coudeG='lowerarm_l',coudeD='lowerarm_r',mainG='hand_l',mainD='hand_r',hancheG='thigh_l',hancheD='thigh_r',genouG='calf_l',genouD='calf_r',chevilleG='foot_l',chevilleD='foot_r').items()})
h=json.dumps(head).encode();h+=b' '*((-len(h))%4);open('/opt/w/out/joueur.bin','wb').write(struct.pack('<I',len(h))+h+bytes(blob));print(json.dumps(head['joints']),roles,len(blob))
