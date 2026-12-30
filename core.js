const fs = require('node:fs');
const path = require('node:path');
const presets = [
  ['colors','🎨 Color Palette','single'],
  ['pronouns','🌈 Pronoun Corner','multiple'],
  ['gaming','🎮 Gaming Lounge','multiple'],
  ['creative','🎨 Creative Corner','multiple'],
  ['notifications','🔔 Notification Center','multiple'],
  ['social','🤝 Social Preferences','multiple'],
  ['birthday','🎂 Birthday Club','single'],
  ['night-owls','🌙 Night Owls & Early Birds','multiple'],
  ['enchanted','🧙 Enchanted Interests','multiple'],
  ['animals','🐾 Animal Lovers','multiple']
];
function createCategory(name, mode) { return {name, mode, roles:[], version:1, panel:null, changes:0}; }
function newGuild() { return {categories:{}, audit:null}; }
function validSlug(value) { return /^[a-z0-9][a-z0-9-]{0,39}$/.test(value) && !['constructor','prototype','__proto__'].includes(value); }
function plan(category, held, selected) {
  const allowed = new Set(category.roles.map(r=>r.id));
  const desired = new Set(selected);
  if (desired.size !== selected.length || selected.some(r=>!allowed.has(r))) throw new Error('This selection is no longer available. Reopen the collection.');
  if (category.mode==='single' && desired.size>1) throw new Error('Choose only one role in this collection.');
  return {remove:[...allowed].filter(r=>held.has(r)&&!desired.has(r)), add:[...desired].filter(r=>!held.has(r))};
}
function openStore(file) {
  fs.mkdirSync(path.dirname(file), {recursive:true});
  let data = {guilds:{}};
  if (fs.existsSync(file)) {
    data=JSON.parse(fs.readFileSync(file,'utf8'));
    if (!data.guilds || typeof data.guilds!=='object') throw new Error('Invalid boutique data file; restore a backup.');
  }
  return {
    guild(id) { return data.guilds[id] ??= newGuild(); },
    save() {
      const temp=file+'.tmp';
      fs.writeFileSync(temp,JSON.stringify(data,null,2),{mode:0o600});
      fs.renameSync(temp,file);
    }
  };
}
function locker() {
  const locks=new Map();
  return async function lock(key, task) {
    const previous=locks.get(key) || Promise.resolve();
    const next=previous.catch(()=>{}).then(task);
    locks.set(key,next);
    try { return await next; } finally { if (locks.get(key)===next) locks.delete(key); }
  };
}
module.exports={presets,createCategory,newGuild,validSlug,plan,openStore,locker};
