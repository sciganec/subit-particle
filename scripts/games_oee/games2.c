#include <stdint.h>
#include <string.h>
#include <stdlib.h>
#include <math.h>
static uint64_t hs(uint64_t k){ k^=k>>33; k*=0xff51afd7ed558ccdULL; k^=k>>33; k*=0xc4ceb9fe1a85ec53ULL; k^=k>>33; return k; }
static float jit(uint64_t key,uint64_t seed,float noise){ if(noise<=0)return 0; uint64_t k=hs(key^(seed*0x9E3779B97F4A7C15ULL)); return noise*((int)(k&0xFFFF)-32768)/32768.0f; }
// ============ Gomoku 9x9 (five in a row) ============
#define GN 9
#define GNF (2*GN*GN+6)
static int gwin(const signed char*b,int r,int c){ int p=b[r*GN+c]; static const int D[4][2]={{1,0},{0,1},{1,1},{1,-1}};
  for(int d=0;d<4;d++){ int n=1; for(int sg=-1;sg<=1;sg+=2){ int rr=r+sg*D[d][0],cc=c+sg*D[d][1]; while(rr>=0&&rr<GN&&cc>=0&&cc<GN&&b[rr*GN+cc]==p){n++;rr+=sg*D[d][0];cc+=sg*D[d][1];} } if(n>=5)return 1; } return 0; }
static float geval(const signed char*b,const float*W,int side,float noise,uint64_t seed){ float v=0; uint64_t key=0; for(int i=0;i<GN*GN;i++){ int p=b[i]*side; if(p>0)v+=W[i]; else if(p<0)v+=W[GN*GN+i]; key=key*3+(b[i]+1); }
  static const int D[4][2]={{1,0},{0,1},{1,1},{1,-1}}; float own[3]={0,0,0},opp[3]={0,0,0};
  for(int r=0;r<GN;r++)for(int c=0;c<GN;c++)for(int d=0;d<4;d++){ int er=r+4*D[d][0],ec=c+4*D[d][1]; if(er<0||er>=GN||ec<0||ec>=GN)continue; int a=0,o=0; for(int k=0;k<5;k++){ int q=b[(r+k*D[d][0])*GN+(c+k*D[d][1])]*side; if(q>0)a++; else if(q<0)o++; }
    if(a>=2&&!o)own[a-2]+=1; if(o>=2&&!a)opp[o-2]+=1; }
  for(int k=0;k<3;k++) v+=W[2*GN*GN+k]*own[k]+W[2*GN*GN+3+k]*opp[k];
  return v+jit(key,seed,noise); }
static int gcands(const signed char*b,int*out){ int n=0; int any=0; for(int i=0;i<GN*GN;i++) if(b[i])any=1; if(!any){ out[0]=GN*GN/2; return 1; }
  for(int r=0;r<GN;r++)for(int c=0;c<GN;c++){ if(b[r*GN+c])continue; int near=0; for(int dr=-1;dr<=1&&!near;dr++)for(int dc=-1;dc<=1;dc++){ int rr=r+dr,cc=c+dc; if(rr>=0&&rr<GN&&cc>=0&&cc<GN&&b[rr*GN+cc]){near=1;break;} } if(near)out[n++]=r*GN+c; } return n; }
static float gab(signed char*b,int side,int depth,float a,float bb,const float*W,float noise,uint64_t seed,int last){
  if(last>=0&&gwin(b,last/GN,last%GN)) return -1000.0f-depth; if(depth<=0) return geval(b,W,side,noise,seed);
  int cs[81]; int n=gcands(b,cs); if(!n)return 0; float best=-1e9f; for(int i=0;i<n;i++){ b[cs[i]]=side; float v=-gab(b,-side,depth-1,-bb,-a,W,noise,seed,cs[i]); b[cs[i]]=0; if(v>best)best=v; if(best>a)a=best; if(a>=bb)break; } return best; }
int play_gomoku(const float*Wa,const float*Wb,int depth,float noise,uint64_t seed,int*moves,int*np){ signed char b[81]; memset(b,0,sizeof b); int side=1,n=0;
  while(n<81){ const float*W=side>0?Wa:Wb; int cs[81]; int m=gcands(b,cs); if(!m)break; int bi=cs[0]; float best=-1e9f;
    for(int i=0;i<m;i++){ b[cs[i]]=side; float v=gwin(b,cs[i]/GN,cs[i]%GN)?1e6f:-gab(b,-side,depth-1,-1e9f,1e9f,W,noise,seed+n*7919ULL,cs[i]); b[cs[i]]=0; v+=jit(cs[i]+100*n,seed,noise*0.2f); if(v>best){best=v;bi=cs[i];} }
    b[bi]=side; moves[n++]=bi; if(gwin(b,bi/GN,bi%GN)){ *np=n; return side; } side=-side; }
  *np=n; return 0; }
