import {test} from 'node:test';
import assert from 'node:assert/strict';
import {a as read,w as write,m as describe} from '../src/night/workspace-zip.js';
for(const kind of ['workspace','visit'])test('Независимые байты после переноса выбранного '+kind+' ZIP',async()=>{
 const payload=await describe(new Blob(['known bytes']));
 const key='files/'+payload.sha256+'.bin';
 const metadata=kind==='workspace'?'local.json':'visit.json';
 const archive=await write(new Map([[metadata,await describe(new Blob(['{}']))],[key,payload]]),'2026-01-01T10:00:00.000Z',undefined,kind);
 let moved=false;
 class FileBacked extends File {
  slice(...args){
   const fragment=super.slice(...args);
   const get=fragment.arrayBuffer.bind(fragment);
   Object.defineProperty(fragment,'arrayBuffer',{value:async()=>{
     if(moved)throw new DOMException('Moved source','NotFoundError');
     return get();
   }});
   return fragment;
  }
 }
 const file=new FileBacked([await archive.arrayBuffer()],'synthetic.zip');
 const selected=await read(file,{},kind);
 moved=true;
 const asset=selected.parts.get(key);
 assert.equal(Buffer.from(await asset.blob.arrayBuffer()).toString(),'known bytes');
 assert.equal((await describe(asset.blob)).sha256,payload.sha256);
 assert.equal(Buffer.from(await selected.parts.get(metadata).blob.arrayBuffer()).toString(),'{}');
});
