#include <stdint.h>
#include <string.h>
#include <stdlib.h>
#include <math.h>
#define HN 7
static uint64_t hs(uint64_t k){ k^=k>>33; k*=0xff51afd7ed558ccdULL; k^=k>>33; k*=0xc4ceb9fe1a85ec53ULL; k^=k>>33; return k; }
static float jit(uint64_t key,uint64_t seed,float noise){ if(noise<=0)return 0; uint64_t k=hs(key^(seed*0x9E3779B97F4A7C15ULL)); return noise*((int)(k&0xFFFF)-32768)/32768.0f; }
static const int DR[6]={0,0,1,-1,-1,1}, DC[6]={1,-1,0,0,1,-1};
// shortest path cost for player p (+1: top row->bottom row, -1: left col->right col); empty cell cost 1, own stone 0, opp blocked
static int dist(const signed char*b,int p){ int d[HN*HN]; for(int i=0;i<HN*HN;i++)d[i]=1000; int q[2*HN*HN+10]; int head=HN*HN+5,tail=head; // deque
  for(int k=0;k<HN;k++){ int i=(p>0)?(0*HN+k):(k*HN+0); if(b[i]==-p)continue; int c=(b[i]==p)?0:1; if(c<d[i]){d[i]=c; if(c==0)q[--head]=i; else q[tail++]=i;} }
  while(head<tail){ int i=q[head++]; int r=i/HN,c=i%HN; for(int k=0;k<6;k++){ int rr=r+DR[k],cc=c+DC[k]; if(rr<0||rr>=HN||cc<0||cc>=HN)continue; int j=rr*HN+cc; if(b[j]==-p)continue; int w=(b[j]==p)?0:1; if(d[i]+w<d[j]){ d[j]=d[i]+w; if(w==0)q[--head]=j; else q[tail++]=j; } } }
  int best=1000; for(int k=0;k<HN;k++){ int i=(p>0)?((HN-1)*HN+k):(k*HN+HN-1); if(d[i]<best)best=d[i]; } return best; }
static float eval(const signed char*b,const float*W,int side,float noise,uint64_t seed){ float v=0; uint64_t key=0; for(int i=0;i<HN*HN;i++){ int p=b[i]*side; if(p>0)v+=W[i]; else if(p<0)v+=W[HN*HN+i]; key=key*3+(b[i]+1); }
  int own=dist(b,side), opp=dist(b,-side); v+=W[2*HN*HN]*(opp-own); v+=jit(key,seed,noise); return v; }
static float ab(signed char*b,int side,int depth,float a,float bb,const float*W,float noise,uint64_t seed){
  int d0=dist(b,side), d1=dist(b,-side); if(d1==0) return -1000.0f-depth; if(d0==0) return 1000.0f+depth;
  if(depth<=0) return eval(b,W,side,noise,seed);
  float best=-1e9f; for(int i=0;i<HN*HN;i++){ if(b[i])continue; b[i]=side; float v=-ab(b,-side,depth-1,-bb,-a,W,noise,seed); b[i]=0; if(v>best)best=v; if(best>a)a=best; if(a>=bb)break; } return best; }
int play_hex(const float*Wa,const float*Wb,int depth,float noise,uint64_t seed,int*moves,int*np){ signed char b[HN*HN]; memset(b,0,sizeof b); int side=1,n=0;
  while(n<HN*HN){ const float*W=side>0?Wa:Wb; int bi=-1; float best=-1e9f;
    for(int i=0;i<HN*HN;i++){ if(b[i])continue; b[i]=side; float v=-ab(b,-side,depth-1,-1e9f,1e9f,W,noise,seed+n*7919ULL); b[i]=0; v+=jit(i+100*n,seed,noise*0.2f); if(v>best){best=v;bi=i;} }
    b[bi]=side; moves[n++]=bi; if(dist(b,side)==0){ *np=n; return side; } side=-side; }
  *np=n; return 0; }
int nf_hex(void){return 2*HN*HN+1;}
