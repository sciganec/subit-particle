#include <stdint.h>
#include <stdlib.h>
static uint64_t S[2];
static inline uint64_t nx(void){ uint64_t s1=S[0],s0=S[1]; S[0]=s0; s1^=s1<<23; S[1]=s1^s0^(s1>>18)^(s0>>5); return S[1]+s0; }
static inline double ur(void){ return (nx()>>11)*(1.0/9007199254740992.0); }
/* Екологія зі збереженням матерії: сума вільного ресурсу r і живих (по 1 одиниці біомаси) стала.
 Народження в порожньому сайті потребує r>=1 (споживається); смерть повертає 1 одиницю; дифузія r по ребрах парна (зберігає суму).
 Решта як у eco.c (броня/атака). mode 0: тінь. Повертає 1000*(sum r + alive) наприкінці для перевірки збереження. */
long run(int n,int steps,int E,uint64_t seed,int mode,double mu,double c,double birth,double dmort,int*nbd,int*keys,double M,double diff,int wev,int gm,double*tm){
  S[0]=seed*0x9E3779B97F4A7C15ULL+1; S[1]=seed^0xD1B54A32D192ED03ULL; for(int i=0;i<20;i++)nx();
  uint32_t*g=calloc(n,4); int np=n/50; int*pid=malloc(4*n); int*tr=malloc(4*np); int*cnt=malloc(4*np); int*qu=malloc(4*n); for(int i=0;i<n;i++)pid[i]=-1; {int h=0,tl=0; for(int p=0;p<np;p++){ int c0; do{c0=nx()%n;}while(pid[c0]>=0); pid[c0]=p; qu[tl++]=c0; tr[p]=nx()&7;} while(h<tl){ int v=qu[h++]; for(int k=0;k<8;k++){int u=nbd[v*8+k]; if(pid[u]<0){pid[u]=pid[v]; qu[tl++]=u;}}} for(int i=0;i<n;i++) if(pid[i]<0) pid[i]=0; } double*r=calloc(n,8); double total=M*n; int alive=0;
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
        if(win){ double pc=__builtin_popcount(Ai)/16.0; if(!mode||ur()<1.0-c*(tr[pid[i]]/3.5)*pc){ g[j]=0; r[j]+=1.0; if(r[j]>=1.0) child=1; } } }
      if(child){ uint32_t ng=gi; for(int b=0;b<16;b++) if(ur()<mu) ng^=1u<<(4+b); if(ur()<mu*5){ ng=(ng&~15u)|(nx()&15); } g[j]=1+ng; r[j]-=1.0; }
      if(ur()<dmort){ if(g[i]){ g[i]=0; r[i]+=1.0; } } }
    if(wev>0 && t%wev==0){ /* груповий добір: слабший за біомасою патч замінюється мутованою копією ознаки батьківського */
      for(int p=0;p<np;p++) cnt[p]=0; for(int i=0;i<n;i++) if(g[i]) cnt[pid[i]]++;
      int lo=0,tot2=0; for(int p=0;p<np;p++){ if(gm==1){ if(cnt[p]<cnt[lo]) lo=p; } tot2+=cnt[p]; }
      if(gm!=1) lo=nx()%np;
      int par=0; if(gm==1){ int x=tot2>0?(int)(nx()%tot2):0, acc=0; for(int p=0;p<np;p++){ acc+=cnt[p]; if(x<acc){par=p;break;} } } else par=nx()%np;
      int nt=tr[par]; if(ur()<0.3){ nt+= (nx()&1)?1:-1; if(nt<0)nt=0; if(nt>7)nt=7; }
      for(int i=0;i<n;i++) if(pid[i]==lo && g[i]){ g[i]=0; r[i]+=1.0; } tr[lo]=nt; }
    if(t%E==0){ { double m=0; for(int p=0;p<np;p++) m+=tr[p]; tm[ep]=m/np; } for(int i=0;i<n;i++) keys[(size_t)ep*n+i]=g[i]; ep++; }
  }
  double tot=0; for(int i=0;i<n;i++){ tot+=r[i]; if(g[i]) tot+=1.0; } free(g); free(r); return (long)(1000.0*tot); }
