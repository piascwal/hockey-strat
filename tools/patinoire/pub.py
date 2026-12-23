from PIL import Image
import sys,shutil
A=sys.argv[1]
for n,q in(('tour0',84),('tour1',84),('toit',78)): Image.open(f'/opt/w/out/{n}.png').convert('RGB').save(f'{A}/{n}.webp',quality=q,method=6)
for n in('tissu_home.webp','tissu_away.webp','visage.webp','joueur.bin'): shutil.copy('/opt/w/out/'+n,A+'/'+n)
Image.open('/opt/w/blend/extensions/.user/user_default/mpfb/data/eyes/materials/brownlight_eye.png').convert('RGB').resize((256,256),1).save(A+'/yeux.webp',quality=88)
