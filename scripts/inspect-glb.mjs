import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';import fs from 'fs';
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(d+'/'+e.name):[d+'/'+e.name]);
for(const f of walk(process.argv[2]).filter(f=>/\.(glb|gltf)$/.test(f)&&(!process.argv[3]||new RegExp(process.argv[3]).test(f)))){try{const d=await io.read(f);const r=d.getRoot();
console.log('##',f.split('/').pop(),'meshes',r.listMeshes().map(m=>m.getName()+':'+m.listPrimitives().map(p=>p.getAttribute('POSITION').getCount()+'/'+(p.getMaterial()?.getName())).join(',')).join(' | ').slice(0,500));
const a=r.listAnimations();if(a.length)console.log(' anims',a.map(x=>x.getName()).join(' '));if(r.listSkins()[0])console.log(' joints',r.listSkins()[0].listJoints().map(j=>j.getName()).join(' ').slice(0,900));}catch(e){console.log(f,e.message)}}
