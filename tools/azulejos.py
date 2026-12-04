# azulejos e vizinhas do mapa por tecido, 16x16, na paleta do jogo
import sys,math
sys.path.insert(0,'E:/UFRGS/Doutorado/Jogo/tools')
import numpy as np
from PIL import Image,ImageDraw
from importar_arte_externa import MASTER_RGB
A='E:/UFRGS/Doutorado/Jogo/arte/'
P=np.array(MASTER_RGB)
def q(h):
    c=tuple(int(h[i:i+2],16) for i in(1,3,5)); return tuple(int(v) for v in P[((P-c)**2).sum(1).argmin()])
K='#1B1430'
base=Image.open(A+'mapa_tiles.png').convert('RGBA')
def tile(bg): im=Image.new('RGB',(16,16),q(bg)); return im,ImageDraw.Draw(im)
def salp(d,cor,n,s):
    r=np.random.default_rng(s)
    for x,y in r.integers(0,16,(n,2)): d.point((int(x),int(y)),q(cor))
def ci(d,x,y,r,f,o=None): d.ellipse((x-r,y-r,x+r,y+r),q(f),q(o) if o else None)
def wrap(d,x,y,r,f,o):
    for dx in(-16,0,16):
        for dy in(-16,0,16): ci(d,x+dx,y+dy,r,f,o)
def ondas(d,cor,per,amp,fase,passo):
    for y0 in range(-8,24,passo):
        for x in range(16): d.point((x,int(round(y0+amp*math.sin(2*math.pi*x/16*per+fase)))),q(cor))
def hexa(bg,lin,nuc):
    im,d=tile(bg)
    for dx in(-16,0,16):
        for dy in(-16,0,16):
            for cx,cy in((4,4),(12,12)):
                pts=[(cx+dx+6*math.cos(a),cy+dy+6*math.sin(a)) for a in [i*math.pi/3+.5 for i in range(6)]]
                d.polygon(pts,outline=q(lin)); d.point((cx+dx,cy+dy),q(nuc)); d.point((cx+dx+1,cy+dy),q(nuc))
    return im
def recolor(i,mapa):
    a=np.array(base.crop((i*16,0,i*16+16,16)).convert('RGB'));b=a.copy()
    for h1,h2 in mapa.items():
        b[(a==np.array(q(h1))).all(-1)]=q(h2)
    return Image.fromarray(b)
def estrada(c,l):
    im,d=tile(c)
    for y in(3,8,13): d.line((0,y,15,y),q(l))
    for x,y0,y1 in((5,0,3),(11,3,8),(3,8,13),(9,13,15)): d.line((x,y0,x,y1),q(l))
    return im
def portal(i,chao):
    a=np.array(base.crop((i*16,0,i*16+16,16)).convert('RGB')); b=np.array(chao).copy()
    yy,xx=np.mgrid[:16,:16]; m=(xx-7.5)**2+(yy-7.5)**2<=49; b[m]=a[m]; return Image.fromarray(b)
def cerca(bg,post,hl):
    im,d=tile(bg)
    for x in(2,7,12): d.rectangle((x,2,x+2,13),q(post),q(K)); d.point((x+1,4),q(hl))
    d.line((0,7,15,7),q(post)); d.line((0,9,15,9),q(K)); return im
def rio(f,c1,c2,fase):
    im,d=tile(f); ondas(d,c1,1,1.5,fase,5); ondas(d,c2,1,1.5,fase+2,8); return im
def bola(chao,f,o,h,r=6):
    im=chao.copy();d=ImageDraw.Draw(im);ci(d,8,8,r,f,o);ci(d,6,6,1,h);return im
