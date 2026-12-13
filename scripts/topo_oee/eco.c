#include <stdint.h>
#include <stdlib.h>
static uint64_t S[2];
static inline uint64_t nx(void){ uint64_t s1=S[0],s0=S[1]; S[0]=s0; s1^=s1<<23; S[1]=s1^s0^(s1>>18)^(s0>>5); return S[1]+s0; }
static inline double ur(void){ return (nx()>>11)*(1.0/9007199254740992.0); }
/* Екологія з коеволюцією: геном = броня a (0..15) + маска атаки A (16 біт). Ключ = 1+ (a | A<<4) (0 = порожньо).
 Крок: n випадкових взаємодій i->j (j випадковий сусід). Обидва живі: i перемагає, якщо A_i має біт a_j і A_j не має біт a_i;
 тоді з імовірністю 1-c*popcount(A_i)/16 нащадок i займає j (мутація). Порожній сусід: з імовірністю birth займається копією i.
 Смертність dmort. mode 0: тінь (переможець — випадковий, геном інертний, мутації нейтральні); 1: еволюція. */
int run(int n,int steps,int E,uint64_t seed,int mode,double mu,double c,double birth,double dmort,int*nbd,int*keys){
  S[0]=seed*0x9E3779B97F4A7C15ULL+1; S[1]=seed^0xD1B54A32D192ED03ULL; for(int i=0;i<20;i++)nx();
  uint32_t*g=calloc(n,4); // 0 порожньо, інакше 1+(a|A<<4)
  for(int i=0;i<n;i++) if(ur()<0.5){ uint32_t A=0; for(int b=0;b<16;b++) if(ur()<0.3)A|=1u<<b; g[i]=1+((nx()&15)|(A<<4)); }
  int ep=0;
  for(int t=1;t<=steps;t++){
    for(int q=0;q<n;q++){ int i=nx()%n; if(!g[i])continue; int j=nbd[i*8+(nx()&7)];
      uint32_t gi=g[i]-1,gj=g[j]?g[j]-1:0; int child=0;
      if(!g[j]){ if(ur()<birth) child=1; }
      else { int ai=gi&15,aj=gj&15; uint32_t Ai=gi>>4,Aj=gj>>4; int win;
        if(mode) win=((Ai>>aj)&1)&&!((Aj>>ai)&1); else win=(nx()&3)==0;
        if(win){ double pc=__builtin_popcount(Ai)/16.0; if(!mode||ur()<1.0-c*pc) child=1; } }
      if(child){ uint32_t ng=gi; for(int b=0;b<16;b++) if(ur()<mu) ng^=1u<<(4+b); if(ur()<mu*5){ ng=(ng&~15u)|(nx()&15); } g[j]=1+ng; }
      if(ur()<dmort) g[i]=0; }
    if(t%E==0){ for(int i=0;i<n;i++) keys[(size_t)ep*n+i]=g[i]; ep++; }
  }
  free(g); return ep; }
