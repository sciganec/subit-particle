#include <stdint.h>
#include <stdlib.h>
static uint64_t S[2];
static inline uint64_t nx(void){ uint64_t s1=S[0],s0=S[1]; S[0]=s0; s1^=s1<<23; S[1]=s1^s0^(s1>>18)^(s0>>5); return S[1]+s0; }
static inline double ur(void){ return (nx()>>11)*(1.0/9007199254740992.0); }
/* Детермінований outer-totalistic CA на графі валентності 8: B (9 біт), Sv (9 біт). Класифікація: 0 мертвий, 1 нерухомий, 2 періодичний (≤64), 3 активний до T.
 out: [class, period_or_transient, final_density*1e4, mean_density_last500*1e4, distinct_hashes_last500] */
void run(int n,int T,uint64_t seed,double dens,int B,int Sv,int*nb,int*out){
  S[0]=seed*0x9E3779B97F4A7C15ULL+1; S[1]=seed^0xD1B54A32D192ED03ULL; for(int i=0;i<20;i++)nx();
  uint8_t*a=calloc(n,1),*b=calloc(n,1); for(int i=0;i<n;i++) a[i]=ur()<dens;
  uint64_t ring[64]; int rn=0; int cls=3,per=0,tr=T; long sumd=0; int cnt=0; uint64_t* last=malloc(500*8); int nl=0;
  for(int t=0;t<T;t++){
    uint64_t h=1469598103934665603ULL; int live=0;
    for(int i=0;i<n;i++){ int k=0; for(int m=0;m<8;m++) k+=a[nb[i*8+m]]; b[i]= a[i]? ((Sv>>k)&1) : ((B>>k)&1); }
    for(int i=0;i<n;i++){ a[i]=b[i]; live+=b[i]; h=(h^(uint64_t)b[i])*1099511628211ULL; h^=h>>29; }
    if(live==0){ cls=0; tr=t; break; }
    if(t>=T-500){ sumd+=live; cnt++; last[nl++]=h; }
    int found=-1; int lim=rn<64?rn:64; for(int j=1;j<=lim;j++) if(ring[(rn-j)&63]==h){ found=j; break; }
    if(found>0){ cls=(found==1)?1:2; per=found; tr=t; break; }
    ring[rn&63]=h; rn++;
  }
  int distinct=0; for(int i=0;i<nl;i++){ int d=1; for(int j=0;j<i;j++) if(last[j]==last[i]){d=0;break;} distinct+=d; }
  int liveend=0; for(int i=0;i<n;i++) liveend+=a[i];
  out[0]=cls; out[1]=cls==3?T:tr; out[2]=(int)(1e4*(double)liveend/n); out[3]=cnt?(int)(1e4*(double)sumd/cnt/n):0; out[4]=distinct;
  free(a);free(b);free(last); }
