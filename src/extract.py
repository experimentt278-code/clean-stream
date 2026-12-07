import os, sys, time, json, glob
import numpy as np
from PIL import Image
import onnxruntime as ort

ROOT = '/downloads/cleanstream'
DATA = os.path.join(ROOT, 'data/realwaste/realwaste-main/RealWaste')
OUT = os.path.join(ROOT, 'work')

def prep(path):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    s = 256.0 / min(w, h)
    im = im.resize((max(256, int(round(w*s))), max(256, int(round(h*s)))), Image.BILINEAR)
    w, h = im.size
    left, top = (w-224)//2, (h-224)//2
    im = im.crop((left, top, left+224, top+224))
    a = np.asarray(im, dtype=np.float32)/255.0
    a = (a-0.5)/0.5
    return a.transpose(2,0,1)

def main():
    classes = sorted(os.listdir(DATA))
    items = []
    for ci, c in enumerate(classes):
        for p in sorted(glob.glob(os.path.join(DATA, c, '*'))):
            items.append((p, ci))
    sess = ort.InferenceSession(os.path.join(ROOT,'model/features.onnx'), providers=['CPUExecutionProvider'])
    out_name = sess.get_outputs()[1].name
    n = len(items)
    feats_path = os.path.join(OUT, 'feats.npy')
    flip_path = os.path.join(OUT, 'feats_flip.npy')
    y_path = os.path.join(OUT, 'labels.npy')
    if os.path.exists(feats_path):
        feats = np.load(feats_path); flips = np.load(flip_path); labels = np.load(y_path)
        start = len(labels)
    else:
        feats = np.zeros((n,1280), dtype=np.float32); flips = np.zeros((n,1280), dtype=np.float32)
        labels = np.zeros((n,), dtype=np.int32); start = 0
    t0 = time.time()
    for i in range(start, n):
        p, ci = items[i]
        x = prep(p)[None]
        f = sess.run([out_name], {'pixel_values': x})[0][0]
        g = sess.run([out_name], {'pixel_values': x[:,:,:,::-1].copy()})[0][0]
        feats[i] = f; flips[i] = g; labels[i] = ci
        if (i+1) % 200 == 0 or i+1 == n:
            np.save(feats_path, feats[:i+1]); np.save(flip_path, flips[:i+1]); np.save(y_path, labels[:i+1])
            el = time.time()-t0
            print(f'{i+1}/{n} elapsed {el:.0f}s rate {(i+1-start)/max(el,1e-9):.2f}/s', flush=True)
    with open(os.path.join(OUT,'classes.json'),'w') as fh:
        json.dump(classes, fh, indent=1)
    with open(os.path.join(OUT,'items.json'),'w') as fh:
        json.dump([p for p,_ in items], fh)
    print('done', n, 'classes', classes)

main()
