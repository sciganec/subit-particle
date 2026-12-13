#include <stdint.h>
#include <string.h>
#include <stdlib.h>
static uint64_t S[2];
static inline uint64_t nx(void){ uint64_t s1=S[0],s0=S[1]; S[0]=s0; s1^=s1<<23; S[1]=s1^s0^(s1>>18)^(s0>>5); return S[1]+s0; }
static inline double ur(void){ return (nx()>>11)*(1.0/9007199254740992.0); }
/* Genelife-like CA with an evolvable neighbourhood graph (site-owned in-edges).
 genome: bits0-8 survival mask, bits9-11 rewire gene.
 mode 0: shadow  (genome inert, S always survive, constant rewiring rate rr*0.5)
 mode 1: evolution, heritable rewiring (rate = rr*gene/7)
 mode 3: evolution, static graph
 mode 4: evolution, non-heritable rewiring (constant rate rr*0.5) */
int run(int H,int W,int steps,int E,uint64_t seed,int mode,double mu,double capfrac,double dens,double dmort,double rr,int rad,double p0,double cost,int*hist,int*pop,double*lr){
  S[0]=seed*0x9E3779B97F4A7C15ULL+1; S[1]=seed^0xD1B54A32D192ED03ULL; for(int i=0;i<20;i++)nx();
  int n=H*W; uint32_t*a=calloc(n,4),*b=calloc(n,4); int*cand=malloc(n*4); int cap=(int)(capfrac*n);
  int*nb=malloc((size_t)n*8*4); uint8_t*isl=calloc((size_t)n*8,1);
  for(int r=0;r<H;r++)for(int c=0;c<W;c++){ int i=r*W+c,k=0; for(int dr=-1;dr<=1;dr++)for(int dc=-1;dc<=1;dc++){ if(!dr&&!dc)continue; nb[i*8+k++]=((r+dr+H)%H)*W+((c+dc+W)%W); } }
  if(p0>0) for(int i=0;i<n*8;i++) if(ur()<p0) nb[i]=nx()%n;
  for(int i=0;i<n;i++) if(ur()<dens){ uint32_t g=(0x0C|(uint32_t)((nx()&0x7F)<<9)); a[i]=0x10000|g; }
  int ep=0;
  for(int t=1;t<=steps;t++){
    if(mode!=3) for(int i=0;i<n;i++){ double q; if(mode==1){ if(!a[i])continue; q=rr*(((a[i]>>9)&7)/7.0);} else { if(mode==4&&!a[i])continue; q=rr*0.5; }
      if(ur()<q){ int j=nx()&7; int r=i/W,c=i%W; int dr=(int)(nx()%(2*rad+1))-rad, dc=(int)(nx()%(2*rad+1))-rad; int t2=((r+dr+H)%H)*W+((c+dc+W)%W); nb[i*8+j]=t2; isl[i*8+j]=1; } }
    int live=0,nbn=0;
    for(int i=0;i<n;i++){ int k=0; for(int m=0;m<8;m++) if(a[nb[i*8+m]]) k++;
      if(a[i]){ int g=a[i]&0xFFFF; int surv= mode? ((g>>k)&1) : 1; double dm2=dmort+((mode==1)?cost*(((g>>9)&7)/7.0):0.0); if(surv&&ur()>=dm2){ b[i]=a[i]; live++; } else b[i]=0; }
      else if(k==3){ b[i]=0; cand[nbn++]=i; } else b[i]=0; }
    double p=1.0; if(live+nbn>cap){ p=(double)(cap-live)/nbn; if(p<0)p=0; }
    for(int j=0;j<nbn;j++){ if(p<1.0&&ur()>=p)continue; int i=cand[j]; uint32_t par[8]; int np=0;
      for(int m=0;m<8;m++){ uint32_t v=a[nb[i*8+m]]; if(v)par[np++]=v; }
      uint32_t g=par[nx()%np]&0xFFFF; for(int bt=0;bt<12;bt++) if(ur()<mu) g^=1u<<bt; b[i]=0x10000|g; }
    uint32_t*tmp=a;a=b;b=tmp;
    if(t%E==0){ int*h=hist+(size_t)ep*65536; int cnt=0; for(int i=0;i<n;i++) if(a[i]){ h[a[i]&0xFFFF]++; cnt++; } pop[ep]=cnt; long s=0; for(int i=0;i<n*8;i++) s+=isl[i]; lr[ep]=(double)s/(n*8.0); ep++; }
  }
  free(a);free(b);free(cand);free(nb);free(isl); return ep; }
