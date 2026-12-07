import json, numpy as np, os
ROOT='/downloads/cleanstream'; W=os.path.join(ROOT,'work')
feats=np.load(f'{W}/feats.npy'); flips=np.load(f'{W}/feats_flip.npy'); y=np.load(f'{W}/labels.npy')
classes=json.load(open(f'{W}/classes.json')); K=len(classes)
rng=np.random.default_rng(7)
# stratified split
tr,va,te=[],[],[]
for c in range(K):
    idx=np.where(y==c)[0]; rng.shuffle(idx)
    n=len(idx); a=int(0.70*n); b=int(0.85*n)
    tr+=list(idx[:a]); va+=list(idx[a:b]); te+=list(idx[b:])
tr=np.array(tr); va=np.array(va); te=np.array(te)
Xtr=np.vstack([feats[tr],flips[tr]]); ytr=np.concatenate([y[tr],y[tr]])
mu=Xtr.mean(0); sd=Xtr.std(0)+1e-6
def z(X): return (X-mu)/sd
Xtr_z=z(Xtr); Xva=z(feats[va]); Xte=z(feats[te])
def onehot(v):
    m=np.zeros((len(v),K),dtype=np.float32); m[np.arange(len(v)),v]=1; return m
def softmax(a):
    a=a-a.max(1,keepdims=True); e=np.exp(a); return e/e.sum(1,keepdims=True)
def train_mlp(X,Y,Xva,yva,H=96,epochs=300,lr=3e-3,wd=1e-3,seed=0):
    g=np.random.default_rng(seed)
    W1=(g.standard_normal((X.shape[1],H))*np.sqrt(2.0/X.shape[1])).astype(np.float32); b1=np.zeros(H,np.float32)
    W2=(g.standard_normal((H,K))*np.sqrt(1.0/H)).astype(np.float32); b2=np.zeros(K,np.float32)
    params=[W1,b1,W2,b2]; m=[np.zeros_like(p) for p in params]; v=[np.zeros_like(p) for p in params]
    best=(0,None); n=len(X); bs=256
    for ep in range(epochs):
        perm=g.permutation(n)
        for s in range(0,n,bs):
            bi=perm[s:s+bs]; xb=X[bi]; yb=Y[bi]
            h=xb@W1+b1; h=np.maximum(h,0); lo=h@W2+b2; p=softmax(lo)
            dlo=(p-yb)/len(bi)
            gW2=h.T@dlo+wd*W2; gb2=dlo.sum(0)
            dh=(dlo@W2.T)*(h>0); gW1=xb.T@dh+wd*W1; gb1=dh.sum(0)
            for i,(gr,pr) in enumerate(zip([gW1,gb1,gW2,gb2],params)):
                m[i]=0.9*m[i]+0.1*gr; v[i]=0.999*v[i]+0.001*gr*gr
                pr-= lr*(m[i]/(1-0.9**(ep+1)))/(np.sqrt(v[i]/(1-0.999**(ep+1)))+1e-8)
        hv=np.maximum(Xva@W1+b1,0); acc=(softmax(hv@W2+b2).argmax(1)==yva).mean()
        if acc>best[0]: best=(acc,[p.copy() for p in params])
    return best
Ytr=onehot(ytr)
acc,params=train_mlp(Xtr_z,Ytr,Xva,y[va])
W1,b1,W2,b2=params
def predict(X):
    h=np.maximum(X@W1+b1,0); return softmax(h@W2+b2)
def report(X,yy,name):
    p=predict(X); pred=p.argmax(1); acc=(pred==yy).mean()
    cm=np.zeros((K,K),int)
    for t,q in zip(yy,pred): cm[t,q]+=1
    prec=np.zeros(K); rec=np.zeros(K); f1=np.zeros(K)
    for c in range(K):
        tp=cm[c,c]; fp=cm[:,c].sum()-tp; fn=cm[c,:].sum()-tp
        prec[c]=tp/(tp+fp) if tp+fp else 0; rec[c]=tp/(tp+fn) if tp+fn else 0
        f1[c]=2*prec[c]*rec[c]/(prec[c]+rec[c]) if prec[c]+rec[c] else 0
    print(f'\n== {name}: top1 {acc:.3f}  macroF1 {f1.mean():.3f}')
    for c in range(K): print(f'  {classes[c]:22s} n={cm[c].sum():4d} prec {prec[c]:.2f} rec {rec[c]:.2f} f1 {f1[c]:.2f}')
    return acc,f1.mean(),cm
acc_te,f1_te,cm=report(Xte,y[te],'TEST')
report(Xva,y[va],'VAL')
np.save(f'{W}/cm.npy',cm)
# recyclability mapping for product
bin_map={'Cardboard':'recycle','Glass':'recycle','Metal':'recycle','Paper':'recycle','Plastic':'recycle',
         'Food Organics':'organic','Vegetation':'organic',
         'Miscellaneous Trash':'residual','Textile Trash':'residual'}
json.dump({'classes':classes,'W1':W1.tolist(),'b1':b1.tolist(),'W2':W2.tolist(),'b2':b2.tolist(),
           'mu':mu.tolist(),'sd':sd.tolist(),'bin_map':bin_map,
           'test_top1':float(acc_te),'test_macro_f1':float(f1_te),
           'counts':{classes[c]:int((y==c).sum()) for c in range(K)},
           'split':{'train':int(len(tr)),'val':int(len(va)),'test':int(len(te))}},
          open(f'{ROOT}/work/head.json','w'))
print('\nsaved head.json', os.path.getsize(f'{ROOT}/work/head.json')//1024,'KB')
