# Gardien : jambières, bouclier, mitaine et masque. Mêmes repères que gear.py (x devant, y à gauche, z en haut).
exec(open('/opt/w/gear.py').read().split("bpy.ops.wm.save_as_mainfile")[0].replace("ghair('cheveux moi',.092,.044,12);ghair('cheveux courts',.034,0,5)",""))
for n in('casque.001','grille.001','gant.001','patin.001','manche.001','embout.001','palette.001'):
    if n in bpy.data.objects: bpy.data.objects.remove(bpy.data.objects[n],do_unlink=True)
WH=mat('gardien blanc','f1f3f5',.42);CO=mat('gardien couleur','14244c',.42);O2=mat('gardien filet','f26a14',.42);bk=mat('gardien dos','1a1c22',.8);lac=mat('gardien lacet','d8c9a4',.8)
# --- jambière gauche : centre au milieu, haute de 0,74 ; l'extérieur est à gauche (+y)
def slab(z0,z1,wx,th,m,y=0,x=0,bend=0,p=.38): return pillow((x,y,(z0+z1)/2),(th,wx,(z1-z0)/2),m,rot(0,bend,0),p,28,12)
q=[slab(-.35,.37,.118,.040,bk,x=-.028)]
q+=[slab(.215,.375,.128,.036,WH,x=.014,bend=-4),slab(.285,.312,.129,.040,CO,x=.014,bend=-4),slab(.318,.330,.129,.040,O2,x=.014)]
for i,z in enumerate((.178,.124,.070)): q.append(slab(z-.030,z+.030,.129,.038,WH if i!=1 else CO,x=.018,p=.6))
q+=[slab(-.215,.044,.108,.036,WH,y=-.018,x=.018),slab(-.13,-.085,.109,.0385,CO,y=-.018,x=.018),slab(-.078,-.064,.109,.0385,O2,y=-.018,x=.018)]
q.append(pillow((.022,.108,-.085),(.036,.024,.135),WH,None,.5,20,14));q.append(pillow((.022,.108,-.085),(.0375,.0245,.018),CO,None,.5,20,8))
q+=[slab(-.300,-.205,.118,.038,WH,x=.026,bend=14,p=.5),slab(-.362,-.285,.100,.036,CO,x=.058,bend=34,p=.5)]
for z in(.25,-.02,-.16,-.27): q.append(tube([(-.04,-.112,z),(-.085,-.085,z),(-.095,0,z),(-.085,.085,z),(-.04,.112,z)],.007,bk,6,flat=.4))
jamb=join('jambiere',q)
# --- bouclier : plaque devant (x), main derrière
def plate(u,v):
    y=(u-.5)*2;z=(v-.5)*2;yy=.098*sg(y,1);zz=.172*z;return Vector((.022-.035*max(0,z-.45)**1.5-.012*y*y,yy*(1-.10*abs(z)**6),zz*(1-.06*abs(y)**6)))
q=[grid('pl',18,26,plate,WH,thick=.036)]
for z,h,m in((.115,.020,CO),(.088,.005,O2),(-.115,.020,CO),(-.088,.005,O2)): q.append(pillow((.0245-(.012 if z>.1 else 0),0,z),(.005,.094,h),m,rot(0,-8 if z>.1 else 0,0),.3,20,8))
q.append(pillow((.026,0,0),(.006,.055,.055),CO,None,.4,20,8))
for z in(.040,.0135,-.0135,-.040): q.append(pillow((-.020,.0,z),(.022,.040,.0135),CO,None,.6))
q.append(pillow((-.055,.0,.0),(.03,.042,.05),bk,None,.6));q.append(pillow((-.10,.0,.0),(.05,.05,.056),WH,None,.5))
boucl=join('bouclier',q)
# --- mitaine (main gauche) : paume vers l'avant, poche en haut vers l'extérieur
R1=.118
def bowl(u,v):
    a=u*2*math.pi;r=R1*v;return Vector((-.075*(1-v*v)-.004+.018*math.cos(a)*v,.035+r*1.0*math.sin(a),.055+r*1.18*math.cos(a)))