T={}
def monta(t,lst,clinica=True): T[t]=lst
R=lambda i: base.crop((i*16,0,i*16+16,16)).convert('RGB')
# ---- cólon: o original, e fígado para o último trecho
fig=hexa('#A83A3A','#6E1E26','#F0B49A'); fv=fig.copy();d=ImageDraw.Draw(fv);ci(d,8,8,5,'#E8483F',K);ci(d,8,8,2,'#6E1E26')
monta('colon',[R(i) for i in range(16)]+[fig,fv])
# ---- mama
g,d=tile('#F0B49A');wrap(d,4,4,4,'#FFF7E6','#C87A5A');wrap(d,12,11,5,'#FBE0CF','#C87A5A')
du=g.copy();d=ImageDraw.Draw(du);ci(d,8,8,7,'#A62B6D',K);ci(d,8,8,5,'#E0559A');ci(d,8,8,2,K);d.point((8,8),q('#FFF7E6'))
col,d=tile('#E39A86');ondas(d,'#FBE0CF',1,2,0,4)
res,d=tile('#1F3F7A');d.rectangle((0,0,15,15),outline=q(K));d.rectangle((3,3,12,12),outline=q('#3A76C8'));d.point((7,7),q('#8EC5F2'))
gord=bola(res,'#FBE0CF',K,'#FFF7E6',7)
nec,d=tile('#4A3A52');salp(d,K,22,1);salp(d,'#8A7A86',14,2)
cal=nec.copy();d=ImageDraw.Draw(cal);d.polygon([(8,1),(13,7),(9,14),(3,9)],q('#F2C84B'),q(K));d.line((8,3,7,10),q('#FFF7E6'))
osso,d=tile('#FBE0CF');wrap(d,5,5,3,'#A83A3A','#E39A86');wrap(d,13,12,3,'#A83A3A','#E39A86');salp(d,'#FFF7E6',10,4)
op=osso.copy();d=ImageDraw.Draw(op);d.rectangle((5,1,10,14),q('#FFF7E6'),q(K));ci(d,8,3,3,'#FFF7E6',K)
es=estrada('#FFF7E6','#E39A86')
monta('mama',[g,es,du,cerca('#E39A86','#E8483F','#FBE0CF'),rio('#A83A3A','#E8483F','#F0B49A',0),rio('#A83A3A','#E8483F','#F0B49A',1.6),R(6),col,res,gord,nec,cal,R(12),R(13),portal(14,es),portal(15,es),osso,op])
# ---- pulmão
g,d=tile('#FBE0CF');wrap(d,4,4,4,'#FFF7E6','#E0559A');wrap(d,12,4,3,'#FFF7E6','#E0559A');wrap(d,8,12,4,'#FFF7E6','#E0559A')
alv=bola(g,'#F58FC0',K,'#FFF7E6',7);d=ImageDraw.Draw(alv);ci(d,10,10,2,'#E0559A')
cap,d=tile('#F0B49A')
for a in(0,8): d.line((a-2,0,a+10,15),q('#E8483F'));d.line((a+10,0,a-2,15),q('#A83A3A'))
lin,d=tile('#1F3F7A');wrap(d,4,4,3,'#3A76C8',K);wrap(d,12,12,3,'#3A76C8',K);wrap(d,12,4,2,'#8EC5F2',K)
ig=lin.copy();d=ImageDraw.Draw(ig);d.line((8,14,8,8),q('#F2C84B'),3);d.line((8,8,3,2),q('#F2C84B'),2);d.line((8,8,13,2),q('#F2C84B'),2)
cin,d=tile('#4A3A52')
for y in(2,7,12): d.line((1,y,9,y+1),q('#8A7A86'));d.line((9,y+2,15,y+2),q(K))
cic=cin.copy();d=ImageDraw.Draw(cic);d.line((2,2,13,13),q('#FBE0CF'),3);d.line((13,3,3,13),q('#E39A86'),2)
cor,d=tile('#F0B49A');ondas(d,'#C87A5A',1,2,0,8);ondas(d,'#C87A5A',2,1,2,8);salp(d,'#FBE0CF',10,3)
ast=cor.copy();d=ImageDraw.Draw(ast)
for k in range(8): d.line((8,8,8+7*math.cos(k*math.pi/4),8+7*math.sin(k*math.pi/4)),q('#3A76C8'))
ci(d,8,8,3,'#3A76C8',K)
es=estrada('#FFF7E6','#F0B49A')
monta('pulmao',[g,es,alv,cerca('#F0B49A','#2A8C86','#7FE0CC'),rio('#A83A3A','#E8483F','#F0B49A',0),rio('#A83A3A','#E8483F','#F0B49A',1.6),R(6),cap,lin,ig,cin,cic,R(12),R(13),portal(14,es),portal(15,es),cor,ast])
# ---- pele
g=hexa('#E39A86','#A8603A','#6E1E26')
cam=g.copy();d=ImageDraw.Draw(cam);ci(d,8,9,6,'#8A5A2A',K);d.line((8,9,8,1),q(K),2);d.point((6,7),q('#F2C84B'))
esp,d=tile('#C87A5A')
for y in range(0,16,4): d.line((0,y,15,y),q('#8A5A2A'))
for y in range(0,16,4):
    for x in range((y//4%2)*4,16,8): d.line((x,y,x,y+4),q('#8A5A2A'))
man,d=tile('#8A5A2A');wrap(d,4,5,4,'#FBE0CF','#E39A86');salp(d,'#E39A86',12,5);wrap(d,13,12,2,'#FBE0CF','#E39A86')
pel=man.copy();d=ImageDraw.Draw(pel);d.polygon([(4,14),(8,1),(11,14)],q('#4A3A52'),q(K));ci(d,8,13,4,'#E39A86',K)
sec,d=tile('#E8C48A');d.line((0,5,6,7,9,3,15,6),q('#A8603A'));d.line((4,15,7,10,12,12,15,11),q('#A8603A'));d.line((6,7,7,10),q('#A8603A'));salp(d,'#FFF7E6',8,6)
sol=sec.copy();d=ImageDraw.Draw(sol)
for k in range(8): d.line((8,8,8+7*math.cos(k*math.pi/4),8+7*math.sin(k*math.pi/4)),q('#F6D84A'))
ci(d,8,8,4,'#F6D84A','#A8603A')
pul,d=tile('#F58FC0');wrap(d,4,4,4,'#FBE0CF','#E0559A');wrap(d,12,11,4,'#FBE0CF','#E0559A')
br=pul.copy();d=ImageDraw.Draw(br);d.line((8,0,8,8),q('#A83A3A'),3);d.line((8,8,2,15),q('#A83A3A'),2);d.line((8,8,14,15),q('#A83A3A'),2)
es=estrada('#FBE0CF','#E39A86')
monta('pele',[g,es,cam,cerca('#C87A5A','#FBE0CF','#FFF7E6'),rio('#A83A3A','#E8483F','#F0B49A',0),rio('#A83A3A','#E8483F','#F0B49A',1.6),R(6),esp,man,pel,sec,sol,R(12),R(13),portal(14,es),portal(15,es),pul,br])
# ---- glia
g,d=tile('#33264F');ondas(d,'#4A3A6B',1,2,0,6);salp(d,'#8EC5F2',5,7);salp(d,'#E0559A',4,8)
nv=g.copy();d=ImageDraw.Draw(nv)
for k in range(6): d.line((8,8,8+7*math.cos(k*math.pi/3),8+7*math.sin(k*math.pi/3)),q('#F2C84B'))
ci(d,8,8,3,'#F2C84B',K);d.point((8,8),q(K))
fib,d=tile('#261B3D')
for k in range(-16,16,5): d.line((k,15,k+15,0),q('#E39A86'))
salp(d,'#3A76C8',8,9)
men,d=tile('#E0559A');ondas(d,'#FBE0CF',1,2,0,8);ondas(d,'#2A8C86',1,2,2,8)
vas=men.copy();d=ImageDraw.Draw(vas);d.rectangle((5,0,10,15),q('#E8483F'),q(K));d.line((7,0,7,15),q('#F0B49A'))
pal,d=tile('#261B3D')
for x in range(1,16,4): d.line((x,1,x,6),q('#A62B6D'),2);d.line((x+2,9,x+2,14),q('#A62B6D'),2)
tro=pal.copy();d=ImageDraw.Draw(tro);ci(d,8,8,6,'#A83A3A',K);ci(d,8,8,3,'#6E1E26');d.point((7,7),q('#E8483F'))
hem,d=tile('#F0B49A');ondas(d,'#C87A5A',2,2,0,8);salp(d,'#FFF7E6',8,10)
ne2=hem.copy();d=ImageDraw.Draw(ne2)
for k in range(6): d.line((8,7,8+7*math.cos(k*math.pi/3),7+7*math.sin(k*math.pi/3)),q('#8A5A2A'))
ci(d,8,7,3,'#F2C84B',K)
es=estrada('#FBE0CF','#4A3A6B')
monta('glia',[g,es,nv,cerca('#261B3D','#2A8C86','#7FE0CC'),rio('#FBE0CF','#E39A86','#FFF7E6',0),rio('#FBE0CF','#E39A86','#FFF7E6',1.6),recolor(6,{'#E8483F':'#FBE0CF','#A83A3A':'#FBE0CF','#F58FC0':'#FBE0CF'}),fib,men,vas,pal,tro,R(12),R(13),portal(14,es),portal(15,es),hem,ne2])
for t,l in T.items():
    assert len(l)==18
    im=Image.new('RGB',(288,16))
    for i,x in enumerate(l): im.paste(x,(i*16,0))
    im.save(A+f'mapa_tiles_{t}.png',optimize=True)
# ---- vizinhas 24x24, 2 quadros
def olhos(d,x,y,f): d.rectangle((x-4,y,x-3,y+1-f),q(K));d.rectangle((x+3,y,x+4,y+1-f),q(K))
def viz(t,f):
    im=Image.new('RGBA',(24,24));d=ImageDraw.Draw(im);o=q(K)
    if t=='mama': d.rounded_rectangle((4,5+f,19,22),3,q('#E39A86'),o);d.ellipse((9,1+f,14,7+f),q('#FFF7E6'),o);olhos(d,12,13+f,f)
    elif t=='pulmao': d.ellipse((2,5+f,21,22),q('#FBE0CF'),o);d.ellipse((7,12,16,20),q('#F58FC0'));olhos(d,12,10+f,f);d.line((12,2+f,12,5+f),q('#8EC5F2'),2)
    elif t=='pele': d.polygon([(6,4+f),(17,4+f),(22,13),(17,22),(6,22),(1,13)],q('#E8C48A'),o);d.line((6,4+f,10,9,17,8),q('#A8603A'));olhos(d,12,13+f,f)
    elif t=='glia':
        for k in range(7): a=k*2*math.pi/7-1.57;d.line((12,13,12+10*math.cos(a),13+(9+f)*math.sin(a)),o,4)
        for k in range(7): a=k*2*math.pi/7-1.57;d.line((12,13,12+10*math.cos(a),13+(9+f)*math.sin(a)),q('#3A76C8'),2)
        d.ellipse((5,7,19,20),q('#3A76C8'),o);olhos(d,12,12+f,f)
    return im
viz4=Image.new('RGBA',(48*4,24))
for i,t in enumerate(('mama','pulmao','pele','glia')):
    for f in(0,1): viz4.paste(viz(t,f),(i*48+f*24,0))
viz4.save(A+'mapa_vizinhas.png',optimize=True)
