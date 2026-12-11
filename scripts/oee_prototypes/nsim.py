import numpy as np, sys, json, time
NI,H,NO=8,8,5
NW=NI*H+H*H+H+H*NO+NO
def smooth_noise(G,rng,k=4):
    a=rng.random((G,G)).astype(np.float32)
    for _ in range(k):
        a=(a+np.roll(a,1,0)+np.roll(a,-1,0)+np.roll(a,1,1)+np.roll(a,-1,1))/5
    a=(a-a.min())/(a.max()-a.min()+1e-9)
    return a
PROBES=np.array([
 [1.0, 0.5,0,0,0,0,0,0.5],[1.0,-0.5,0,0,0,0,0,0.5],[1.0,0,0.5,0,0,0,0,0.5],[1.0,0,-0.5,0,0,0,0,0.5],
 [0.1,0,0,0,0,0,0,0.5],[0.5,0,0,0.6,0,0,0,0.5],[0.5,0,0,0,0.6,0,0,0.5],[0.5,0,0,0,0,0,0,0.2]],dtype=np.float32)
def unpack(w):
    n=w.shape[0]; p=0
    Wi=w[:,p:p+NI*H].reshape(n,NI,H); p+=NI*H
    Wh=w[:,p:p+H*H].reshape(n,H,H); p+=H*H
    b=w[:,p:p+H]; p+=H
    Wo=w[:,p:p+H*NO].reshape(n,H,NO); p+=H*NO
    bo=w[:,p:p+NO]
    return Wi,Wh,b,Wo,bo
def forward(w,inp,h):
    Wi,Wh,b,Wo,bo=unpack(w)
    hn=np.tanh(np.einsum('ni,nih->nh',inp,Wi)+np.einsum('nh,nhk->nk',h,Wh)+b)
    out=np.einsum('nh,nho->no',hn,Wo)+bo
    return hn,out
def descriptors(w):
    n=w.shape[0]; K=len(PROBES)
    Wi,Wh,b,Wo,bo=unpack(w)
    hs=np.tanh(np.einsum('ki,nih->nkh',PROBES,Wi)+b[:,None,:])
    out=np.einsum('nkh,nho->nko',hs,Wo)+bo[:,None,:]
    mv=np.tanh(out[:,:,:2]); eat=1/(1+np.exp(-out[:,:,2])); em=1/(1+np.exp(-out[:,:,3:5]))
    d0=eat.mean(1); d1=np.sqrt((mv**2).sum(2)).mean(1)/1.4142
    d2=((mv[:,0,0]-mv[:,1,0])+(mv[:,2,1]-mv[:,3,1]))/4*0.5+0.5   # gradient following in [0,1]
    d3=em[:,:,0].mean(1); d4=em[:,:,1].mean(1)
    return np.stack([d0,d1,np.clip(d2,0,1),d3,d4],1)
def niche_key(d,nb=4):
    q=np.minimum((d*nb).astype(int),nb-1)
    k=np.zeros(len(d),dtype=np.int64)
    for j in range(d.shape[1]): k=k*nb+q[:,j]
    return k
