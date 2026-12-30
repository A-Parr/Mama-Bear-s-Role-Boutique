const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {presets,createCategory,validSlug,plan,openStore,locker}=require('../core');
const c={mode:'multiple',roles:[{id:'1'},{id:'2'},{id:'3'}]};
test('replaces only selected collection roles and preserves unrelated roles',()=>{
 assert.deepEqual(plan(c,new Set(['1','2','other']),['2','3']),{remove:['1'],add:['3']});
});
test('clear only removes configured roles',()=>{
 assert.deepEqual(plan(c,new Set(['3','other']),[]),{remove:['3'],add:[]});
});
test('rejects foreign roles, duplicates and multiple selections in single mode',()=>{
 assert.throws(()=>plan(c,new Set(),['foreign']));
 assert.throws(()=>plan(c,new Set(),['1','1']));
 assert.throws(()=>plan({...c,mode:'single'},new Set(),['1','2']));
});
test('validates IDs and preset uniqueness',()=>{
 assert.equal(new Set(presets.map(x=>x[0])).size,10);
 assert.ok(presets.every(x=>validSlug(x[0])));
 for(const id of ['__proto__','constructor','prototype','Uppercase','a b',''])assert.equal(validSlug(id),false);
});
test('stores and reloads separate server configurations',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'boutique-'));
 try{
  const file=path.join(dir,'data.json');
  const store=openStore(file);
  store.guild('a').categories.colors=createCategory('Colors','single');
  store.guild('a').categories.colors.roles.push({id:'123',label:'Lavender'});
  store.save();
  const reopened=openStore(file);
  assert.equal(reopened.guild('a').categories.colors.roles[0].label,'Lavender');
  assert.deepEqual(reopened.guild('b').categories,{});
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('serializes overlapping tasks and recovers after failures',async()=>{
 const lock=locker(), order=[];
 await Promise.allSettled([
  lock('g',async()=>{order.push(1);await new Promise(r=>setTimeout(r,5));order.push(2);throw new Error('test');}),
  lock('g',async()=>{order.push(3);})
 ]);
 assert.deepEqual(order,[1,2,3]);
});
