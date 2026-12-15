#include <stdint.h>
#include <stdlib.h>
static uint64_t S[2];
static inline uint64_t nx(void){ uint64_t s1=S[0],s0=S[1]; S[0]=s0; s1^=s1<<23; S[1]=s1^s0^(s1>>18)^(s0>>5); return S[1]+s0; }
static inline double ur(void){ return (nx()>>11)*(1.0/9007199254740992.0); }
/* Екологія зі збереженням матерії: сума вільного ресурсу r і живих (по 1 одиниці біомаси) стала.
 Народження в порожньому сайті потребує r>=1 (споживається); смерть повертає 1 одиницю; дифузія r по ребрах парна (зберігає суму).
 Решта як у eco.c (броня/атака). mode 0: тінь. Повертає 1000*(sum r + alive) наприкінці для перевірки збереження. */
long run(int n,int steps,int E,uint64_t seed,int mode,double mu,double c,double birth,double dmort,int*nbd,int*keys,double M,double diff,int wev,int rad){
  S[0]=seed*0x9E3779B97F4A7C15ULL+1; S[1]=seed^0xD1B54A32D192ED03ULL; for(int i=0;i<20;i++)nx();
  uint32_t*g=calloc(n,4); double*r=calloc(n,8); double total=M*n; int alive=0;
  for(int i=0;i<n;i++) if(ur()<0.2 && alive<total){ uint32_t A=0; for(int b=0;b<16;b++) if(ur()<0.3)A|=1u<<b; g[i]=1+((nx()&15)|(A<<4)); alive++; }
  double rest=total-alive; if(rest<0) rest=0; for(int i=0;i<n;i++) r[i]=rest/n;
  int ep=0;
  for(int t=1;t<=steps;t++){
    for(int qq=0;qq<n;qq++){ int i=nx()%n; int j=nbd[i*8+(nx()&7)];
      if(diff>0){ int a=nx()%n, b=nbd[a*8+(nx()&7)]; double d=diff*(r[a]-r[b]); r[a]-=d; r[b]+=d; }
      if(!g[i])continue;
      uint32_t gi=g[i]-1,gj=g[j]?g[j]-1:0; int child=0;
      if(!g[j]){ if(r[j]>=1.0&&ur()<birth) child=1; }
      else { int ai=gi&15,aj=gj&15; uint32_t Ai=gi>>4,Aj=gj>>4; int win;
        if(mode) win=((Ai>>aj)&1)&&!((Aj>>ai)&1); else win=(nx()&3)==0;
        if(win){ double pc=__builtin_popcount(Ai)/16.0; if(!mode||ur()<1.0-c*pc){ g[j]=0; r[j]+=1.0; if(r[j]>=1.0) child=1; } } }
      if(child){ uint32_t ng=gi; for(int b=0;b<16;b++) if(ur()<mu) ng^=1u<<(4+b); if(ur()<mu*5){ ng=(ng&~15u)|(nx()&15); } g[j]=1+ng; r[j]-=1.0; }
      if(ur()<dmort){ if(g[i]){ g[i]=0; r[i]+=1.0; } } }
    if(wev>0 && t%wev==0){ int c0=nx()%n; int *fr=malloc(sizeof(int)*4096); int nf=1,st=0; fr[0]=c0; char*vis=calloc(n,1); vis[c0]=1;
      for(int d=0;d<rad;d++){ int e=nf; for(int a=st;a<e&&nf<4000;a++){ for(int k=0;k<8;k++){ int v=nbd[fr[a]*8+k]; if(!vis[v]&&nf<4000){vis[v]=1;fr[nf++]=v;} } } st=e; }
      for(int a=0;a<nf;a++){ int v=fr[a]; if(g[v]){ g[v]=0; r[v]+=1.0; } } free(fr); free(vis); }
    if(t%E==0){ for(int i=0;i<n;i++) keys[(size_t)ep*n+i]=g[i]; ep++; }
  }
  double tot=0; for(int i=0;i<n;i++){ tot+=r[i]; if(g[i]) tot+=1.0; } free(g); free(r); return (long)(1000.0*tot); }
