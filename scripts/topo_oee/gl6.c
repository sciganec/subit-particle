#include <stdint.h>
#include <stdlib.h>
static uint64_t S[2];
static inline uint64_t nx(void){ uint64_t s1=S[0],s0=S[1]; S[0]=s0; s1^=s1<<23; S[1]=s1^s0^(s1>>18)^(s0>>5); return S[1]+s0; }
static inline double ur(void){ return (nx()>>11)*(1.0/9007199254740992.0); }
/* Genelife-подібний CA на довільному графі валентності 8, заданому ззовні.
 nbd: nd списків сусідства по n*8. mode 0: тінь (геном інертний, виживають усі); 1: еволюція на графі nbd[0];
 mode 2: ген «сприйнятої розмірності» d (біти 9-10): виживання рахується по nbd[d]; народження й батьки — по nbd[nd-1].
 initd<0: випадкове d, інакше фіксоване початкове.  У режимі 0 при nd>1 d дрейфує нейтрально. */
int run(int n,int steps,int E,uint64_t seed,int mode,double mu,double capfrac,double dens,double dmort,int*nbd,int nd,int initd,int*hist,int*pop,int*dh,double M,double diff,double*cons){
  S[0]=seed*0x9E3779B97F4A7C15ULL+1; S[1]=seed^0xD1B54A32D192ED03ULL; for(int i=0;i<20;i++)nx();
  uint32_t*a=calloc(n,4),*b=calloc(n,4); double*r=calloc(n,8); int*cand=malloc(n*4); int cap=(int)(capfrac*n);
  for(int i=0;i<n;i++) if(ur()<dens){ uint32_t d=initd<0?(nx()%nd):(uint32_t)initd; uint32_t g=((uint32_t)(nx()&0x1FF)|(d<<9)); a[i]=0x10000|g; }
  { int al=0; for(int i=0;i<n;i++) if(a[i]) al++; double rest=M*n-al; if(rest<0) rest=0; for(int i=0;i<n;i++) r[i]=rest/n; }
  int ep=0; int*env=nbd+(size_t)(nd-1)*n*8;
  for(int t=1;t<=steps;t++){ int live=0,nbn=0;
    if(diff>0) for(int q=0;q<n;q++){ int x=nx()%n, y=env[(size_t)x*8+(nx()&7)]; double d=diff*(r[x]-r[y]); r[x]-=d; r[y]+=d; }
    for(int i=0;i<n;i++){
      if(a[i]){ int g=a[i]&0xFFFF; int surv=1; if(mode){ int d= mode==2? ((g>>9)&3):0; if(d>=nd)d=nd-1; int*L=nbd+((size_t)d*n+i)*8; int k=0; for(int m=0;m<8;m++) if(a[L[m]])k++; surv=(g>>k)&1; }
        if(surv&&ur()>=dmort){ b[i]=a[i]; live++; } else { b[i]=0; r[i]+=1.0; } }
      else { int k=0; int*L=env+(size_t)i*8; for(int m=0;m<8;m++) if(a[L[m]])k++; b[i]=0; if(k==3 && r[i]>=1.0) cand[nbn++]=i; } }
    double p=1.0;
    for(int j=0;j<nbn;j++){ if(p<1.0&&ur()>=p)continue; int i=cand[j]; uint32_t par[8]; int np=0; int*L=env+(size_t)i*8;
      for(int m=0;m<8;m++){ uint32_t v=a[L[m]]; if(v)par[np++]=v; }
      uint32_t g=par[nx()%np]&0xFFFF; for(int bt=0;bt<11;bt++) if(ur()<mu) g^=1u<<bt; if(((g>>9)&3)>=(uint32_t)nd) g=(g&~(3u<<9))|((uint32_t)(nd-1)<<9); b[i]=0x10000|g; r[i]-=1.0; }
    uint32_t*tmp=a;a=b;b=tmp;
    if(t%E==0){ int*h=hist+(size_t)ep*65536; int cnt=0; for(int i=0;i<n;i++) if(a[i]){ h[a[i]&0xFFFF]++; dh[ep*4+((a[i]>>9)&3)]++; cnt++; } pop[ep]=cnt; ep++; }
  }
  { double tot=0; for(int i=0;i<n;i++){ tot+=r[i]; if(a[i]) tot+=1.0; } *cons=tot/n; }
  free(a);free(b);free(cand);free(r); return ep; }
