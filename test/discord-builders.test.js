const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {Client}=require('discord.js');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'boutique-builder-'));
process.env.DISCORD_TOKEN='offline-test-only';
process.env.DATA_DIR=dir;
const login=Client.prototype.login;
Client.prototype.login=async()=>{};
const {command,panel,privatePanel}=require('../index');
Client.prototype.login=login;
test('slash command serializes with unique names',()=>{
 const body=command.toJSON();
 assert.equal(body.name,'boutique');
 assert.equal(body.options.length,13);
 assert.equal(new Set(body.options.map(x=>x.name)).size,body.options.length);
});
test('public and private panels serialize Discord components',()=>{
 const c={name:'Palette',mode:'single',roles:[{id:'1',label:'Lavender'},{id:'2',label:'Silver'}],version:3};
 assert.equal(panel('colors',c).components[0].toJSON().components[0].custom_id,'rb:open:colors');
 const view=privatePanel('colors',c,{roles:{cache:new Set(['2'])}});
 const menu=view.components[0].toJSON().components[0];
 assert.equal(menu.max_values,1);
 assert.equal(menu.options[1].default,true);
 assert.equal(menu.custom_id,'rb:select:colors:3');
});
test.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
