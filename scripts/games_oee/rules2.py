import ctypes as C, numpy as np, os
L=C.CDLL(os.path.join(os.path.dirname(os.path.abspath(__file__)),'rulegame2.so')); fp=C.POINTER(C.c_float); ip=C.POINTER(C.c_int)
L.play_rule2.restype=C.c_int; L.play_rule2.argtypes=[ip,fp,fp,C.c_int,C.c_float,C.c_uint64,ip,ip]
RL=8+6*19
def play(rule,Wa,Wb,depth=2,noise=0.3,seed=0):
    R=(C.c_int*RL)(*[int(x) for x in rule]); Wa=np.ascontiguousarray(Wa,np.float32); Wb=np.ascontiguousarray(Wb,np.float32)
    mv=(C.c_int*100)(); n=C.c_int(); r=L.play_rule2(R,Wa.ctypes.data_as(fp),Wb.ctypes.data_as(fp),depth,noise,seed,mv,C.byref(n)); return r,n.value
