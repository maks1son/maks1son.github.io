import test from 'node:test';
import assert from 'node:assert/strict';
import {halfTurn,originalRegion} from '../src/night/calc17/import-ocr-layout.js';
test('180°: source pixels survive; review overlay retains original aspect and location',()=>{
 const arr=n=>Uint8Array.from({length:24},(_,i)=>(i*n)%253),page={width:6,height:4,gray:arr(3),mask:arr(7),angle:0};
 const turned=halfTurn(page);assert.equal(turned.width,6);assert.equal(turned.height,4);assert.equal(turned.gray[0],69);assert.equal(turned.mask[23],0);
 assert.equal(page.gray[0],0);assert.deepEqual(halfTurn(turned).gray,page.gray);assert.deepEqual(originalRegion(turned,[1,1,3,2]),[33.33,25,33.34,25]);
});
