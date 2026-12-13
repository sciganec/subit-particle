#include <stdint.h>
#include <string.h>
#include <stdlib.h>
static uint64_t S[2];
static inline uint64_t nx(void){ uint64_t s1=S[0],s0=S[1]; S[0]=s0; s1^=s1<<23; S[1]=s1^s0^(s1>>18)^(s0>>5); return S[1]+s0; }
static inline double ur(void){ return (nx()>>11)*(1.0/9007199254740992.0); }
// mode 0 = neutral tag (genome ignored, rule S23), mode 1 = genome low 9 bits = survival mask
int run(int H,int W,int steps,int E,uint64_t seed,int mode,double mu,double capfrac,double dens,double dmort,int*hist,int*pop){
  S[0]=seed*0x9E3779B97F4A7C15ULL+1; S[1]=seed^0xD1B54A32D192ED03ULL; for(int i=0;i<20;i++)nx();
  int n=H*W; uint32_t*a=calloc(n,4),*b=calloc(n,4); int*cand=malloc(n*4); int cap=(int)(capfrac*n);
  for(int i=0;i<n;i++) if(ur()<dens){ uint32_t g=(0x0C|(uint32_t)((nx()&0x7F)<<9)); a[i]=0x10000|g; }
  int ep=0;
  for(int t=1;t<=steps;t++){
    int live=0,nb=0;
    for(int r=0;r<H;r++)for(int c=0;c<W;c++){ int i=r*W+c; int k=0; uint32_t par[3]; int np=0; int tox=0;
      for(int dr=-1;dr<=1;dr++)for(int dc=-1;dc<=1;dc++){ if(!dr&&!dc)continue; uint32_t v=a[((r+dr+H)%H)*W+((c+dc+W)%W)]; if(v){ if(np<3)par[np]=v; np++; tox+=(v>>9)&7; } }
      k=np;
      if(a[i]){ int g=a[i]&0xFFFF; int surv= mode? ((g>>k)&1) : 1; double dd=dmort; if(mode==2){ int res=(g>>12)&7; int ex=tox-res; if(ex>0) dd+=0.004*ex; } if(surv&&ur()>=dd){ b[i]=a[i]; live++; } else b[i]=0; }
      else if(k==3){ b[i]=0; cand[nb++]=i; /* parent recomputed below */ }
      else b[i]=0; }
    double p=1.0; if(live+nb>cap){ p=(double)(cap-live)/nb; if(p<0)p=0; }
    for(int j=0;j<nb;j++){ if(p<1.0&&ur()>=p)continue; int i=cand[j]; int r=i/W,c=i%W; uint32_t par[3]; int np=0;
      for(int dr=-1;dr<=1;dr++)for(int dc=-1;dc<=1;dc++){ if(!dr&&!dc)continue; uint32_t v=a[((r+dr+H)%H)*W+((c+dc+W)%W)]; if(v)par[np++]=v; }
      uint32_t g=par[nx()%3]&0xFFFF; if(mode==2){ double f=1.0-0.04*(((g>>9)&7)+((g>>12)&7)); if(ur()>=f) continue; } for(int bt=0;bt<16;bt++) if(ur()<mu) g^=1u<<bt; b[i]=0x10000|g; }
    uint32_t*tmp=a;a=b;b=tmp;
    if(t%E==0){ int*h=hist+(size_t)ep*65536; int cnt=0; for(int i=0;i<n;i++) if(a[i]){ h[a[i]&0xFFFF]++; cnt++; } pop[ep]=cnt; ep++; }
  }
  free(a);free(b);free(cand); return ep; }
