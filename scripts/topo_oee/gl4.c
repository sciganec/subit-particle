#include <stdint.h>
#include <stdlib.h>
static uint64_t S[2];
static inline uint64_t nx(void){ uint64_t s1=S[0],s0=S[1]; S[0]=s0; s1^=s1<<23; S[1]=s1^s0^(s1>>18)^(s0>>5); return S[1]+s0; }
static inline double ur(void){ return (nx()>>11)*(1.0/9007199254740992.0); }
/* Genelife-подібний CA на графі змінного степеня (CSR). Кількість живих сусідів нормується: k8=round(8k/deg).
 mode 0 тінь (геном інертний), 1 еволюція. */
int run(int n,int steps,int E,uint64_t seed,int mode,double mu,double capfrac,double dens,double dmort,int*st,int*lst,int*hist,int*pop){
  S[0]=seed*0x9E3779B97F4A7C15ULL+1; S[1]=seed^0xD1B54A32D192ED03ULL; for(int i=0;i<20;i++)nx();
  uint32_t*a=calloc(n,4),*b=calloc(n,4); int*cand=malloc(n*4); int cap=(int)(capfrac*n);
  for(int i=0;i<n;i++) if(ur()<dens) a[i]=0x10000|(uint32_t)(nx()&0x1FF);
  int ep=0;
  for(int t=1;t<=steps;t++){ int live=0,nbn=0;
    for(int i=0;i<n;i++){ int d=st[i+1]-st[i],k=0; for(int m=st[i];m<st[i+1];m++) if(a[lst[m]])k++; int k8=(8*k+d/2)/d;
      if(a[i]){ int g=a[i]&0xFFFF; int surv= mode? ((g>>k8)&1):1; if(surv&&ur()>=dmort){ b[i]=a[i]; live++; } else b[i]=0; }
      else { b[i]=0; if(k8==3) cand[nbn++]=i; } }
    double p=1.0; if(live+nbn>cap){ p=(double)(cap-live)/nbn; if(p<0)p=0; }
    for(int j=0;j<nbn;j++){ if(p<1.0&&ur()>=p)continue; int i=cand[j]; uint32_t par[16]; int np=0;
      for(int m=st[i];m<st[i+1];m++){ uint32_t v=a[lst[m]]; if(v&&np<16)par[np++]=v; }
      if(!np)continue; uint32_t g=par[nx()%np]&0xFFFF; for(int bt=0;bt<9;bt++) if(ur()<mu) g^=1u<<bt; b[i]=0x10000|g; }
    uint32_t*tmp=a;a=b;b=tmp;
    if(t%E==0){ int*h=hist+(size_t)ep*65536; int cnt=0; for(int i=0;i<n;i++) if(a[i]){ h[a[i]&0xFFFF]++; cnt++; } pop[ep]=cnt; ep++; }
  }
  free(a);free(b);free(cand); return ep; }
