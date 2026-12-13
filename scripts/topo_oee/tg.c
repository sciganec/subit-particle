#include <stdint.h>
#include <stdlib.h>
#include <math.h>
static uint64_t S[2];
static inline uint64_t nx(void){ uint64_t s1=S[0],s0=S[1]; S[0]=s0; s1^=s1<<23; S[1]=s1^s0^(s1>>18)^(s0>>5); return S[1]+s0; }
static inline double ur(void){ return (nx()>>11)*(1.0/9007199254740992.0); }
/* T6: функціональні зв'язки. Ребра сайту = канали фуражування; ген f: скільки ребер (0..8) агент використовує для їжі,
   ген w: імовірність перев'язки ребра (rr*w/7). Ресурс неоднорідний (плями). mode 1 = w діє; 0 = перев'язка вимкнена; 2 = w нейтральний (постійна ймовірність rr/2). */
int run(int H,int W,int steps,int E,uint64_t seed,int mode,double mu,double rr,int rad,double patch,int K,double wc,int worst,int*wh,int*fh,double*stat){
  S[0]=seed*0x9E3779B97F4A7C15ULL+1; S[1]=seed^0xD1B54A32D192ED03ULL; for(int i=0;i<20;i++)nx();
  int n=H*W; float*R=malloc(n*4),*Rm=malloc(n*4); int*nb=malloc((size_t)n*32); uint8_t*isl=calloc((size_t)n*8,1);
  float*e=calloc(n,4); uint8_t*al=calloc(n,1),*w=calloc(n,1),*f=calloc(n,1),*al2=calloc(n,1),*w2=calloc(n,1),*f2=calloc(n,1); float*e2=calloc(n,4);
  double ph=ur()*6.28,ph2=ur()*6.28;
  for(int r=0;r<H;r++)for(int c=0;c<W;c++){ int i=r*W+c,k=0; Rm[i]=0.5f+(float)patch*0.5f*(float)(sin(r*0.4+ph)*sin(c*0.4+ph2)); if(Rm[i]<0.02f)Rm[i]=0.02f; R[i]=Rm[i];
    for(int dr=-1;dr<=1;dr++)for(int dc=-1;dc<=1;dc++){ if(!dr&&!dc)continue; nb[i*8+k++]=((r+dr+H)%H)*W+((c+dc+W)%W); } }
  for(int i=0;i<n;i++) if(ur()<0.2){ al[i]=1; e[i]=0.6f; w[i]=nx()&7; f[i]=nx()&7; }
  int ep=0;
  for(int t=1;t<=steps;t++){
    for(int i=0;i<n;i++) R[i]+=0.05f*(Rm[i]-R[i]);
    if(mode) for(int i=0;i<n;i++){ if(!al[i])continue; double q= (mode==1||mode==3)? rr*w[i]/7.0 : rr*0.5;
      if(ur()<q){ int j=nx()&7; if(worst&&mode==3){ float mn=1e9f; for(int m=0;m<8;m++){ float v=R[nb[i*8+m]]; if(v<mn){mn=v;j=m;} } } int r=i/W,c=i%W; int dr=(int)(nx()%(2*rad+1))-rad,dc=(int)(nx()%(2*rad+1))-rad; int tg=((r+dr+H)%H)*W+((c+dc+W)%W); if(mode==3){ for(int z=0;z<K-1;z++){ int dr2=(int)(nx()%(2*rad+1))-rad,dc2=(int)(nx()%(2*rad+1))-rad; int t2=((r+dr2+H)%H)*W+((c+dc2+W)%W); if(R[t2]>R[tg])tg=t2; } } nb[i*8+j]=tg; isl[i*8+j]=1; } }
    for(int i=0;i<n;i++){ if(!al[i])continue; int best=i; float bv=R[i]; for(int m=0;m<f[i]&&m<8;m++){ int s=nb[i*8+m]; if(R[s]>bv){bv=R[s];best=s;} }
      float tk=R[best]<0.3f?R[best]:0.3f; R[best]-=tk; e[i]+=tk-0.03f-0.004f*f[i]-((mode==1||mode==3)?(float)wc*w[i]:0.f); }
    for(int i=0;i<n;i++){ if(al[i]&&e[i]<=0) al[i]=0; }
    for(int i=0;i<n;i++){ al2[i]=al[i]; w2[i]=w[i]; f2[i]=f[i]; e2[i]=e[i]; }
    for(int i=0;i<n;i++){ if(!al[i]||e[i]<1.0f)continue; int j=nb[i*8+(nx()&7)]; if(al2[j])continue;
      al2[j]=1; e2[j]=0.4f; e2[i]-=0.5f; w2[j]=w[i]; f2[j]=f[i];
      if(ur()<mu){ int d=(nx()&1)?1:-1; int v=w2[j]+d; if(v<0)v=0; if(v>7)v=7; w2[j]=v; } if(ur()<mu){ int d=(nx()&1)?1:-1; int v=f2[j]+d; if(v<0)v=0; if(v>8)v=8; f2[j]=v; } }
    uint8_t*p; float*q; p=al;al=al2;al2=p; p=w;w=w2;w2=p; p=f;f=f2;f2=p; q=e;e=e2;e2=q;
    if(t%E==0){ int cnt=0; double sw=0,sf=0,se=0; for(int i=0;i<n;i++) if(al[i]){ cnt++; sw+=w[i]; sf+=f[i]; se+=e[i]; wh[ep*8+w[i]]++; fh[ep*9+f[i]]++; }
      long s=0; for(int i=0;i<n*8;i++) s+=isl[i]; stat[ep*5]=cnt; stat[ep*5+1]=cnt?sw/cnt:0; stat[ep*5+2]=cnt?sf/cnt:0; stat[ep*5+3]=(double)s/(n*8.0); stat[ep*5+4]=cnt?se/cnt:0; ep++; }
  }
  return ep; }
