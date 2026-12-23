# Vêtements du public : logos effacés, zones à teindre (une couleur par personne).
from PIL import Image, ImageFilter
import numpy as np
D='/opt/w/blend/extensions/.user/user_default/mpfb/data/clothes/'
N=1024
def reg(*boxes):
    m=np.zeros((N,N),bool)
    for a,b,c,d in boxes: m[int(b*N):int(d*N),int(a*N):int(c*N)]=1
    return m
R={'female_casualsuit01':reg((0,0,1,.425),(.72,.56,1,.87)),'female_casualsuit02':reg((0,0,1,.425),(.72,.56,1,.87)),
'male_casualsuit02':reg((0,0,1,.41),(.73,0,1,.95)),'male_casualsuit04':reg((0,0,.7,.4),(.7,0,1,.43)),'male_casualsuit06':reg((0,0,1,.45)),
'male_casualsuit01':reg((0,.2,.34,1),(.72,.2,1,1)),'male_casualsuit05':reg((0,0,1,.55),(.6,.55,1,1)),'toigo_fisherman_sweater':reg((0,0,1,1))}
import glob
for k,m in R.items():
    p=(glob.glob(D+k+'/*diffuse.png') or glob.glob(D+k+'/shirt-knit.png'))[0]
    im=np.asarray(Image.open(p).convert('RGB').resize((N,N),1)).copy();ao=glob.glob(D+k+'/*_ao.png')
    if k in('male_casualsuit01','male_casualsuit05','toigo_fisherman_sweater') or not ao:
        L=im.mean(2);v=np.clip(L/np.percentile(L[m&(L>12)],60)*200,0,255)
    else: v=np.asarray(Image.open(ao[0]).convert('L').resize((N,N),1)).astype('f4')*.85
    im[m]=v[m][:,None].astype('u1')
    Image.fromarray(im).save(f'tex/{k}.png');Image.fromarray((m*255).astype('u1')).save(f'tex/{k}_m.png')
