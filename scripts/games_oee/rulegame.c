#include <stdint.h>
#include <string.h>
#include <stdlib.h>
#define B 6
typedef signed char sc;
typedef struct { sc b[36]; } Bd;
typedef struct { int from,to; } Mv;
// rule: int[12]: [0..5]=type per file (0/1), 6=mask0, 7=slide0, 8=mask1, 9=slide1, 10=win(0 all,1 reach,2 lose type0), 11=capture(0 displace,1 none)
static const int DR[8]={1,-1,0,0,1,1,-1,-1}, DC[8]={0,0,-1,1,-1,1,-1,1};
static uint64_t hs(uint64_t k){ k^=k>>33; k*=0xff51afd7ed558ccdULL; k^=k>>33; k*=0xc4ceb9fe1a85ec53ULL; k^=k>>33; return k; }
static float jit(uint64_t key,uint64_t seed,float noise){ if(noise<=0)return 0; uint64_t k=hs(key^(seed*0x9E3779B97F4A7C15ULL)); return noise*((int)(k&0xFFFF)-32768)/32768.0f; }
static int gen(const Bd*s,int side,const int*R,Mv*out){ int n=0;
  for(int r=0;r<B;r++)for(int c=0;c<B;c++){ int p=s->b[r*B+c]; if(p*side<=0)continue; int t=abs(p)-1; int mask=R[t?8:6], sl=R[t?9:7];
    for(int d=0;d<8;d++){ if(!(mask>>d&1))continue; int rr=r+side*DR[d],cc=c+DC[d];
      while(rr>=0&&rr<B&&cc>=0&&cc<B){ int q=s->b[rr*B+cc]; if(q==0){ if(n<150){out[n].from=r*B+c;out[n].to=rr*B+cc;n++;} } else { if(q*side<0&&R[11]==0&&n<150){out[n].from=r*B+c;out[n].to=rr*B+cc;n++;} break; }
        if(!sl)break; rr+=side*DR[d]; cc+=DC[d]; } } }
  return n; }
static int winner(const Bd*s,int mover,int to,const int*R){ // after mover moved; returns mover if mover wins else 0
  if(R[10]==1){ int row=to/B; if((mover>0&&row==B-1)||(mover<0&&row==0))return mover; return 0; }
  int cnt=0; for(int i=0;i<36;i++){ int p=s->b[i]; if(p*mover<0){ if(R[10]==0)cnt++; else if(abs(p)==1)cnt++; } } return cnt==0?mover:0; }
static float ev(const Bd*s,const float*W,int side,const int*R,float noise,uint64_t seed){ float f[6]={0,0,0,0,0,0}; uint64_t key=0;
  for(int r=0;r<B;r++)for(int c=0;c<B;c++){ int p=s->b[r*B+c]; key=key*5+(p+2); if(!p)continue; int own=p*side>0; float sg=own?1:-1; int t=abs(p)-1; f[t]+=sg;
    float prog=(side*(own?1:-1)>0? (own?(side>0?r:B-1-r):(side>0?B-1-r:r)) : 0); /* placeholder */
    int pr; if(own) pr=side>0?r:B-1-r; else pr=side>0?(B-1-r):r; /* progress of that piece toward its own goal, from its owner's view */
    (void)prog; f[2]+=sg*pr/5.0f; float ctr=-(abs(2*r-5)+abs(2*c-5))/10.0f; f[5]+=sg*ctr; }
  Mv m[150]; int a=gen(s,side,R,m),b=gen(s,-side,R,m); f[4]=(float)(a-b)/10.0f;
  float best_o=0,best_p=0; for(int r=0;r<B;r++)for(int c=0;c<B;c++){ int p=s->b[r*B+c]; if(!p)continue; int pr=(p>0)?r:B-1-r; if(p*side>0){ if(pr>best_o)best_o=pr; } else { if(pr>best_p)best_p=pr; } } f[3]=(best_o-best_p)/5.0f;
  float v=0; for(int i=0;i<6;i++)v+=W[i]*f[i]; return v+jit(key,seed,noise); }
static void apply(Bd*s,Mv m){ s->b[m.to]=s->b[m.from]; s->b[m.from]=0; }
static float ab(const Bd*s,int side,int depth,float a,float bb,const float*W,const int*R,float noise,uint64_t seed){
  Mv m[150]; int n=gen(s,side,R,m); if(!n)return -1000.0f-depth; if(depth<=0)return ev(s,W,side,R,noise,seed);
  float best=-1e9f; for(int i=0;i<n;i++){ Bd c=*s; apply(&c,m[i]); float v; if(winner(&c,side,m[i].to,R))v=1000.0f+depth; else v=-ab(&c,-side,depth-1,-bb,-a,W,R,noise,seed); if(v>best)best=v; if(best>a)a=best; if(a>=bb)break; } return best; }
int play_rule(const int*R,const float*Wa,const float*Wb,int depth,float noise,uint64_t seed,int*moves,int*np){ Bd s; memset(&s,0,sizeof s);
  for(int c=0;c<B;c++){ int t=R[c]+1; s.b[0*B+c]=t; s.b[(B-1)*B+c]=-t; }
  int side=1,n=0; while(n<60){ const float*W=side>0?Wa:Wb; Mv m[150]; int k=gen(&s,side,R,m); if(!k){ *np=n; return -side; }
    int bi=0; float best=-1e9f; for(int i=0;i<k;i++){ Bd c=s; apply(&c,m[i]); float v; if(winner(&c,side,m[i].to,R))v=1e6f; else v=-ab(&c,-side,depth-1,-1e9f,1e9f,W,R,noise,seed+n*7919ULL); v+=jit(m[i].from*64+m[i].to+100*n,seed,noise*0.2f); if(v>best){best=v;bi=i;} }
    apply(&s,m[bi]); moves[n++]=m[bi].from*64+m[bi].to; if(winner(&s,side,m[bi].to,R)){ *np=n; return side; } side=-side; }
  *np=n; return 0; }
