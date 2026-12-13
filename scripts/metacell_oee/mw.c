#include <stdint.h>
#include <string.h>
#include <stdlib.h>
#include <math.h>
static uint64_t S[2];
static inline uint64_t nx(void){ uint64_t s1=S[0],s0=S[1]; S[0]=s0; s1^=s1<<23; S[1]=s1^s0^(s1>>18)^(s0>>5); return S[1]+s0; }
static inline double ur(void){ return (nx()>>11)*(1.0/9007199254740992.0); }
typedef struct { uint8_t T[15]; uint8_t mem,th; uint16_t tag; } G;
typedef struct { G g; float e; uint8_t s; uint8_t alive; } M;
static uint64_t gkey(const G*g){ uint64_t k=0; for(int i=0;i<15;i++)k=k*3+g->T[i]; k=k*8+g->mem; k=k*4+g->th; k=k*65536+g->tag; return k; }
static uint64_t tkey(const G*g){ uint64_t k=0; for(int i=0;i<15;i++)k=k*3+g->T[i]; return k; }
// behaviour class of a rule table: simulate on 10x10 torus
#define HS (1<<20)
static uint64_t hk[HS]; static int hv[HS];
static int behave(const G*g,int rule_only){
  uint64_t key=tkey(g)+1; uint32_t h=(uint32_t)((key*0x9E3779B97F4A7C15ULL)>>44)&(HS-1);
  while(hk[h]&&hk[h]!=key) h=(h+1)&(HS-1); if(hk[h]==key) return hv[h];
  uint8_t a[100],b[100]; uint64_t sd=12345; for(int i=0;i<100;i++){ sd=sd*6364136223846793005ULL+1442695040888963407ULL; a[i]=(sd>>40)%3; }
  double act[40],ref[40];
  for(int t=0;t<40;t++){ int na=0,nr=0; for(int r=0;r<10;r++)for(int c=0;c<10;c++){ int i=r*10+c; int n=(a[((r+9)%10)*10+c]==1)+(a[((r+1)%10)*10+c]==1)+(a[r*10+(c+9)%10]==1)+(a[r*10+(c+1)%10]==1); b[i]=g->T[a[i]*5+n]; na+=a[i]==1; nr+=a[i]==2; } memcpy(a,b,100); act[t]=na/100.0; ref[t]=nr/100.0; }
  double ma=0,mr=0,va=0; for(int t=20;t<40;t++){ ma+=act[t]; mr+=ref[t]; } ma/=20; mr/=20; for(int t=20;t<40;t++) va+=(act[t]-ma)*(act[t]-ma); va/=20;
  int ba= ma<0.005?0: ma<0.05?1: ma<0.15?2:3; int br= mr<0.01?0: mr<0.08?1: mr<0.2?2:3; int bv= va<1e-5?0: va<1e-3?1:2; int bs= ma>0?1:0;
  int cls=((ba*4+br)*3+bv)*2+bs; hk[h]=key; hv[h]=cls; return cls; }