// ============ Dots and Boxes (4x4 boxes) ============
// edges: horizontal h[r][c], r=0..4,c=0..3 -> idx r*4+c (20); vertical v[r][c], r=0..3,c=0..4 -> 20 + r*5+c (20). total 40
#define DE 40
#define DNF (DE+4)
typedef struct { signed char e[DE]; signed char owner[16]; int sc[2]; } DB;
static int dsides(const DB*s,int br,int bc){ int n=0; n+=s->e[br*4+bc]; n+=s->e[(br+1)*4+bc]; n+=s->e[20+br*5+bc]; n+=s->e[20+br*5+bc+1]; return n; }
static int ddo(DB*s,int e,int pl){ // returns number of boxes completed
  s->e[e]=1; int got=0; int bx[2],nb=0;
  if(e<20){ int r=e/4,c=e%4; if(r>0)bx[nb++]=(r-1)*4+c; if(r<4)bx[nb++]=r*4+c; }
  else { int k=e-20; int r=k/5,c=k%5; if(c>0)bx[nb++]=r*4+c-1; if(c<4)bx[nb++]=r*4+c; }
  for(int i=0;i<nb;i++){ int b=bx[i]; if(!s->owner[b]&&dsides(s,b/4,b%4)==4){ s->owner[b]=pl; s->sc[pl>0?0:1]++; got++; } } return got; }
static float deval(const DB*s,const float*W,int side,float noise,uint64_t seed){ // side to move
  float v=0; uint64_t key=0; for(int i=0;i<DE;i++){ if(s->e[i])v+=W[i]; key=key*2+s->e[i]; }
  int t3=0,t2=0; for(int b=0;b<16;b++){ if(s->owner[b])continue; int k=dsides(s,b/4,b%4); if(k==3)t3++; else if(k==2)t2++; }
  float diff=(side>0?s->sc[0]-s->sc[1]:s->sc[1]-s->sc[0]);
  v+=W[DE]*diff+W[DE+1]*t3+W[DE+2]*t2; return v+jit(key,seed,noise); }
static float dab(DB*s,int side,int depth,float a,float bb,const float*W,float noise,uint64_t seed){ int rem=0; for(int i=0;i<DE;i++) if(!s->e[i])rem++;
  if(!rem){ float d=(side>0?s->sc[0]-s->sc[1]:s->sc[1]-s->sc[0]); return d>0?1000.0f+d:d<0?-1000.0f+d:0; }
  if(depth<=0) return deval(s,W,side,noise,seed);
  float best=-1e9f; for(int e=0;e<DE;e++){ if(s->e[e])continue; DB c=*s; int g=ddo(&c,e,side); float v; if(g>0) v=dab(&c,side,depth-1,a,bb,W,noise,seed); else v=-dab(&c,-side,depth-1,-bb,-a,W,noise,seed); if(v>best)best=v; if(best>a)a=best; if(a>=bb)break; } return best; }
int play_dots(const float*Wa,const float*Wb,int depth,float noise,uint64_t seed,int*moves,int*np){ DB s; memset(&s,0,sizeof s); int side=1,n=0;
  while(n<DE){ const float*W=side>0?Wa:Wb; int bi=-1; float best=-1e9f;
    for(int e=0;e<DE;e++){ if(s.e[e])continue; DB c=s; int g=ddo(&c,e,side); float v; if(g>0) v=dab(&c,side,depth-1,-1e9f,1e9f,W,noise,seed+n*7919ULL); else v=-dab(&c,-side,depth-1,-1e9f,1e9f,W,noise,seed+n*7919ULL); v+=jit(e+100*n,seed,noise*0.2f); if(v>best){best=v;bi=e;} }
    int g=ddo(&s,bi,side); moves[n++]=bi; if(!g)side=-side; }
  int d=s.sc[0]-s.sc[1]; *np=n; return d>0?1:d<0?-1:0; }
// ============ Go 5x5 ============
#define KN 5
#define KNF (2*KN*KN+4)
typedef struct { signed char b[25]; int cap[2]; } GO;
static int gfloodlib(const signed char*b,int i,int*grp,int*ng,int*mark){ // returns liberties count; fills group
  int stack[25],sp=0,libs=0; int col=b[i]; int libmark[25]; memset(libmark,0,sizeof libmark); *ng=0; grp[(*ng)++]=i; mark[i]=1; stack[sp++]=i;
  while(sp){ int x=stack[--sp]; int r=x/KN,c=x%KN; static const int D[4][2]={{1,0},{-1,0},{0,1},{0,-1}}; for(int d=0;d<4;d++){ int rr=r+D[d][0],cc=c+D[d][1]; if(rr<0||rr>=KN||cc<0||cc>=KN)continue; int j=rr*KN+cc; if(b[j]==0){ if(!libmark[j]){libmark[j]=1;libs++;} } else if(b[j]==col&&!mark[j]){ mark[j]=1; grp[(*ng)++]=j; stack[sp++]=j; } } }
  return libs; }
