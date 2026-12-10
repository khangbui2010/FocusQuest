import random, math
from PIL import Image
def H(s): s=s.lstrip('#'); return tuple(int(s[i:i+2],16) for i in (0,2,4))
OL=H('3a211f'); OL2=H('55302a')
TH1=H('f4d06a'); TH2=H('dba043'); TH3=H('b06c32'); TH4=H('7e4528')
MD1=H('e6c590'); MD2=H('cda26c'); MD3=H('a37649'); MD4=H('7a5434')
WD1=H('c88a52'); WD2=H('a06238'); WD3=H('6f4029'); WD4=H('472719')
RK1=H('c6bfae'); RK2=H('9d9788'); RK3=H('746f66'); RK4=H('4f4c49'); RK5=H('34322f')
MS1=H('9ccc54'); MS2=H('68a043'); MS3=H('427236')
F1=H('fff3b0'); F2=H('ffc84a'); F3=H('ff8a2a'); F4=H('d9442a')
IV1=H('f6ecd0'); IV2=H('d9c9a0'); IV3=H('a8946a')
OC1=H('d95b3a'); OC2=H('a83a2c'); OCY=H('e0a838')
HD1=H('e8c9a0'); HD2=H('c49a6c'); HD3=H('8f6a46')
G0=H('7cbc3c'); G1=H('62a336'); G2=H('9ad452'); G3=H('4a8a2e')
class Cv:
    def __init__(s,w,h):
        s.w=w;s.h=h;s.im=Image.new('RGBA',(w,h),(0,0,0,0));s.px=s.im.load()
    def set(s,x,y,c,a=255):
        if 0<=x<s.w and 0<=y<s.h: s.px[x,y]=tuple(c)+(a,)
    def get(s,x,y):
        if 0<=x<s.w and 0<=y<s.h: return s.px[x,y]
        return (0,0,0,0)
    def rect(s,x0,y0,x1,y1,c):
        for y in range(y0,y1+1):
            for x in range(x0,x1+1): s.set(x,y,c)
    def poly(s,pts,fn):
        ys=[p[1] for p in pts]; n=len(pts)
        for y in range(int(min(ys)),int(max(ys))+1):
            xs=[]
            for i in range(n):
                (x0,y0),(x1,y1)=pts[i],pts[(i+1)%n]
                if y0==y1: continue
                if min(y0,y1)<=y+0.5<max(y0,y1):
                    xs.append(x0+(y+0.5-y0)*(x1-x0)/(y1-y0))
            xs.sort()
            for i in range(0,len(xs)-1,2):
                for x in range(int(round(xs[i])),int(round(xs[i+1]))):
                    c=fn(x,y)
                    if c is not None: s.set(x,y,c)
    def ell(s,cx,cy,rx,ry,fn):
        for y in range(int(cy-ry)-1,int(cy+ry)+2):
            for x in range(int(cx-rx)-1,int(cx+rx)+2):
                if ((x+0.5-cx)/rx)**2+((y+0.5-cy)/ry)**2<=1:
                    c=fn(x,y)
                    if c is not None: s.set(x,y,c)
    def line(s,x0,y0,x1,y1,c):
        n=max(abs(x1-x0),abs(y1-y0),1)
        for i in range(n+1):
            s.set(round(x0+(x1-x0)*i/n),round(y0+(y1-y0)*i/n),c)
    def outline(s,col=OL):
        src=[[s.px[x,y][3]>0 for x in range(s.w)] for y in range(s.h)]
        for y in range(s.h):
            for x in range(s.w):
                if src[y][x]: continue
                for dx,dy in ((1,0),(-1,0),(0,1),(0,-1)):
                    xx,yy=x+dx,y+dy
                    if 0<=xx<s.w and 0<=yy<s.h and src[yy][xx]:
                        s.px[x,y]=col+(255,);break
    def shadow(s,cx,cy,rx,ry,a=90,col=(34,60,26)):
        for y in range(int(cy-ry)-1,int(cy+ry)+2):
            for x in range(int(cx-rx)-1,int(cx+rx)+2):
                if ((x+0.5-cx)/rx)**2+((y+0.5-cy)/ry)**2<=1:
                    if 0<=x<s.w and 0<=y<s.h and s.get(x,y)[3]==0: s.px[x,y]=col+(a,)
def noise(seed): 
    r=random.Random(seed); return r