def run(seed,steps,shadow=False,rates=None,cap=12000,G=128,n0=3000,mutsig=0.05,Erep=10.0,dmax=0.25,base=0.06,cm=0.06,ce=0.03,regrow=0.02,E=100,thr=20,burn=0.4,sample=4000,verbose=False):
    rng=np.random.default_rng(seed)
    Rmax=(0.3+1.5*smooth_noise(G,rng)).astype(np.float32); R=Rmax.copy(); C=np.zeros((4,G,G),np.float32)
    x=np.zeros(cap,np.float32); y=np.zeros(cap,np.float32); en=np.zeros(cap,np.float32); h=np.zeros((cap,H),np.float32)
    w=np.zeros((cap,NW),np.float32); alive=np.zeros(cap,bool)
    x[:n0]=rng.random(n0)*G; y[:n0]=rng.random(n0)*G; en[:n0]=5.0; w[:n0]=rng.normal(0,0.6,(n0,NW)); alive[:n0]=True
    hist=[]; rec=[]; pers_hist=[]; ever=set(); newc=0; first={}
    births=deaths=0; intake=0.0; tcnt=0
    qb=rates['b'] if rates else None; qd=rates['d'] if rates else None
    epoch_b=epoch_d=epoch_alive=0
    for t in range(1,steps+1):
        idx=np.flatnonzero(alive); n=len(idx)
        if n==0: break
        if not shadow:
            ix=x[idx].astype(np.int64)%G; iy=y[idx].astype(np.int64)%G
            r=R[ix,iy]; gx=(R[(ix+1)%G,iy]-R[(ix-1)%G,iy])/2; gy=(R[ix,(iy+1)%G]-R[ix,(iy-1)%G])/2
            cc=C[:,ix,iy].T
            inp=np.stack([r,gx*4,gy*4,np.clip(cc[:,0],0,2),np.clip(cc[:,1],0,2),np.clip(cc[:,2],0,2),np.clip(cc[:,3],0,2),en[idx]/Erep],1).astype(np.float32)
            hn,out=forward(w[idx],inp,h[idx]); h[idx]=hn
            mv=np.tanh(out[:,:2]); eat=1/(1+np.exp(-out[:,2])); em=1/(1+np.exp(-out[:,3:5]))
            x[idx]=(x[idx]+mv[:,0]*0.8)%G; y[idx]=(y[idx]+mv[:,1]*0.8)%G
            ix=x[idx].astype(np.int64)%G; iy=y[idx].astype(np.int64)%G
            cell=ix*G+iy
            dem=eat*dmax; D=np.bincount(cell,dem,minlength=G*G).reshape(G,G)
            sup=np.minimum(1.0,R/np.maximum(D,1e-9))
            got=dem*sup[ix,iy]
            R-=np.bincount(cell,got,minlength=G*G).reshape(G,G)*1.0
            R=np.maximum(R,0)
            en[idx]+=got*2.0-base-cm*(mv**2).sum(1)-ce*em.sum(1)
            intake+=float(got.sum())/n; tcnt+=1
            for k in range(2):
                C[k]+=np.bincount(cell,em[:,k]*0.1,minlength=G*G).reshape(G,G)
            R+=regrow*(Rmax-R)
            L=(np.roll(C,1,1)+np.roll(C,-1,1)+np.roll(C,1,2)+np.roll(C,-1,2)-4*C)
            C=np.maximum(C*0.97+0.1*L,0)
            dead=idx[en[idx]<=0]
        else:
            ph=min((t-1)//rates['E'],len(qd)-1)
            dead=idx[rng.random(n)<qd[ph]]
            x[idx]=(x[idx]+rng.normal(0,1,n).astype(np.float32))%G
        if len(dead): alive[dead]=False; deaths+=len(dead); epoch_d+=len(dead)
        idx2=np.flatnonzero(alive); n2=len(idx2)
        if shadow:
            ph=min((t-1)//rates['E'],len(qb)-1)
            par=idx2[rng.random(n2)<qb[ph]]
        else:
            par=idx2[en[idx2]>Erep]
        if len(par):
            free=np.flatnonzero(~alive)
            m=min(len(par),len(free))
            if m>0:
                par=par[:m]; ch=free[:m]
                w[ch]=w[par]+rng.normal(0,mutsig,(m,NW)).astype(np.float32)
                x[ch]=(x[par]+rng.normal(0,0.5,m))%G; y[ch]=(y[par]+rng.normal(0,0.5,m))%G
                if not shadow: en[par]*=0.5; en[ch]=en[par]
                else: en[ch]=5.0
                h[ch]=0; alive[ch]=True; births+=m; epoch_b+=m
        epoch_alive+=n
        if t%E==0:
            idn=np.flatnonzero(alive)
            if len(idn)==0: break
            sub=rng.choice(idn,min(sample,len(idn)),replace=False)
            d=descriptors(w[sub]); key=niche_key(d)
            u,c=np.unique(key,return_counts=True)
            cur={int(k) for k,v in zip(u,c) if v>=thr*len(sub)/sample*1.0}
            pers_hist.append(cur)
            rec.append(dict(t=t,pop=int(len(idn)),b=epoch_b/max(epoch_alive,1),d=epoch_d/max(epoch_alive,1),
                            intake=intake/max(tcnt,1),dm=[round(float(v),3) for v in d.mean(0)],nic=len(u),pers_now=len(cur)))
            epoch_b=epoch_d=epoch_alive=0; intake=0.0; tcnt=0
            if verbose: print(rec[-1],flush=True)
    # persistent: niche present in >=8 of last 10 samples
    P=len(pers_hist); stable=[]
    for i in range(P):
        win=pers_hist[max(0,i-9):i+1]
        if len(win)<10: stable.append(set()); continue
        cnt={}
        for s in win:
            for k in s: cnt[k]=cnt.get(k,0)+1
        stable.append({k for k,v in cnt.items() if v>=8})
    bi=int(burn*P); seen=set(); fnew=0; late=0
    for i in range(P):
        for k in stable[i]:
            if k not in seen:
                seen.add(k)
                if i>=bi: fnew+=1
    last=len(stable[-1]) if stable else 0
    rb=[r['b'] for r in rec]; rd=[r['d'] for r in rec]
    return dict(rec=rec,fnew=fnew,pers_end=last,pers_ever=len(seen),b=rb,d=rd,
                pop_end=rec[-1]['pop'] if rec else 0,intake_end=float(np.mean([r['intake'] for r in rec[-5:]])) if rec else 0,dm_end=rec[-1]['dm'] if rec else None)
if __name__=='__main__':
    seed=int(sys.argv[1]); steps=int(sys.argv[2])
    t0=time.time(); a=run(seed,steps,verbose=True); print('time',round(time.time()-t0,1),'fnew',a['fnew'],'pers_end',a['pers_end'],'ever',a['pers_ever'])
