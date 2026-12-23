from common import *
bpy.ops.preferences.addon_enable(module='bl_ext.user_default.mpfb')
from bl_ext.user_default.mpfb.services import HumanService
reset()
def asset(kind,n):
    p=f'{D}/{kind}/{n}';f=[x for x in os.listdir(p) if x.endswith('.mhclo')][0];return p+'/'+f
def teint(n,seed_off=0.0):
    '''Couleur par personne : surtout des tons d'hiver, un peu d'orange et de bleu du club.'''
    i=n.nodes.new('ShaderNodeObjectInfo');c=n.nodes.new('ShaderNodeValToRGB');c.color_ramp.interpolation='CONSTANT'
    cols=['141a2c','1c2d52','e8590c','2b2b2e','7d8288','10224a','c9c3b6','4a1f1f','223a30','d8500a','5b4636','0d0f14','8a93a0','152a5c']
    e=c.color_ramp.elements
    while len(e)<len(cols): e.new(0)
    for k,h in enumerate(cols):
        e[k].position=k/len(cols);v=[int(h[j:j+2],16)/255 for j in(0,2,4)];e[k].color=[x**2.2 for x in v]+[1]
    n.links.new(i.outputs['Random'],c.inputs[0]);return c
def cloth(name):
    m=bpy.data.materials.new(name);m.use_nodes=True;n=m.node_tree;b=n.nodes['Principled BSDF'];b.inputs['Roughness'].default_value=.85
    t=n.nodes.new('ShaderNodeTexImage');t.image=bpy.data.images.load(f'/opt/w/tex/{name}.png',check_existing=True)
    k=n.nodes.new('ShaderNodeTexImage');k.image=bpy.data.images.load(f'/opt/w/tex/{name}_m.png',check_existing=True);k.image.colorspace_settings.name='Non-Color'
    x=n.nodes.new('ShaderNodeMix');x.data_type='RGBA';x.blend_type='MULTIPLY'
    n.links.new(k.outputs[0],x.inputs[0]);n.links.new(t.outputs[0],x.inputs[6]);n.links.new(teint(n).outputs[0],x.inputs[7]);n.links.new(x.outputs[2],b.inputs[0]);return m
def sleeve():
    m=bpy.data.materials.get('manche')
    if not m:
        m=bpy.data.materials.new('manche');m.use_nodes=True;n=m.node_tree;b=n.nodes['Principled BSDF'];b.inputs['Roughness'].default_value=.9
        h=n.nodes.new('ShaderNodeHueSaturation');h.inputs['Value'].default_value=.7;n.links.new(teint(n).outputs[0],h.inputs['Color']);n.links.new(h.outputs[0],b.inputs[0])
    return m
