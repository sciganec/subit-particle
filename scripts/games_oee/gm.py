import ctypes as C, numpy as np, os
L=C.CDLL(os.path.join(os.path.dirname(os.path.abspath(__file__)),'games.so'))
fp=C.POINTER(C.c_float); ip=C.POINTER(C.c_int)
for f in(L.play_c4,L.play_oth):
    f.restype=C.c_int; f.argtypes=[fp,fp,C.c_int,C.c_float,C.c_uint64,ip,ip]
LH=C.CDLL(os.path.join(os.path.dirname(os.path.abspath(__file__)),'hex.so'))
LH.play_hex.restype=C.c_int; LH.play_hex.argtypes=[fp,fp,C.c_int,C.c_float,C.c_uint64,ip,ip]
NF={'c4':L.nf_c4(),'oth':L.nf_oth(),'hex':LH.nf_hex()}
FN={'c4':L.play_c4,'oth':L.play_oth,'hex':LH.play_hex}
def play(game,Wa,Wb,depth=2,noise=1.0,seed=0):
    Wa=np.ascontiguousarray(Wa,np.float32); Wb=np.ascontiguousarray(Wb,np.float32)
    mv=(C.c_int*128)(); n=C.c_int()
    r=FN[game](Wa.ctypes.data_as(fp),Wb.ctypes.data_as(fp),depth,noise,seed,mv,C.byref(n))
    return r,list(mv[:n.value])
