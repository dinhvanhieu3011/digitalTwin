// Thay hộp của trụ cứu hỏa và cột điện bằng chính mẫu BIM của bản xuất.
// Chỉ sửa thuộc tính hình học của tile dẫn xuất, giữ id và bảng ha_tang.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { Matrix4, Vector3 } from 'three';
import { canLeBang, getIO } from './gltf-out.mjs';
import { docHinhGlb, toiGianHinh } from './hinh-cong-ifc.mjs';

async function docTru(version, caoDoGoc, taiSan) {
  const read = async file => JSON.parse(await readFile(path.join(version,'tai-san',file+'.json'),'utf8'));
  const ds=new Map(), cache=new Map();
  for (const [loai,boMon] of [['tru-cuu-hoa','cap-nuoc'],['cot','dien-trung-the']]) {
    const ct=await read('chi-tiet-'+boMon);
    for (const {k,v,bim,l} of taiSan) {
      if (l!==loai || !/^[a-z0-9-]+\.glb$/.test(bim) || !ct[k]?.kt) continue;
      if (!cache.has(bim)) {
        const data=await readFile(path.join(version,'bim',bim));
        const h=await docHinhGlb(data);
        const opt=l==='cot' ? {mucTieu:4800,saiSo:.025} : {mucTieu:640,saiSo:.018};
        cache.set(bim,toiGianHinh(h,opt));
      }
      const matrix=new Matrix4().makeRotationY(ct[k].xoay??0).setPosition(v[0],v[2]-caoDoGoc,-v[1]);
      ds.set(k.slice(4),{matrix,h:cache.get(bim),cot:l==='cot'});
    }
  }
  return ds;
}

function thayHop(node,ds) {
  const p=node.getMesh()?.listPrimitives()[0], id=p?.getAttribute('_FEATURE_ID_0');
  if (!id) return false;
  const pos=p.getAttribute('POSITION'), color=p.getAttribute('COLOR_0'), normal=p.getAttribute('NORMAL'), ix=p.getIndices();
  const mat=new Matrix4().fromArray(node.getWorldMatrix()).invert();
  const ids=[], xyz=[], rgb=[], nor=[], out=[], map=new Map(), thay=new Set();
  const cu=i=>{
    if (!map.has(i)) {
      map.set(i,ids.length);
      ids.push(id.getScalar(i));
      xyz.push(pos.getElement(i,[]));
      rgb.push(color.getElement(i,[]));
      nor.push(normal.getElement(i,[]));
    }
    return map.get(i);
  };
  for (let i=0;i<ix.getCount();i+=3) {
    const a=ix.getScalar(i), k=id.getScalar(a);
    if (ds[k]) thay.add(k);
    else out.push(cu(a),cu(ix.getScalar(i+1)),cu(ix.getScalar(i+2)));
  }
  if (!thay.size) return false;
  for (const k of thay) {
    const {matrix,h,cot}=ds[k], transform=mat.clone().multiply(matrix);
    const vs=new Map(), vec=new Vector3();
    const them=i=>{
      if (!vs.has(i)) {
        vs.set(i,ids.length);
        const y=h.pos[i*3+1];
        xyz.push(vec.fromArray(h.pos,3*i).applyMatrix4(transform).toArray());
        nor.push([0,0,0]);
        ids.push(k);
        rgb.push(cot ? [.43,.45,.44] : y<1 ? [.07,.12,.18] : y>1.91 ? [.85,.46,.06] : [.76,.033,.018]);
      }
      return vs.get(i);
    };
    for (let i=0;i<h.idx.length;i+=3) {
      const a=them(h.idx[i]), b=them(h.idx[i+1]), c=them(h.idx[i+2]);
      out.push(a,b,c);
      const n=new Vector3().fromArray(xyz[b]).sub(vec.fromArray(xyz[a]))
        .cross(new Vector3().fromArray(xyz[c]).sub(vec)).normalize();
      for (const j of [a,b,c]) n.clone().add(vec.fromArray(nor[j])).toArray(nor[j]);
    }
    for (const j of vs.values()) vec.fromArray(nor[j]).normalize().toArray(nor[j]);
  }
  for (const [acc,data] of [[pos,xyz],[normal,nor],[color,rgb]]) {
    acc.setArray(new (acc.getArray().constructor)(ids.length*3));
    data.forEach((v,i)=>acc.setElement(i,v));
  }
  id.setArray(Uint16Array.from(ids));
  ix.setArray(ids.length<65536 ? Uint16Array.from(out) : Uint32Array.from(out));
  return true;
}

export async function truBim(version,caoDoGoc,layers,taiSan,ghi) {
  const io=await getIO(), ds=await docTru(version,caoDoGoc,taiSan);
  for (const layer of ['thiet-bi','qh-thiet-bi']) {
    const files=layers.get(layer);
    if (!files) continue;
    const gan=new Map();
    for (const [name,buf] of files) {
      const doc=await io.readBinary(buf), root=doc.getRoot();
      const [table]=root.getExtension('EXT_structural_metadata').listPropertyTables();
      const ma=table.getProperty('ma');
      const bytes=Buffer.from(ma.getValues()), off=Buffer.from(ma.getStringOffsets());
      const tru=Array.from({length:table.getCount()},(_,i)=>
        ds.get(bytes.toString('utf8',off.readUInt32LE(i*4),off.readUInt32LE(i*4+4))));
      let changed=false;
      for (const n of root.listNodes()) if (tru.some(Boolean) && thayHop(n,tru)) changed=true;
      if (!changed) continue;
      canLeBang(root);
      gan.set(name,await ghi(Buffer.from(await io.writeBinary(doc)),layer,`gan-${name}`));
    }
    if (!gan.size) continue;
    // Giữ mức xa nhẹ của bộ xuất. Chỉ tải GLB mới ở cự ly nhìn rõ
    // trụ, một ô chỉ có một trong hai mức nên không bấm trùng hồ sơ.
    const tileset=JSON.parse(await readFile(path.join(version,layer,'tileset.json'),'utf8'));
    function themMuc(tile) {
      for (const child of tile.children??[]) themMuc(child);
      const uri=gan.get(tile.content?.uri);
      if (!uri || tile.children?.length) return;
      tile.children=[{boundingVolume:tile.boundingVolume,geometricError:0,content:{uri}}];
      tile.refine='REPLACE';
      tile.geometricError=.19;
    }
    themMuc(tileset.root);
    layers.set(layer,[...files,['tileset.json',Buffer.from(JSON.stringify(tileset))]]);
  }
}
