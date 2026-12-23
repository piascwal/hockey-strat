# Hockeyeur, étape 1 : corps d'enfant (MakeHuman, CC0) mis en position de patineur, os recalés.
from common import *
bpy.ops.preferences.addon_enable(module='bl_ext.user_default.mpfb')
from bl_ext.user_default.mpfb.services import HumanService,TargetService
reset()
X,Y,Z=Vector((1,0,0)),Vector((0,1,0)),Vector((0,0,1))
macro=dict(gender=1.,age=.235,muscle=.62,weight=.5,proportions=.75,height=.55,cupsize=.4,firmness=.5,race=dict(asian=0.,caucasian=1.,african=0.))
b=HumanService.create_human(macro_detail_dict=macro)
sk='young_caucasian_male';f=[x for x in os.listdir(f'{D}/skins/{sk}') if x.endswith('.mhmat')][0]
HumanService.set_character_skin(f'{D}/skins/{sk}/{f}',b,skin_type='MAKESKIN')
rig=HumanService.add_builtin_rig(b,'game_engine')
eyes=HumanService.add_mhclo_asset(f'{D}/eyes/high-poly/high-poly.mhclo',b,'Eyes',subdiv_levels=0)
bpy.context.view_layer.update()
def hd(n): return rig.matrix_world@rig.pose.bones[n].head
def tl(n): return rig.matrix_world@rig.pose.bones[n].tail
h=max(v.co.z for v in b.data.vertices);print('taille',b.dimensions.z)
for n in('pelvis','neck_01','head','upperarm_l','lowerarm_l','hand_l','thigh_l','calf_l','foot_l','ball_l'): print(n,[round(x,3) for x in hd(n)])
print('cuisse',(hd('thigh_l')-hd('calf_l')).length,'tibia',(hd('calf_l')-hd('foot_l')).length,'bras',(hd('upperarm_l')-hd('lowerarm_l')).length,'av',(hd('lowerarm_l')-hd('hand_l')).length)
def aim(n,child,d):
    pb=rig.pose.bones[n];M=rig.matrix_world@pb.matrix;p=M.translation.copy();cur=(hd(child)-p) if child else (tl(n)-p)
    q=cur.rotation_difference(d);R=Matrix.Translation(p)@q.to_matrix().to_4x4()@Matrix.Translation(-p)
    pb.matrix=rig.matrix_world.inverted()@R@M;bpy.context.view_layer.update()
s=lambda a:math.sin(math.radians(a));c=lambda a:math.cos(math.radians(a))
turn(rig,'pelvis',X,24);turn(rig,'spine_01',X,6);turn(rig,'spine_02',X,5);turn(rig,'spine_03',X,5)
turn(rig,'neck_01',X,-10);turn(rig,'head',X,-22)
for k,q in((1,'l'),(-1,'r')):
    aim('thigh_'+q,'calf_'+q,Vector((k*.20,-s(46),-c(46))))
    aim('calf_'+q,'foot_'+q,Vector((k*.10,s(20),-c(20))))
    aim('foot_'+q,'ball_'+q,Vector((k*.12,-1,-.22)))
    aim('upperarm_'+q,'lowerarm_'+q,Vector((k*.42,-.38,-.82)))
    aim('lowerarm_'+q,'hand_'+q,Vector((-k*.30,-.86,-.40)))
    aim('hand_'+q,'middle_01_'+q,Vector((-k*.18,-.9,-.38)))

# Mannequin : on ne garde du corps que la tête. Le reste devient une forme lisse, sans détail,
# en sous-combinaison opaque ; elle ne sert que de support aux protections et aux vêtements.
TargetService.bake_targets(b)
def act(o): bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
for o in(b,eyes):
    act(o)
    for m in list(o.modifiers):
        if m.type in('MASK','ARMATURE','SUBSURF'):
            if m.type=='SUBSURF': o.modifiers.remove(m)
            else: bpy.ops.object.modifier_apply(modifier=m.name)
import bmesh
def keep(o,test):
    bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.delete(bm,geom=[v for v in bm.verts if not test(v.index)],context='VERTS');bm.to_mesh(o.data);bm.free()
def weights(o,names):
    ids={g.index for g in o.vertex_groups if g.name in names};return [sum(g.weight for g in v.groups if g.group in ids) for v in o.data.vertices]
body=b.copy();body.data=b.data.copy();bpy.context.scene.collection.objects.link(body);body.name='mannequin'
w=weights(b,{'head','neck_01'});keep(b,lambda i:w[i]>.02);b.name='tete'
suit=bpy.data.materials.new('sous-combinaison');suit.use_nodes=True;suit.node_tree.nodes['Principled BSDF'].inputs[0].default_value=(.02,.025,.035,1)
act(body)
r=body.modifiers.new('r','REMESH');r.mode='VOXEL';r.voxel_size=.014;t=body.modifiers.new('l','SMOOTH');t.iterations=14;t.factor=.6
from mathutils.kdtree import KDTree
kd=KDTree(len(body.data.vertices));VW=[]
for v in body.data.vertices: kd.insert(v.co,v.index);VW.append([(g.group,g.weight) for g in v.groups])
kd.balance()
bpy.ops.object.modifier_apply(modifier='r');bpy.ops.object.modifier_apply(modifier='l')
for v in body.data.vertices:
    out={}
    for co,i,d in kd.find_n(v.co,4):
        for g,x in VW[i]: out[g]=out.get(g,0)+x/(d+.003)
    t=sum(out.values()) or 1
    for g,x in out.items():
        if x/t>.01: body.vertex_groups[g].add([v.index],x/t,'REPLACE')
bone={x.name for x in rig.data.bones}
for g in list(body.vertex_groups):
    if g.name not in bone: body.vertex_groups.remove(g)
body.data.materials.clear();body.data.materials.append(suit)
for p in body.data.polygons: p.material_index=0
act(rig);bpy.ops.object.mode_set(mode='POSE');bpy.ops.pose.armature_apply(selected=False);bpy.ops.object.mode_set(mode='OBJECT')
eyes.name='yeux';rig.name='squelette'
bpy.ops.wm.save_as_mainfile(filepath='/opt/w/p1.blend')
print('mannequin',len(body.data.vertices),'tete',len(b.data.vertices),{n:[round(x,3) for x in hd(n)] for n in('foot_l','hand_l','head')})
