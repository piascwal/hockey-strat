import bpy,math,random,os,sys
from mathutils import Matrix,Vector,Euler
D='/opt/w/blend/extensions/.user/user_default/mpfb/data'
def reset():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o,do_unlink=True)
def cycles(w,h,spp,path):
    s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.device='CPU';s.cycles.samples=spp
    s.cycles.use_denoising=True;s.render.resolution_x=w;s.render.resolution_y=h;s.render.resolution_percentage=100
    s.render.filepath=path;s.render.image_settings.file_format='PNG';return s
def turn(arm,name,axis,deg):
    """Tourne un os autour d'un axe du monde, articulation fixe."""
    pb=arm.pose.bones[name];M=arm.matrix_world@pb.matrix;p=M.translation.copy()
    R=Matrix.Translation(p)@Matrix.Rotation(math.radians(deg),4,axis)@Matrix.Translation(-p)
    pb.matrix=arm.matrix_world.inverted()@R@M;bpy.context.view_layer.update()