// play move; returns 0 if illegal (suicide). captures updated.
static int gplace(GO*s,int i,int side){ if(s->b[i])return 0; s->b[i]=side; static const int D[4][2]={{1,0},{-1,0},{0,1},{0,-1}}; int r=i/KN,c=i%KN; int captured=0;
  for(int d=0;d<4;d++){ int rr=r+D[d][0],cc=c+D[d][1]; if(rr<0||rr>=KN||cc<0||cc>=KN)continue; int j=rr*KN+cc; if(s->b[j]==-side){ int grp[25],ng,mark[25]; memset(mark,0,sizeof mark); if(gfloodlib(s->b,j,grp,&ng,mark)==0){ for(int k=0;k<ng;k++){ s->b[grp[k]]=0; } captured+=ng; } } }
  s->cap[side>0?0:1]+=captured;
  int grp[25],ng,mark[25]; memset(mark,0,sizeof mark); if(gfloodlib(s->b,i,grp,&ng,mark)==0){ return 0; } return 1; }
static int gscore(const GO*s){ // area score black - white (komi applied by caller)
  int bl=0,wh=0; int seen[25]; memset(seen,0,sizeof seen);
  for(int i=0;i<25;i++){ if(s->b[i]==1)bl++; else if(s->b[i]==-1)wh++; else if(!seen[i]){ int stack[25],sp=0,n=0,tb=0,tw=0; stack[sp++]=i; seen[i]=1; while(sp){ int x=stack[--sp]; n++; int r=x/KN,c=x%KN; static const int D[4][2]={{1,0},{-1,0},{0,1},{0,-1}}; for(int d=0;d<4;d++){ int rr=r+D[d][0],cc=c+D[d][1]; if(rr<0||rr>=KN||cc<0||cc>=KN)continue; int j=rr*KN+cc; if(s->b[j]==1)tb=1; else if(s->b[j]==-1)tw=1; else if(!seen[j]){seen[j]=1;stack[sp++]=j;} } } if(tb&&!tw)bl+=n; else if(tw&&!tb)wh+=n; } }
  return bl-wh; }
static float keval(const GO*s,const float*W,int side,float noise,uint64_t seed){ float v=0; uint64_t key=0; for(int i=0;i<25;i++){ int p=s->b[i]*side; if(p>0)v+=W[i]; else if(p<0)v+=W[25+i]; key=key*3+(s->b[i]+1); }
  int mark[25]; memset(mark,0,sizeof mark); float lo=0,lp=0,ao=0,ap=0; for(int i=0;i<25;i++){ if(!s->b[i]||mark[i])continue; int grp[25],ng; int l=gfloodlib(s->b,i,grp,&ng,mark); if(s->b[i]==side){ lo+=l; if(l==1)ao++; } else { lp+=l; if(l==1)ap++; } }
  v+=W[50]*(lo-lp)+W[51]*(ap-ao)+W[52]*(s->cap[side>0?0:1]-s->cap[side>0?1:0])+W[53]*(float)(gscore(s)*side); return v+jit(key,seed,noise); }
static float kab(const GO*s,int side,int depth,float a,float bb,const float*W,float noise,uint64_t seed){ if(depth<=0) return keval(s,W,side,noise,seed);
  float best=-1e9f; int any=0; for(int i=0;i<25;i++){ if(s->b[i])continue; GO c=*s; if(!gplace(&c,i,side))continue; any=1; float v=-kab(&c,-side,depth-1,-bb,-a,W,noise,seed); if(v>best)best=v; if(best>a)a=best; if(a>=bb)break; }
  if(!any) return keval(s,W,side,noise,seed); return best; }
int play_go5(const float*Wa,const float*Wb,int depth,float noise,uint64_t seed,int*moves,int*np){ GO s; memset(&s,0,sizeof s); int side=1,n=0,passes=0; uint64_t hist[200]; int nh=0;
  while(n<60&&passes<2){ const float*W=side>0?Wa:Wb; int bi=-1; float best=-1e9f;
    for(int i=0;i<25;i++){ if(s.b[i])continue; GO c=s; if(!gplace(&c,i,side))continue; uint64_t key=0; for(int k=0;k<25;k++)key=key*3+(c.b[k]+1); int rep=0; for(int h=0;h<nh;h++) if(hist[h]==key+side)rep=1; if(rep)continue;
      float v=-kab(&c,-side,depth-1,-1e9f,1e9f,W,noise,seed+n*7919ULL); v+=jit(i+100*n,seed,noise*0.2f); if(v>best){best=v;bi=i;} }
    if(bi<0){ passes++; side=-side; moves[n++]=25; continue; }
    // pass if eval says the move hurts (own stone count would lower territory): pass when best value is very negative
    passes=0; gplace(&s,bi,side); uint64_t key=0; for(int k=0;k<25;k++)key=key*3+(s.b[k]+1); if(nh<200)hist[nh++]=key+side; moves[n++]=bi; side=-side; }
  int sc=gscore(&s); float komi=2.5f; *np=n; float d=sc-komi; return d>0?1:d<0?-1:0; }
int nf_gomoku(void){return GNF;} int nf_dots(void){return DNF;} int nf_go5(void){return KNF;}
