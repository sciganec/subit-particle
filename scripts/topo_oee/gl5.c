#include <stdint.h>
#include <stdlib.h>
static uint64_t S[2];
static inline uint64_t nx(void){ uint64_t s1=S[0],s0=S[1]; S[0]=s0; s1^=s1<<23; S[1]=s1^s0^(s1>>18)^(s0>>5); return S[1]+s0; }
static inline double ur(void){ return (nx()>>11)*(1.0/9007199254740992.0); }
/* Спільна еволюція правила і топології. Геном 16 біт: 0-8 маска виживання S(k), 9-10 ген сприйнятої розмірності d, 11-15 маска народження B(k=1..5).
 Виживання: k по nbd[d]. Народження: порожній сайт, k по nbd[nd-1] (повна 4D-околиця), батько — випадкий живий сусід, народження якщо (B_батька>>(k-1))&1.
 mode 0: тінь (геном інертний, S виживають, B=3 фіксоване); 1: еволюція правила, d фіксоване = initd; 2: еволюція правила і d. */
int run(int n,int steps,int E,uint64_t seed,int mode,double mu,double capfrac,double dens,double dmort,int*nbd,int nd,int initd,int*hist,int*pop,int*dh){
  S[0]=seed*0x9E3779B97F4A7C15ULL+1; S[1]=seed^0xD1B54A32D192ED03ULL; for(int i=0;i<20;i++)nx();
  uint32_t*a=calloc(n,4),*b=calloc(n,4); int*cand=malloc(n*4); int cap=(int)(capfrac*n); int*env=nbd+(size_t)(nd-1)*n*8;
  for(int i=0;i<n;i++) if(ur()<dens){ uint32_t d=(initd<0)?(nx()%nd):(uint32_t)initd; uint32_t B=4; for(int k=0;k<5;k++) if(ur()<0.3) B|=1u<<k; uint32_t g=((uint32_t)(nx()&0x1FF))|(d<<9)|(B<<11); a[i]=0x10000|g; }
  int ep=0;
  for(int t=1;t<=steps;t++){ int live=0,nbn=0;
    for(int i=0;i<n;i++){
      if(a[i]){ int g=a[i]&0xFFFF; int surv=1; if(mode){ int d=(mode==3)?1:((g>>9)&3); if(d>=nd)d=nd-1; int*L=nbd+((size_t)d*n+i)*8; int k=0; for(int m=0;m<8;m++) if(a[L[m]])k++; surv=(g>>k)&1; }
        if(surv&&ur()>=dmort){ b[i]=a[i]; live++; } else b[i]=0; }
      else { b[i]=0; int k=0; int*L=env+(size_t)i*8; for(int m=0;m<8;m++) if(a[L[m]])k++; if(k>=1) cand[nbn++]=i; } }
    double p=1.0; if(live+nbn>cap){ p=(double)(cap-live)/nbn; if(p<0)p=0; }
    for(int j=0;j<nbn;j++){ int i=cand[j]; uint32_t par[8]; int np=0; int*L=env+(size_t)i*8;
      for(int m=0;m<8;m++){ uint32_t v=a[L[m]]; if(v)par[np++]=v; }
      if(!np)continue; uint32_t pg=par[nx()%np]&0xFFFF; int ok;
      if(mode==0) ok=(np==3); else ok=(np>=1&&np<=5)&&((pg>>(11+np-1))&1);
      if(!ok)continue; if(p<1.0&&ur()>=p)continue;
      uint32_t g=pg; for(int bt=0;bt<16;bt++) if(bt<9||bt>10||mode>=2) if(ur()<mu) g^=1u<<bt; if(mode==1) g=(g&~(3u<<9))|((uint32_t)initd<<9);
      if(((g>>9)&3)>=(uint32_t)nd) g=(g&~(3u<<9))|((uint32_t)(nd-1)<<9); b[i]=0x10000|g; }
    uint32_t*tmp=a;a=b;b=tmp;
    if(t%E==0){ int*h=hist+(size_t)ep*65536; int cnt=0; for(int i=0;i<n;i++) if(a[i]){ h[a[i]&0xFFFF]++; dh[ep*4+((a[i]>>9)&3)]++; cnt++; } pop[ep]=cnt; ep++; }
  }
  free(a);free(b);free(cand); return ep; }