static int cmp(const void*x,const void*y){ uint64_t a=*(uint64_t*)x,b=*(uint64_t*)y; return a<b?-1:a>b; }
// mode 1: genome decides dynamics; mode 0: neutral (fixed reference dynamics, genome inert)
int run(int Hh,int W,int steps,int E,uint64_t seed,int mode,double mu0,double rho,double dmg,int use_mem,int*cls_hist,int*pop,float*act_out,float*gdiv,float*gent){
  S[0]=seed*0x9E3779B97F4A7C15ULL+7; S[1]=seed^0xD1B54A32D192ED03ULL; for(int i=0;i<20;i++)nx(); memset(hk,0,sizeof hk);
  int n=Hh*W; M*a=calloc(n,sizeof(M)); float*R=malloc(n*4); M*nb=calloc(n,sizeof(M)); uint64_t*keys=malloc(n*8);
  G ref; static const uint8_t rt[15]={ 1,1,1,1,1, 2,2,2,2,2, 0,0,0,0,0 }; memcpy(ref.T,rt,15); ref.mem=2; ref.th=1; ref.tag=0;
  for(int i=0;i<n;i++){ R[i]=0.5f; if(ur()<0.2){ M*m=&a[i]; m->alive=1; m->g=ref; for(int k=0;k<15;k++) if(ur()<0.1) m->g.T[k]=nx()%3; m->g.tag=nx()&0xFFFF; m->e=0.6f; m->s=nx()%3; } }
  int ep=0; static const int D[4][2]={{1,0},{-1,0},{0,1},{0,-1}};
  for(int t=1;t<=steps;t++){
    memcpy(nb,a,n*sizeof(M));
    // macro update
    for(int r=0;r<Hh;r++)for(int c=0;c<W;c++){ int i=r*W+c; if(!a[i].alive)continue; int k=0; for(int d=0;d<4;d++){ M*q=&a[((r+D[d][0]+Hh)%Hh)*W+((c+D[d][1]+W)%W)]; if(q->alive&&q->s==1)k++; }
      const G*gp=mode?&a[i].g:&ref; nb[i].s=gp->T[a[i].s*5+k]; }
    // resources and energy
    for(int i=0;i<n;i++) R[i]+=0.03f*(1.0f-R[i]);
    for(int i=0;i<n;i++){ if(!nb[i].alive)continue; const G*gp=mode?&nb[i].g:&ref; float cost=0.008f+(use_mem?0.003f*gp->mem:0.003f*2);
      if(nb[i].s==1){ float take=R[i]<0.35f?R[i]:0.35f; R[i]-=take; nb[i].e+=take; cost+=0.02f; }
      nb[i].e-=cost; if(nb[i].e<=0){ nb[i].alive=0; R[i]+=0.05f; } }
    // damage
    for(int i=0;i<n;i++){ if(!nb[i].alive)continue; if(ur()<rho){ const G*gp=mode?&nb[i].g:&ref; double prot=use_mem? gp->mem/8.0*0.9:0.0; if(ur()>=prot){ nb[i].g.T[nx()%15]=nx()%3; } } }
    // reproduction (sequential over shuffled start)
    int off=nx()%n; for(int jj=0;jj<n;jj++){ int i=(jj+off)%n; if(!nb[i].alive)continue; const G*gp=mode?&nb[i].g:&ref; float th=0.8f+0.3f*gp->th; if(nb[i].e<th)continue;
      int r=i/W,c=i%W; int free_[4],nf=0; for(int d=0;d<4;d++){ int j=((r+D[d][0]+Hh)%Hh)*W+((c+D[d][1]+W)%W); if(!nb[j].alive)free_[nf++]=j; }
      if(!nf)continue; int j=free_[nx()%nf]; M ch; memset(&ch,0,sizeof ch); ch.g=nb[i].g; double p=mu0*(1.0-(use_mem?gp->mem/8.0*0.8:0.0));
      for(int k=0;k<15;k++) if(ur()<p) ch.g.T[k]=nx()%3; if(ur()<p) ch.g.mem=nx()%8; if(ur()<p) ch.g.th=nx()%4; for(int b=0;b<16;b++) if(ur()<p*0.3) ch.g.tag^=1u<<b;
      ch.e=0.3f; ch.alive=1; ch.s=0; nb[i].e-=0.35f; R[i]+=0.05f; nb[j]=ch; }
    M*tmp=a;a=nb;nb=tmp;
    if(t%E==0){ int*h=cls_hist+(size_t)ep*16384; int cnt=0; float ac=0; int nk=0; for(int i=0;i<n;i++) if(a[i].alive){ cnt++; int b=behave(&a[i].g,1); int cl=(b<<5)|(a[i].g.mem<<2)|a[i].g.th; h[cl]++; keys[nk++]=gkey(&a[i].g); ac+=a[i].s==1; }
      pop[ep]=cnt; act_out[ep]=cnt?ac/cnt:0; qsort(keys,nk,8,cmp); int dist=0; double H=0; int run_=1; for(int k=1;k<=nk;k++){ if(k<nk&&keys[k]==keys[k-1]){run_++;continue;} dist++; double p=(double)run_/nk; H-=p*log2(p); run_=1; } gdiv[ep]=nk?dist:0; gent[ep]=(float)H; ep++; }
  }
  free(a);free(nb);free(R);free(keys); return ep; }
