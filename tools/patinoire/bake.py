from common import *
a=sys.argv[sys.argv.index('--')+1:];kind,k,spp=a[0],float(a[1]),int(a[2])
bpy.ops.wm.open_mainfile(filepath='/opt/w/arena.blend')
cd=bpy.data.cameras.new('c');cam=bpy.data.objects.new('c',cd);bpy.context.scene.collection.objects.link(cam)
for n in('pieces led blanche','pieces carter'): bpy.data.objects[n].visible_camera=False
if kind=='toit':
    s=cycles(int(2048*k),int(1260*k),spp,f'/opt/w/out/toit.png');cd.type='ORTHO';cd.ortho_scale=78;cam.location=(30,-15,8.6);cam.rotation_euler=(math.pi,0,0)
else:
    i=int(kind);s=cycles(int(4096*k),int(704*k),spp,f'/opt/w/out/tour{i}.png');s.cycles.shading_system=True
    src=open('/opt/w/broom.osl').read().replace('float u0=0.0',f'float u0={i/2}').replace('float u1=1.0',f'float u1={(i+1)/2}')
    t=bpy.data.texts.new(f'broom{i}.osl');t.write(src)
    # bpy (module Python) n'a pas oslquery : on compile et on range le code nous-mêmes.
    import cycles.osl as cosl
    cd.type='CUSTOM';cd.custom_mode='INTERNAL'
    r=cosl.update_internal_script(lambda *x:print(x),t);print('osl',r[0],len(r[2] or ''))
    cd.custom_bytecode=r[2];cd.custom_bytecode_hash=r[3]
s.camera=cam;bpy.ops.render.render(write_still=True)
