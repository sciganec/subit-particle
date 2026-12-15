#include <stdint.h>
#include <stdlib.h>
static uint64_t S[2];
static inline uint64_t nx(void){ uint64_t s1=S[0],s0=S[1]; S[0]=s0; s1^=s1<<23; S[1]=s1^s0^(s1>>18)^(s0>>5); return S[1]+s0; }
static inline double ur(void){ return (nx()>>11)*(1.0/9007199254740992.0); }
/* Екологія зі збереженням матерії: сума вільного ресурсу r і живих (по 1 одиниці біомаси) стала.
 Народження в порожньому сайті потребує r>=1 (споживається); смерть повертає 1 одиницю; дифузія r по ребрах парна (зберігає суму).
 Решта як у eco.c (броня/атака). mode 0: тінь. Повертає 1000*(sum r + alive) наприкінці для перевірки збереження. */
long run(int K,int n,int steps,int E,uint64_t seed,int mode,double mu,double c,double birth,double dmort,int*nbd,int64_t*keys,double M,double diff){
  S[0]=seed*0x9E3779B97F4A7C15ULL+1; S[1]=seed^0xD1B54A32D192ED03ULL; for(int i=0;i<20;i++)nx();
  int W=1<<K; uint64_t AM=(1ULL<<K)-1; double mum=mu*16.0/W;
  uint64_t*g=calloc(n,8); double*r=calloc(n,8); double total=M*n; int alive=0;
  for(int i=0;i<n;i++) if(ur()<0.2 && alive<total){ uint64_t A=0; for(int b=0;b<W;b++) if(ur()<0.3)A|=1ULL<<b; g[i]=1+((nx()&AM)|(A<<K)); alive++; }
  double rest=total-alive; if(rest<0) rest=0; for(int i=0;i<n;i++) r[i]=rest/n;
  int ep=0;
  for(int t=1;t<=steps;t++){
    for(int qq=0;qq<n;qq++){ int i=nx()%n; int j=nbd[i*8+(nx()&7)];
      if(diff>0){ int a=nx()%n, b=nbd[a*8+(nx()&7)]; double d=diff*(r[a]-r[b]); r[a]-=d; r[b]+=d; }
      if(!g[i])continue;
      uint64_t gi=g[i]-1,gj=g[j]?g[j]-1:0; int child=0;
      if(!g[j]){ if(r[j]>=1.0&&ur()<birth) child=1; }
      else { int ai=gi&AM,aj=gj&AM; uint64_t Ai=gi>>K,Aj=gj>>K; int win;
        if(mode) win=((Ai>>aj)&1)&&!((Aj>>ai)&1); else win=(nx()&3)==0;
        if(win){ double pc=__builtin_popcountll(Ai)/(double)W; if(!mode||ur()<1.0-c*pc){ g[j]=0; r[j]+=1.0; if(r[j]>=1.0) child=1; } } }
      if(child){ uint64_t ng=gi; for(int b=0;b<W;b++) if(ur()<mum) ng^=1ULL<<(K+b); if(ur()<mu*5){ ng=(ng&~(uint64_t)AM)|(nx()&AM); } g[j]=1+ng; r[j]-=1.0; }
      if(ur()<dmort){ if(g[i]){ g[i]=0; r[i]+=1.0; } } }
    if(t%E==0){ for(int i=0;i<n;i++) keys[(size_t)ep*n+i]=(int64_t)g[i]; ep++; }
  }
  double tot=0; for(int i=0;i<n;i++){ tot+=r[i]; if(g[i]) tot+=1.0; } free(g); free(r); return (long)(1000.0*tot); }
