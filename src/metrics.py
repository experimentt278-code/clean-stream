import json, numpy as np, os
ROOT='/downloads/cleanstream'; W=f'{ROOT}/work'
feats=np.load(f'{W}/feats.npy'); y=np.load(f'{W}/labels.npy')
H=json.load(open(f'{W}/head.json')); classes=H['classes']; K=len(classes)
W1=np.array(H['W1'],dtype=np.float32); b1=np.array(H['b1'],np.float32); W2=np.array(H['W2'],np.float32); b2=np.array(H['b2'],np.float32)
mu=np.array(H['mu'],np.float32); sd=np.array(H['sd'],np.float32)
rng=np.random.default_rng(7)
tr,va,te=[],[],[]
for c in range(K):
    idx=np.where(y==c)[0]; rng.shuffle(idx); n=len(idx); a=int(0.70*n); b=int(0.85*n)
    tr+=list(idx[:a]); va+=list(idx[a:b]); te+=list(idx[b:])
te=np.array(te)
X=(feats[te]-mu)/sd
h=np.maximum(X@W1+b1,0); lo=h@W2+b2; lo=lo-lo.max(1,keepdims=True)
p=np.exp(lo); p/=p.sum(1,keepdims=True)
pred=p.argmax(1); yt=y[te]; conf=p.max(1)
binmap=H['bin_map']; bcls=[binmap[c] for c in classes]
bins=sorted(set(bcls)); bidx={b:i for i,b in enumerate(bins)}
yt_b=np.array([bidx[bcls[c]] for c in yt]); p_b=np.zeros((len(te),len(bins)))
for c in range(K): p_b[:,bidx[bcls[c]]]+=p[:,c]
pred_b=p_b.argmax(1)
out={'test_n':int(len(te)),'material_top1':float((pred==yt).mean()),'bin_top1':float((pred_b==yt_b).mean())}
# confidence curve
curve=[]
for t in [0.4,0.5,0.6,0.7,0.8,0.9]:
    m=conf>=t
    curve.append({'threshold':t,'coverage':float(m.mean()),'material_acc':float((pred[m]==yt[m]).mean()) if m.any() else None,
                  'bin_acc':float((pred_b[m]==yt_b[m]).mean()) if m.any() else None})
out['confidence_curve']=curve
out['bins']=bins
cm_b=np.zeros((len(bins),len(bins)),int)
for t,q in zip(yt_b,pred_b): cm_b[t,q]+=1
out['bin_confusion']=cm_b.tolist()
# mean confidence & ECE (10 bins)
ece=0.0
for lo_,hi_ in zip(np.linspace(0,1,11)[:-1],np.linspace(0,1,11)[1:]):
    m=(conf>lo_)&(conf<=hi_)
    if m.sum(): ece+=m.mean()*abs((pred[m]==yt[m]).mean()-conf[m].mean())
out['ece_10bin']=float(ece)
out['mean_conf']=float(conf.mean())
# per-class recall/precision on the held-out split
per=[]
cm=np.zeros((K,K),int)
for t,q in zip(yt,pred): cm[t,q]+=1
for i,c in enumerate(classes):
    sup=int(cm[i].sum()); tp=int(cm[i,i]); pr=int(cm[:,i].sum())
    per.append({'material':c,'n':sup,'recall':float(tp/sup) if sup else None,'precision':float(tp/pr) if pr else None})
out['per_class']=per
pairs=[{'n':int(cm[i,j]),'true':classes[i],'pred':classes[j]} for i in range(K) for j in range(K) if i!=j and cm[i,j]>0]
pairs.sort(key=lambda d:-d['n'])
out['top_confusions']=pairs[:8]
json.dump(out,open(f'{W}/metrics.json','w'),indent=1)
print(json.dumps(out,indent=1))