q=[grid('poche',30,8,bowl,bk,True,thick=.006)]
rimp=[bowl(i/48,1.02) for i in range(48)];q.append(tube(rimp,.017,CO,10,True))
for a in np.linspace(-.62,1.25,6): q.append(tube(spline([bowl((a)/(2*math.pi)%1,1)+Vector((.006,0,0)),bowl((a)/(2*math.pi)%1,.8)+Vector((.012,0,0)),bowl(a/(2*math.pi)%1,.45)+Vector((.014,0,0))],5),.0032,lac,6))
for v in(.86,.70,.54): q.append(tube([bowl((-.62+1.87*i/10)/(2*math.pi)%1,v)+Vector((.013,0,0)) for i in range(11)],.0032,lac,6))
q.append(pillow((-.012,.095,-.010),(.026,.030,.062),WH,rot(28,0,0),.5));q.append(pillow((-.010,-.058,.015),(.026,.034,.075),WH,rot(-10,0,0),.5))
q.append(pillow((-.030,.006,-.050),(.030,.062,.036),WH,None,.5))
q.append(pillow((-.030,.004,-.125),(.022,.098,.052),WH,None,.38,24,12));q.append(pillow((-.028,.004,-.125),(.0225,.0985,.012),CO,None,.38,24,8));q.append(pillow((-.028,.004,-.106),(.0225,.0985,.004),O2,None,.38,24,8))
q.append(pillow((-.075,.004,-.105),(.045,.055,.05),bk,None,.6))
for i in range(4): q.append(pillow((-.088,.004+.028*(i-1.5),.03),(.018,.013,.075),CO,rot(0,8,0),.6))
mit=join('mitaine',q)
# --- masque : coque pleine jusqu'au menton, grille en œil de chat
def mk(az,el):
    p=hs(az,el);d=abs(math.atan2(math.sin(az),math.cos(az)));
    # le bas du visage : la coque avance devant la bouche puis rejoint le menton
    k=max(0,min(1,(math.radians(8)-el)/math.radians(40)))*max(0,1-(d/1.75)**4)
    return p+Vector((.030*k*math.cos(az),.0,-.030*k))
def mrim(a):
    d=abs(math.degrees(math.atan2(math.sin(a),math.cos(a))));return math.radians(float(np.interp(d,[0,35,60,80,100,130,180],[-62,-60,-54,-44,-38,-34,-30])))
def hole(a,e):
    '''ouverture du visage, en œil de chat'''
    y=math.degrees(math.atan2(math.sin(a),math.cos(a)));z=math.degrees(e);return (abs(y)/46)**2.4+((z+13+ -.0035*y*y*-1)/29)**2 if True else 0
nu,nv=120,64;V=[];Fc=[]
for j in range(nv+1):
    for i in range(nu): a=i/nu*2*math.pi;r=mrim(a);e=r+(math.pi/2-.0005-r)*j/nv;V.append((mk(a,e)+(mk(a,e)-Vector((cx,0,cz)))*.012*(1/(1+math.exp(min(60,(hole(a,e)-1.25)*9)))),a,e))
for j in range(nv):
    for i in range(nu):
        i2=(i+1)%nu;m_=[(i,j),(i2,j),(i2,j+1),(i,j+1)];h=[hole(*V[b*nu+a][1:]) for a,b in m_]
        if min(h)>1: Fc.append(tuple(b*nu+a for a,b in m_))
o=obj('coque',[v[0] for v in V],Fc,WH);bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS')
for _ in range(4): bmesh.ops.smooth_vert(bm,verts=[v for v in bm.verts if v.is_boundary],factor=.5,use_axis_x=True,use_axis_y=True,use_axis_z=True)
bm.to_mesh(o.data);bm.free();o.data.materials.append(CO);o.data.materials.append(O2);o.data.materials.append(bk)
for p in o.data.polygons:
    c=p.center-Vector((cx,0,cz));az=math.degrees(math.atan2(abs(c.y),c.x));z=c.z
    p.material_index=1 if 62<az<150 and z<.055-.0006*(az-62) else 2 if 57<az<=62 and z<.058 else 0
s=o.modifiers.new('s','SOLIDIFY');s.thickness=.007;s.offset=-1;s.use_rim=True;bake_mods(o);q=[o]
def cp(y,z): a=R(y);e=R(z);p=mk(a,e);return p+(p-Vector((cx,0,cz))).normalized()*.010
def inh(y,z): return hole(R(y),R(z))<1.12
for z in(-34,-24,-14,-4,5):
    P=[cp(y,z) for y in np.linspace(-52,52,41) if inh(y,z)]
    if len(P)>3: q.append(tube(P,.0026,chrome,6))
for y in(-34,-23,-12,0,12,23,34):
    P=[cp(y,z) for z in np.linspace(-46,20,41) if inh(y,z)]
    if len(P)>3: q.append(tube(P,.0026,chrome,6))
edge=[]
for t in range(60):
    t=t/60*2*math.pi;y=46*sg(math.cos(t),2/2.4)*1.05;z=29*1.05*math.sin(t)-13-.0035*y*y
    edge.append(cp(y,z))
q.append(tube(edge,.0034,chrome,8,True))
q.append(tube(spline([hs(R(100),R(12),.02),hs(R(140),R(14),.03),hs(R(180),R(14),.03),hs(R(220),R(14),.03),hs(R(260),R(12),.02)],6),.006,bk,6,flat=.3))
masq=join('masque',q)
# --- palette de gardien : large jusqu'à mi-hauteur
def pal(u,v): a=u*2*math.pi;return Vector((.045*sg(math.cos(a),.3),.0125*sg(math.sin(a),.5),v))
pag=join('pale',[grid('pa',20,1,pal,WH,True,cap=True)])
for n in('casque','grille','gant','patin','manche','embout','palette'): pass
bpy.ops.wm.save_as_mainfile(filepath='/opt/w/p6.blend');print([o.name for o in bpy.data.objects if o.type=='MESH'])
