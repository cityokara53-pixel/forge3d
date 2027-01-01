import numpy as np,io,json,struct,sys
from PIL import Image
f=open('Harun.glb','rb');f.seek(12);n=struct.unpack('<I',f.read(4))[0];f.read(4);doc=json.loads(f.read(n));f.read(8);buf=f.read()
def view(i):
 v=doc['bufferViews'][i];p=v.get('byteOffset',0)
 return buf[p:p+v['byteLength']]
def acc(i):
 a=doc['accessors'][i]; return np.frombuffer(view(a['bufferView']),dtype={5126:'f4',5125:'u4',5123:'u2',5121:'u1'}[a['componentType']]).reshape(a['count'],-1)
def tex(slot):
 if not slot:return np.zeros((1,1,4),'u1')+255
 return np.asarray(Image.open(io.BytesIO(view(doc['images'][doc['textures'][slot['index']]['source']]['bufferView']))).convert('RGBA'))
out=open('character.bin','wb')
def ints(*v):out.write(struct.pack('<'+'I'*len(v),*v))
def arr(values,dtype='f4'):np.asarray(values,dtype).tofile(out)
parts=[(m['name'],p) for m in doc['meshes'] for p in m['primitives']]
ints(len(parts))
for name,p in parts:
 a=p['attributes'];pos=acc(a['POSITION']);norm=acc(a['NORMAL']);uv=acc(a['TEXCOORD_0']) if 'TEXCOORD_0' in a else np.zeros((len(pos),2));tangent=acc(a['TANGENT']) if 'TANGENT' in a else np.zeros((len(pos),4))
 idx=acc(p['indices']).reshape(-1,3)
 idx=idx[np.max(pos[idx,1],axis=1)>1.04]
 mat=doc['materials'][p['material']];pbr=mat['pbrMetallicRoughness']
 col=tex(pbr.get('baseColorTexture'));nor=tex(mat.get('normalTexture'));base=pbr.get('baseColorFactor',[1,1,1,1])
 print(name,len(pos),len(idx),pos.min(0).round(4),pos.max(0).round(4),col.shape[:2],base[:3])
 ints(p['material'],len(pos),idx.size)
 arr(base[:3]);arr(np.column_stack([pos,norm,uv,tangent]));arr(idx,'u4')
 for t in [col,nor]: ints(t.shape[1],t.shape[0]);arr(t,'u1')
