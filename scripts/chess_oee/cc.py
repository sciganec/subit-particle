import ctypes as C, numpy as np, os
L=C.CDLL(os.path.join(os.path.dirname(os.path.abspath(__file__)),'chesslib.so'))
class St(C.Structure): _fields_=[('b',C.c_byte*64),('side',C.c_int),('castle',C.c_int),('ep',C.c_int),('half',C.c_int)]
L.perft.restype=C.c_uint64; L.perft.argtypes=[C.POINTER(St),C.c_int]
L.st_init.argtypes=[C.POINTER(St)]; L.st_fen.argtypes=[C.POINTER(St),C.c_char_p]
L.nfeat.restype=C.c_int
NF=L.nfeat()
L.play_game.restype=C.c_int
L.play_game.argtypes=[C.POINTER(C.c_float),C.POINTER(C.c_float),C.c_int,C.c_float,C.c_uint64,C.c_int,C.c_long,C.POINTER(C.c_int),C.POINTER(C.c_int),C.POINTER(C.c_int),C.POINTER(C.c_int)]
fp=C.POINTER(C.c_float)
def game(Ww,Wb,depth=1,noise=5.0,seed=0,maxply=160,maxn=20000):
    Ww=np.ascontiguousarray(Ww,np.float32); Wb=np.ascontiguousarray(Wb,np.float32)
    mv=(C.c_int*1024)(); np_=C.c_int(); cp=C.c_int(); ck=C.c_int()
    r=L.play_game(Ww.ctypes.data_as(fp),Wb.ctypes.data_as(fp),depth,noise,seed,maxply,maxn,mv,C.byref(np_),C.byref(cp),C.byref(ck))
    return r,list(mv[:np_.value]),cp.value,ck.value
def perft(fen,d):
    s=St(); 
    if fen is None: L.st_init(C.byref(s))
    else: L.st_fen(C.byref(s),fen.encode())
    return L.perft(C.byref(s),d)

L.set_phase.argtypes=[C.c_int]
def set_phase(p): L.set_phase(int(p))

L.play_variant.restype=C.c_int
L.play_variant.argtypes=[C.POINTER(C.c_byte),C.POINTER(C.c_float),C.POINTER(C.c_float),C.c_int,C.c_float,C.c_uint64,C.c_int,C.c_long,C.POINTER(C.c_int),C.POINTER(C.c_int),C.POINTER(C.c_int),C.POINTER(C.c_int)]
def game_variant(army,Ww,Wb,depth=1,noise=5.0,seed=0,maxply=160,maxn=20000):
    a=(C.c_byte*16)(*[int(x) for x in army]); Ww=np.ascontiguousarray(Ww,np.float32); Wb=np.ascontiguousarray(Wb,np.float32)
    mv=(C.c_int*1024)(); np_=C.c_int(); cp=C.c_int(); ck=C.c_int()
    r=L.play_variant(a,Ww.ctypes.data_as(fp),Wb.ctypes.data_as(fp),depth,noise,seed,maxply,maxn,mv,C.byref(np_),C.byref(cp),C.byref(ck))
    return r,np_.value,cp.value
