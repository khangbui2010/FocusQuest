import sys, random, math
sys.path.insert(0,'.')
from sdvlib import *

def thatch_tone(t, x, y, rnd):
    # t in [-1,1] left->right ; light from top-left
    v=t
    if v<-0.45: c=TH1
    elif v<0.05: c=TH2
    elif v<0.55: c=TH3
    else: c=TH4
    return c

def draw_thatch_cone(cv, cx, ay, by, hw_base, seed, bandh=5, bottom_rag=True):
    rnd=random.Random(seed)
    def hw(y): 
        k=(y-ay)/max(1,(by-ay))
        return hw_base*(k**0.82)+0.6
    pts=[(cx,ay)]
    pts.append((cx+hw_base,by)); pts.append((cx-hw_base,by))
    def fn(x,y):
        h=hw(y)
        if abs(x+0.5-cx)>h: return None
        t=(x+0.5-cx)/h
        c=thatch_tone(t,x,y,rnd)
        # strand streaks
        k=int(round(t*(h/1.6)))
        if (k+y//3)%3==0 and rnd.random()<0.75:
            c={TH1:TH2,TH2:TH3,TH3:TH4,TH4:TH4}[c]
        elif (k+y//3)%4==1 and rnd.random()<0.35:
            c={TH1:TH1,TH2:TH1,TH3:TH2,TH4:TH3}[c]
        # layer bands
        rel=(y-ay)
        if rel>3 and rel%bandh==bandh-1: c={TH1:TH2,TH2:TH3,TH3:TH4,TH4:TH4}[c]
        elif rel>3 and rel%bandh==0 and rnd.random()<0.7: c={TH1:TH1,TH2:TH1,TH3:TH2,TH4:TH3}[c]
        if rnd.random()<0.06: c={TH1:TH2,TH2:TH1,TH3:TH2,TH4:TH3}[c]
        return c
    for y in range(ay,by+1):
        h=hw(y)
        for x in range(int(cx-h)-1,int(cx+h)+2):
            c=fn(x,y)
            if c: cv.set(x,y,c)
    if bottom_rag:
        # ragged hanging strands on bottom edge
        for x in range(int(cx-hw_base)+1,int(cx+hw_base)):
            if rnd.random()<0.55:
                t=(x-cx)/hw_base
                c=thatch_tone(t,x,by,rnd)
                cv.set(x,by+1,{TH1:TH2,TH2:TH3,TH3:TH4,TH4:TH4}[c])
                if rnd.random()<0.3: cv.set(x,by+2,TH4)

def wall_mud(cv,x0,y0,x1,y1,seed):
    rnd=random.Random(seed)
    for y in range(y0,y1+1):
        for x in range(x0,x1+1):
            t=(x-x0)/max(1,(x1-x0))
            c=MD1 if t<0.28 else (MD2 if t<0.75 else MD3)
            if rnd.random()<0.08: c=MD3 if c!=MD3 else MD4
            elif rnd.random()<0.05: c=MD1
            cv.set(x,y,c)
    # vertical wattle sticks
    for x in range(x0+2,x1,4):
        for y in range(y0,y1+1):
            if (y+x)%3!=0: cv.set(x,y,WD2 if (x-x0)<(x1-x0)*0.6 else WD3)
    # under-roof shadow
    for y in range(y0,min(y1,y0+2)+1):
        for x in range(x0,x1+1):
            cv.set(x,y,MD4 if y==y0 else MD3)

def hut_wisdom():
    cv=Cv(32,56)
    wall_mud(cv,6,28,25,49,11)
    for x in range(5,27):
        cv.set(x,49,RK3 if x%3 else RK2); cv.set(x,50,RK4)
    # door with hide flap (16px tall = taller than a villager)
    cv.rect(12,33,20,50,OL)
    cv.rect(13,34,19,50,(58,34,30))
    cv.rect(13,34,15,50,HD2); cv.rect(13,34,13,50,HD1)
    for y in range(36,49,3): cv.set(14,y,HD3); cv.set(15,y,HD3)
    cv.set(17,40,F3); cv.set(18,41,F2); cv.set(17,42,F2)
    cv.rect(11,33,11,50,WD3); cv.rect(21,33,21,50,WD3)
    cv.rect(11,32,21,32,WD2); cv.rect(11,31,21,31,WD1)
    # skull trophy above door
    cv.rect(15,29,17,30,IV1); cv.set(15,30,IV3); cv.set(17,30,IV3)
    # herb bundle
    for y in range(36,42): cv.set(23,y,MS2)
    cv.set(23,35,WD3); cv.set(22,38,MS1); cv.set(24,38,MS3); cv.set(23,42,OC1); cv.set(22,41,OC2)
    # log stool + woodpile
    cv.ell(8,48,2.4,1.8,lambda x,y: WD1 if y<48 else WD2); cv.set(8,48,WD3)
    draw_thatch_cone(cv,16,6,31,14.5,seed=3)
    cv.line(14,1,16,5,WD2); cv.line(18,1,16,5,WD2); cv.set(16,4,WD4)
    cv.outline()
    cv.shadow(16,51,15,3.2,90)
    return cv

def rock_shelter():
    cv=Cv(48,64)
    rnd=random.Random(21)
    pts=[(3,59),(1,44),(3,30),(8,19),(15,11),(24,7),(33,9),(40,15),(45,25),(47,38),(46,50),(45,59)]
    cx,cy=17,22
    def fn(x,y):
        d=math.hypot((x-cx)*0.9,(y-cy))
        v=d/42
        tone=RK1 if v<0.40 else (RK2 if v<0.62 else (RK3 if v<0.85 else RK4))
        # strata
        if (y+x//5)%7==0: tone={RK1:RK2,RK2:RK3,RK3:RK4,RK4:RK5}[tone]
        if (y+x//5)%7==1 and rnd.random()<0.5: tone={RK1:RK1,RK2:RK1,RK3:RK2,RK4:RK3}[tone]
        if rnd.random()<0.07: tone={RK1:RK2,RK2:RK3,RK3:RK2,RK4:RK3,RK5:RK4}[tone]
        return tone
    cv.poly(pts,fn)
    # moss as irregular blobs on the upper-left shoulder and the crown
    blobs=[(13,13,6.5,3.2),(24,9,5,2.4),(33,11,4.5,2.2),(8,24,3.2,5.2),(6,33,2.2,3.5),(40,19,3,2.6)]
    for (bx,by,rx,ry) in blobs:
        for y in range(int(by-ry)-1,int(by+ry)+2):
            for x in range(int(bx-rx)-1,int(bx+rx)+2):
                if cv.get(x,y)[3]==0: continue
                d=((x+0.5-bx)/rx)**2+((y+0.5-by)/ry)**2
                d+=rnd.random()*0.35
                if d<1:
                    cv.set(x,y,MS1 if (d<0.35 and (x+y)%3==0) else (MS2 if d<0.75 else MS3))
    # cave mouth
    mouth=[(14,58),(13,46),(15,39),(20,34),(26,33),(31,36),(34,43),(35,58)]
    def mfn(x,y):
        d=math.hypot((x-25)/9.0,(y-55)/16.0)
        if d<0.38: return F2
        if d<0.6: return F3
        if d<0.85: return (120,52,34)
        return (46,28,30)
    cv.poly(mouth,mfn)
    # fire glow embers & logs inside
    cv.rect(22,56,28,57,WD3); cv.rect(23,54,27,55,F1); cv.rect(24,52,26,53,F2)
    cv.set(25,51,F3); cv.set(25,50,F4)
    # mouth rim stones
    rim=[(13,58),(12,46),(14,38),(19,33),(26,31),(32,34),(35,42),(36,58)]
    for i in range(len(rim)-1):
        cv.line(rim[i][0],rim[i][1],rim[i+1][0],rim[i+1][1],RK1 if i%2 else RK2)
    for (x,y) in [(12,50),(12,44),(14,38),(18,34),(24,31),(30,32),(34,38),(36,46),(36,54)]:
        cv.ell(x,y,2.2,1.8,lambda a,b: RK1 if b<=y else RK2)
    # hide curtain hanging left of the mouth
    for y in range(36,58):
        for x in range(15,19):
            if y<36+ (x-15)*2+6: cv.set(x,y,HD1 if x==15 else (HD2 if x<18 else HD3))
    for y in range(38,56,3): cv.set(16,y,HD3)
    # mammoth tusks framing the entrance
    def tusk(x0,sign):
        for i in range(0,18):
            xx=x0+sign*int(round(4*math.sin(i/18*math.pi*0.9)))
            yy=57-i
            cv.set(xx,yy,IV1); cv.set(xx+sign,yy,IV2)
        cv.set(x0+sign*3,39,IV1)
    tusk(11,-1); tusk(37,1)
    # firewood pile to the right (log ends)
    for (x,y) in [(39,58),(42,58),(45,58),(40,55),(43,55),(41,52)]:
        cv.ell(x,y,2.3,2.0,lambda a,b: WD1 if (a-x)**2+(b-y)**2<2 else WD2)
        cv.set(x,y,WD3)
    cv.outline()
    cv.shadow(24,60,24,3.6,90)
    return cv

def granary():
    cv=Cv(32,48)
    rnd=random.Random(7)
    # stilts with rodent discs
    for sx in (7,13,19,25):
        cv.rect(sx-1,36,sx,44,WD2); cv.rect(sx-1,36,sx-1,44,WD1); cv.set(sx,44,WD3)
        cv.rect(sx-2,40,sx+1,40,RK2); cv.rect(sx-2,41,sx+1,41,RK4)
    # platform planks
    cv.rect(4,33,28,36,WD2); cv.rect(4,33,28,33,WD1); cv.rect(4,36,28,36,WD3)
    for x in range(6,28,4): cv.set(x,34,WD3); cv.set(x,35,WD3)
    # wicker body
    for y in range(22,33):
        for x in range(7,26):
            c=MD1 if (x+y)%4<2 else MD2
            if x>20: c=MD2 if (x+y)%4<2 else MD3
            cv.set(x,y,c)
    for y in range(22,25):
        for x in range(7,26): cv.set(x,y,MD3 if y==22 else MD2)
    for x in range(7,26,6): 
        for y in range(22,33): cv.set(x,y,WD2)
    # door hole + grain sheaves
    cv.rect(13,24,19,32,OL); cv.rect(14,25,18,32,(52,32,28))
    for y in range(27,31): cv.set(22,y,TH1 if y%2 else TH2)
    cv.set(22,26,TH2); cv.set(21,28,TH1); cv.set(23,29,TH1)
    # roof (hip) drawn as cone-ish with wider base
    draw_thatch_cone(cv,16,6,24,14.5,seed=9,bandh=4)
    # ladder
    for y in range(37,46,2):
        cv.rect(23,y,26,y,WD3)
    cv.rect(23,37,23,45,WD2); cv.rect(26,37,26,45,WD2)
    # baskets with grain
    for (bx,by) in [(4,42),(9,44)]:
        cv.ell(bx,by,3.2,2.4,lambda x,y: MD2 if (x+y)%2 else MD3)
        cv.ell(bx,by-1.2,2.6,1.2,lambda x,y: TH1 if (x+y)%3 else TH2)
    # sack
    cv.ell(28,43,2.6,2.8,lambda x,y: HD1 if x<28 else HD2); cv.set(28,40,WD3)
    cv.outline()
    cv.shadow(16,45,15,3,90)
    return cv

def campfire():
    cv=Cv(16,16)
    # stone ring
    for i in range(9):
        a=i/9*2*math.pi
        x=8+round(math.cos(a)*5); y=11+round(math.sin(a)*2.4)
        cv.ell(x,y,1.7,1.4,lambda a_,b_: RK1 if b_<y else RK2)
    # logs
    cv.line(4,12,11,10,WD2); cv.line(4,11,11,9,WD1); cv.line(11,12,4,10,WD3); cv.line(11,11,4,9,WD2)
    # flame
    flame=[(8,2),(10,5),(11,8),(10,10),(6,10),(5,8),(6,5)]
    def ffn(x,y):
        d=math.hypot((x-8)/3.2,(y-8)/6.5)
        if d<0.38: return F1
        if d<0.62: return F2
        if d<0.88: return F3
        return F4
    cv.poly(flame,ffn)
    cv.set(8,1,F3); cv.set(11,3,F2); cv.set(5,4,F3)
    cv.outline()
    cv.shadow(8,13,7,2,90)
    return cv

def standing_stone():
    cv=Cv(16,32)
    rnd=random.Random(5)
    pts=[(3,29),(1,20),(2,10),(3,6),(6,5),(7,2),(11,2),(12,5),(13,8),(13,20),(12,29)]
    def fn(x,y):
        t=(x-2)/11
        c=RK1 if t<0.28 else (RK2 if t<0.62 else RK3)
        if y%9==5 and rnd.random()<0.6: c={RK1:RK2,RK2:RK3,RK3:RK4}[c]
        if rnd.random()<0.09: c={RK1:RK2,RK2:RK3,RK3:RK4}[c]
        return c
    cv.poly(pts,fn)
    # crack
    for (x,y) in [(10,6),(10,7),(9,8),(9,9),(10,10)]: cv.set(x,y,RK4)
    # moss cap
    for (x,y) in [(7,3),(8,3),(9,3),(10,3),(4,6),(5,6),(8,4),(9,4)]: cv.set(x,y,MS2)
    cv.set(8,3,MS1); cv.set(9,3,MS1); cv.set(4,6,MS3)
    # ochre circle with centre dot
    ring=[(6,12),(7,11),(8,11),(9,11),(10,12),(5,13),(5,14),(5,15),(11,13),(11,14),(11,15),(6,16),(7,17),(8,17),(9,17),(10,16)]
    for (x,y) in ring: cv.set(x,y,OC1)
    cv.set(8,14,OCY)
    # painted bands
    for x in range(4,13): cv.set(x,21,OC2); cv.set(x,22,OC1) if x%2==0 else None
    for x in range(4,13): cv.set(x,25,OCY)
    # tied feather and ribbon
    cv.line(13,8,14,12,OC2); cv.line(14,12,14,15,OC1)
    cv.line(2,9,1,13,IV2); cv.set(1,14,IV1)
    # base stones
    for (x,y,r) in [(3,29,2.6),(8,30,3.2),(13,29,2.4),(1,28,1.4)]:
        cv.ell(x,y,r,1.9,lambda a,b: RK1 if b<=y else RK2)
    cv.set(7,28,MS2); cv.set(4,28,MS1)
    cv.outline()
    cv.shadow(8,31,8,2.0,90)
    return cv

if __name__=='__main__':
    out={'line_wisdom_l1_5':hut_wisdom(),'line_dwelling_l1_5':rock_shelter(),'line_provisions_l1_5':granary(),
         'line_hearth_l1_5':campfire(),'line_monument_l1_5':standing_stone()}
    for n,c in out.items():
        c.im.save(f'stone_{n}.png'); c.im.resize((c.w*6,c.h*6),Image.NEAREST).save(f'stone_{n}_x6.png')
    print({n:(c.w,c.h) for n,c in out.items()})