def human(name,macro,skin,clothes,hair,pose,seed):
    r=random.Random(seed)
    b=HumanService.create_human(macro_detail_dict=macro,detailed_helpers=True,extra_vertex_groups=True)
    f=[x for x in os.listdir(f'{D}/skins/{skin}') if x.endswith('.mhmat')][0]
    HumanService.set_character_skin(f'{D}/skins/{skin}/{f}',b,skin_type='MAKESKIN')
    rig=HumanService.add_builtin_rig(b,'game_engine')
    for c in clothes:
        o=HumanService.add_mhclo_asset(asset('clothes',c),b,'Clothes',subdiv_levels=0)
        if os.path.exists(f'/opt/w/tex/{c}.png'): o.data.materials.clear();o.data.materials.append(cloth(c))
    # Il fait froid : manches longues sur les bras nus.
    b.data.materials.append(sleeve());k=len(b.data.materials)-1
    names={g.index:g.name for g in b.vertex_groups if g.name[:-2] in('upperarm','lowerarm','clavicle','hand') or g.name.startswith('spine')}
    arm=set()
    for v in b.data.vertices:
        w=[(g.weight,names[g.group]) for g in v.groups if g.group in names]
        if w:
            t=max(w)[1]
            if not t.startswith('hand'): arm.add(v.index)
    for p in b.data.polygons:
        if all(i in arm for i in p.vertices): p.material_index=k
    if hair: HumanService.add_mhclo_asset(asset('hair',hair),b,'Hair',subdiv_levels=0)
    HumanService.add_mhclo_asset(asset('eyes','low-poly'),b,'Eyes',subdiv_levels=0)
    if seed==0: print([x.name for x in rig.pose.bones][:70])
    X=Vector((1,0,0));Y=Vector((0,1,0));Z=Vector((0,0,1))
    # devant = -Y ; assis
    lean=r.uniform(-4,14)
    turn(rig,'spine_01',X,lean)
    turn(rig,'head',Z,r.uniform(-25,25));
    for s,k in (('l',1),('r',-1)):
        if pose!='debout':
            turn(rig,'thigh_'+s,X,-86-r.uniform(-4,4));turn(rig,'thigh_'+s,Z,k*r.uniform(2,12));turn(rig,'calf_'+s,X,84+r.uniform(-12,10))
        turn(rig,'upperarm_'+s,Y,k*(32+r.uniform(0,10)))
        if pose=='mains': turn(rig,'upperarm_'+s,X,-28);turn(rig,'lowerarm_'+s,X,-38);turn(rig,'lowerarm_'+s,Z,-k*20)
        if pose=='bravo': turn(rig,'upperarm_'+s,X,-30);turn(rig,'lowerarm_'+s,X,-58);turn(rig,'lowerarm_'+s,Z,-k*34)
        if pose=='joie' or pose=='debout': turn(rig,'upperarm_'+s,X,-165+r.uniform(-15,15));turn(rig,'lowerarm_'+s,X,-10)
    bpy.context.view_layer.update();hip=(rig.matrix_world@rig.pose.bones['thigh_l'].head).z;hy=(rig.matrix_world@rig.pose.bones['thigh_l'].head).y
    dg=bpy.context.evaluated_depsgraph_get();parts=[]
    for o in [b]+[o for o in bpy.data.objects if o.type=='MESH' and o!=b and (o.parent in(rig,b))]:
        ev=o.evaluated_get(dg);me=bpy.data.meshes.new_from_object(ev,preserve_all_data_layers=True,depsgraph=dg);me.transform(o.matrix_world)
        if o==b:
            pushed={i for p in me.polygons if me.materials[p.material_index].name=='manche' for i in p.vertices}
            nn=[v.normal.copy() for v in me.vertices]
            for i in pushed: me.vertices[i].co+=nn[i]*.012
        n=bpy.data.objects.new(name+o.name,me);bpy.context.scene.collection.objects.link(n);parts.append(n)
    dead=[o.name for o in bpy.data.objects if o in(b,rig) or o.parent in(rig,b)]
    for d in dead:
        if d in bpy.data.objects: bpy.data.objects.remove(bpy.data.objects[d],do_unlink=True)
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts: p.select_set(True)
    bpy.context.view_layer.objects.active=parts[0];bpy.ops.object.join();o=parts[0];o.name=name;o['hip']=hip;o['hy']=hy
    zs=[v.co.z for v in o.data.vertices];print(name,len(o.data.polygons),min(zs),max(zs));return o
def m(g,a,w=.5,mu=.5,h=.5,race='caucasian'): return dict(gender=g,age=a,muscle=mu,weight=w,proportions=.6,height=h,cupsize=.4,firmness=.5,race={k:float(k==race) for k in('asian','caucasian','african')})
L=[('young_caucasian_male',m(1,.5),['male_casualsuit01','shoes01'],'short02'),
('young_caucasian_female',m(0,.5),['female_casualsuit01','shoes03'],'long01'),
('middleage_african_male',m(1,.6,.6,race='african'),['male_casualsuit04','shoes02'],'short04'),
('middleage_caucasian_female',m(0,.65,.6),['female_casualsuit01','shoes03'],'toigo_blunt_bob'),
('old_caucasian_male',m(1,.8,.6),['male_casualsuit03','shoes02','jujube_newsboy_cap'],'short01'),
('young_asian_female',m(0,.45,race='asian'),['toigo_fisherman_sweater','toigo_wool_pants','shoes01'],'bob02'),
('young_caucasian_male2',m(.8,.2,.5,h=.5),['male_casualsuit05','shoes01'],'short03'),
('young_african_female',m(0,.5,race='african'),['female_casualsuit01','shoes03'],'afro01'),
('young_caucasian_female2',m(.2,.18),['toigo_fisherman_sweater','toigo_wool_pants','shoes01'],'ponytail01'),
('middleage_caucasian_male',m(1,.6,.65),['male_casualsuit06','shoes02'],'short04'),
('young_asian_male',m(1,.5,race='asian'),['male_casualsuit02','shoes01'],'short02'),
('old_caucasian_female',m(0,.8,.6),['toigo_fisherman_sweater','toigo_wool_pants','shoes03'],'toigo_curled_under_bob')]
P=['assis','mains','bravo'];objs=[]
for i,(sk,ma,cl,ha) in enumerate(L):
    try: objs.append(human(f'fan{i:02d}',ma,sk,cl,ha,P[i%3],i))
    except Exception as e: print('ECHEC',i,repr(e))
for i,o in enumerate(objs): o.location=((i%6)*1.0,0,-(i//6)*1.6)
bpy.ops.wm.save_as_mainfile(filepath='/opt/w/fans.blend')
s=cycles(1200,700,16,'/tmp/o/fans.png')
w=bpy.data.worlds.new('w');s.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[1].default_value=.9;w.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1)
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c'));s.collection.objects.link(cam);cam.data.type='ORTHO';cam.data.ortho_scale=6.2;cam.location=(2.5,-8,1.5);cam.rotation_euler=(math.radians(84),0,0);s.camera=cam
bpy.ops.render.render(write_still=True)
