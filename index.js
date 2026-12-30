require('dotenv').config();
const {
  Client, GatewayIntentBits, Events, SlashCommandBuilder, ActionRowBuilder,
  ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, EmbedBuilder,
  PermissionFlagsBits: P, MessageFlags, ChannelType
}=require('discord.js');
const {presets,createCategory,validSlug,plan,openStore,locker}=require('./core');
const path=require('node:path');
const token=process.env.DISCORD_TOKEN;
if (!token) throw new Error('Set DISCORD_TOKEN in Railway Variables.');
const store=openStore(path.join(process.env.DATA_DIR || './data','boutique.json'));
const lock=locker();
const client=new Client({intents:[GatewayIntentBits.Guilds],allowedMentions:{parse:[]}});
const privateFlag=MessageFlags.Ephemeral;
const catOption=o=>o.setName('collection').setDescription('Collection ID, e.g. colors').setRequired(true).setMaxLength(40);
const string=(s,name,description,max=100,required=true)=>s.addStringOption(o=>o.setName(name).setDescription(description).setRequired(required).setMaxLength(max));
const adminCommands=new Set(['setup','category','addrole','removerole','publish','refresh','settings','stats','collections']);
const command=new SlashCommandBuilder().setName('boutique').setDescription('Mama Bear’s Role Boutique');
for(const [name,description] of [
  ['browse','Browse the boutique privately'],['myroles','See your boutique roles'],
  ['reset','Remove all your boutique roles after confirmation'],['help','How the boutique works'],
  ['setup','Create ten suggested collections (staff)'],['collections','List collection IDs (staff)'],
  ['stats','See role-change activity totals (staff)']
]) command.addSubcommand(s=>s.setName(name).setDescription(description));
command.addSubcommand(s=>{
  s.setName('category').setDescription('Create or update a collection (staff)').addStringOption(catOption);
  string(s,'name','Display name',80);
  return s.addStringOption(o=>o.setName('mode').setDescription('Selection mode').setRequired(true).addChoices({name:'Single choice',value:'single'},{name:'Multiple choice',value:'multiple'}));
});
command.addSubcommand(s=>{
  s.setName('addrole').setDescription('Allow an existing Discord role (staff)').addStringOption(catOption)
  .addRoleOption(o=>o.setName('role').setDescription('Discord role').setRequired(true));
  return string(s,'label','Optional display label',100,false);
});
command.addSubcommand(s=>s.setName('removerole').setDescription('Remove a role from a collection (staff)').addStringOption(catOption).addRoleOption(o=>o.setName('role').setDescription('Role to remove').setRequired(true)));
command.addSubcommand(s=>s.setName('publish').setDescription('Post a permanent collection panel (staff)').addStringOption(catOption).addChannelOption(o=>o.setName('channel').setDescription('Destination').addChannelTypes(ChannelType.GuildText,ChannelType.GuildAnnouncement).setRequired(true)));
command.addSubcommand(s=>s.setName('refresh').setDescription('Refresh a previously published panel (staff)').addStringOption(catOption));
command.addSubcommand(s=>s.setName('settings').setDescription('Set or disable optional role-change audit channel (staff)').addStringOption(o=>o.setName('audit').setDescription('Enable or disable logs').setRequired(true).addChoices({name:'Enable',value:'on'},{name:'Disable',value:'off'})).addChannelOption(o=>o.setName('channel').setDescription('Private staff audit channel').addChannelTypes(ChannelType.GuildText)));
const row=(...items)=>new ActionRowBuilder().addComponents(...items);
const button=(id,label,style=ButtonStyle.Secondary)=>new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
const embed=(title,desc)=>new EmbedBuilder().setColor(0x9C78CF).setTitle(title).setDescription(desc).setFooter({text:'Mama Bear’s Role Boutique 🐻'});
function category(data,slug) {
  if(!validSlug(slug)||!Object.hasOwn(data.categories,slug)) throw new Error('Collection not found. Use /boutique collections.');
  return data.categories[slug];
}
function panel(slug,c) {
  const description=c.roles.length ? 'Choose **Open collection** to privately select or change your roles.\n\n'+c.roles.map(r=>'• '+r.label).join('\n') : 'This collection is being stocked. Check back after staff add roles.';
  return {embeds:[embed(c.name,description)],components:[row(button('rb:open:'+slug,'Open collection',ButtonStyle.Primary).setDisabled(!c.roles.length))],allowedMentions:{parse:[]}};
}
function privatePanel(slug,c,member) {
  if(!c.roles.length) return {content:'This collection has no roles yet.',components:[]};
  const holding=c.roles.filter(r=>member.roles.cache.has(r.id));
  const selected=c.mode==='single'&&holding.length>1 ? [] : holding.map(r=>r.id);
  const menu=new StringSelectMenuBuilder().setCustomId('rb:select:'+slug+':'+c.version).setPlaceholder('Choose your roles').setMinValues(1).setMaxValues(c.mode==='single'?1:c.roles.length)
    .addOptions(c.roles.map(r=>({label:r.label,value:r.id,default:selected.includes(r.id)})));
  return {embeds:[embed(c.name,(c.mode==='single'?'Choose one role.':'Choose all roles you wish to keep in this collection.')+' Your selection replaces your previous choices here. Use Clear collection to remove them all.')],components:[row(menu),row(button('rb:clear:'+slug+':'+c.version,'Clear collection'))]};
}
const dangerous=['Administrator','ManageGuild','ManageRoles','ManageChannels','ManageMessages','ManageWebhooks','KickMembers','BanMembers','ModerateMembers','MentionEveryone','ManageNicknames','ManageThreads','ManageEvents','MoveMembers','MuteMembers','DeafenMembers','ViewAuditLog','ManageGuildExpressions','ManageEmojisAndStickers','ManagePermissions','ManageRoles','ManageGuild','ManageWebhooks','CreateGuildExpressions','CreateEvents','ManageEvents','ManageSoundboard','ManageVoiceStatus','ManageGuildAnalytics','PrioritySpeaker','ViewGuildInsights','ViewCreatorMonetizationAnalytics'].filter(n=>P[n]!==undefined).map(n=>P[n]);
async function guard(guild,id,actor) {
  const role=await guild.roles.fetch(id,{force:true});
  const me=await guild.members.fetchMe({force:true});
  if (!me.permissions.has(P.ManageRoles)) throw new Error('The bot needs Manage Roles.');
  if (!role||role.id===guild.id||role.managed||role.comparePositionTo(me.roles.highest)>=0) throw new Error('A role is missing, managed, or above the bot. Staff must check the role hierarchy.');
  if (actor && actor.id!==guild.ownerId && role.comparePositionTo(actor.roles.highest)>=0) throw new Error('You cannot configure a role at or above your own.');
  if (dangerous.some(p=>role.permissions.has(p,false))) throw new Error('Privileged roles cannot be offered in the boutique.');
  const channels=await guild.channels.fetch();
  for(const channel of channels.values()){
    const overwrite=channel?.permissionOverwrites?.cache.get(id);
    if(overwrite && dangerous.some(p=>overwrite.allow.has(p,false))) throw new Error('This role grants elevated channel permissions. Remove them before offering it.');
  }
  return role;
}
async function audit(guild,data,user,slug,result) {
  if(!data.audit||(!result.add.length&&!result.remove.length))return;
  try{
    const ch=await guild.channels.fetch(data.audit);
    if(!ch?.isTextBased()||ch.permissionsFor(guild.roles.everyone)?.has(P.ViewChannel)) {console.warn('Audit skipped: channel not verified private');return;}
    await ch.send({content:'Role Boutique • member '+user.id+' • '+slug+' • added: '+(result.add.join(', ')||'none')+' • removed: '+(result.remove.join(', ')||'none'),allowedMentions:{parse:[]}});
  }catch(e){console.warn('Audit failed:',e.message);}
}
async function apply(i,data,slug,c,chosen) {
  const member=await i.guild.members.fetch({user:i.user.id,force:true});
  const diff=plan(c,new Set(member.roles.cache.keys()),chosen);
  for(const id of [...diff.add,...diff.remove]) await guard(i.guild,id,null);
  const done={add:[],remove:[]};
  let failure=null;
  try{
    for(const id of diff.remove){await member.roles.remove(id,'Role Boutique self-selection');done.remove.push(id);}
    for(const id of diff.add){await member.roles.add(id,'Role Boutique self-selection');done.add.push(id);}
  }catch(e){failure=e;console.warn('Role change incomplete:',e.message);}
  c.changes+=done.add.length+done.remove.length;
  store.save();
  await audit(i.guild,data,i.user,slug,done);
  if(failure)throw new Error('Discord could not complete every change. Some roles may have changed; reopen the collection to check your current roles.');
  return done;
}
async function refresh(i,slug,c) {
  if(!c.panel)throw new Error('No published panel. Use /boutique publish.');
  const ch=await i.guild.channels.fetch(c.panel.channel);
  const msg=await ch.messages.fetch(c.panel.message);
  await msg.edit(panel(slug,c));
}
async function processCommand(i,data) {
  const name=i.options.getSubcommand();
  if(adminCommands.has(name)&&!i.memberPermissions.has(P.Administrator))throw new Error('Only server administrators can manage the boutique.');
  if(name==='help')return i.editReply({embeds:[embed('Welcome to the boutique','Use /boutique browse or a public collection panel to choose your own roles. /boutique myroles shows your roles. /boutique reset removes all boutique selections after confirmation. Staff manage the catalogue with /boutique setup, category, addrole, removerole, publish and refresh.')]});
  if(name==='browse'){
    const list=Object.entries(data.categories).filter(([,c])=>c.roles.length);
    if(!list.length)return i.editReply('No collections have been stocked yet.');
    const menu=new StringSelectMenuBuilder().setCustomId('rb:browse').setPlaceholder('Choose a collection').addOptions(list.map(([slug,c])=>({label:c.name,value:slug})));
    return i.editReply({embeds:[embed('🛍️ Browse the boutique','Select a collection below.')],components:[row(menu)]});
  }
  if(name==='myroles'){
    const m=await i.guild.members.fetch({user:i.user.id,force:true});
    const lines=Object.values(data.categories).flatMap(c=>{const roles=c.roles.filter(r=>m.roles.cache.has(r.id));return roles.length?[c.name+': '+roles.map(r=>r.label).join(', ')]:[];});
    return i.editReply({content:(lines.join('\n').slice(0,1900)||'You have no boutique roles.')+(lines.join('\n').length>1900?'\n…': '')});
  }
  if(name==='reset')return i.editReply({content:'Remove every currently configured boutique role you have? Other roles remain unchanged.',components:[row(button('rb:reset','Confirm reset',ButtonStyle.Danger))]});
  if(name==='setup'){
    for(const [slug,label,mode]of presets){if(Object.keys(data.categories).length>=25)break;data.categories[slug]??=createCategory(label,mode);}
    store.save();return i.editReply('Suggested collections created. Existing collections were preserved. Use /boutique collections and /boutique addrole to stock them.');
  }
  if(name==='collections'||name==='stats'){
    const lines=Object.entries(data.categories).map(([slug,c])=>slug+' — '+(name==='stats'?c.changes+' successful role changes':c.name+' ('+c.mode+', '+c.roles.length+'/25)'));
    return i.editReply((lines.join('\n').slice(0,1950)||'No collections yet.'));
  }
  if(name==='settings'){
    const mode=i.options.getString('audit',true),ch=i.options.getChannel('channel');
    if(mode==='on'){
      if(!ch||ch.permissionsFor(i.guild.roles.everyone)?.has(P.ViewChannel))throw new Error('Choose a staff-only channel hidden from @everyone.');
      const me=await i.guild.members.fetchMe();
      if(!ch.permissionsFor(me)?.has([P.ViewChannel,P.SendMessages]))throw new Error('The bot needs View Channel and Send Messages in the audit channel.');
      data.audit=ch.id;
    }else data.audit=null;
    store.save();return i.editReply('Audit logging '+(data.audit?'enabled. Verify only authorized staff have access.':'disabled.'));
  }
  const slug=i.options.getString('collection',true);
  if(name==='category'){
    if(!validSlug(slug))throw new Error('Use a lowercase ID made of letters, digits and hyphens (up to 40 characters).');
    if(!Object.hasOwn(data.categories,slug)&&Object.keys(data.categories).length>=25)throw new Error('Maximum 25 collections.');
    const label=i.options.getString('name',true),mode=i.options.getString('mode',true);
    if(!Object.hasOwn(data.categories,slug))data.categories[slug]=createCategory(label,mode);
    else {Object.assign(data.categories[slug],{name:label,mode});data.categories[slug].version++;}
    store.save();return i.editReply('Collection saved. Refresh its existing public panel if applicable.');
  }
  const c=category(data,slug);
  if(name==='addrole'){
    const role=i.options.getRole('role',true), actor=await i.guild.members.fetch({user:i.user.id,force:true});
    await guard(i.guild,role.id,actor);
    if(Object.values(data.categories).some(x=>x.roles.some(r=>r.id===role.id)))throw new Error('This role is already in a boutique collection.');
    if(c.roles.length>=25)throw new Error('A collection can contain up to 25 roles.');
    c.roles.push({id:role.id,label:i.options.getString('label')||role.name});c.version++;
    store.save();return i.editReply('Role added. Use /boutique refresh if the collection already has a public panel.');
  }
  if(name==='removerole'){
    const role=i.options.getRole('role',true);
    if(!c.roles.some(r=>r.id===role.id))throw new Error('This role is not in the collection.');
    c.roles=c.roles.filter(r=>r.id!==role.id);c.version++;store.save();
    return i.editReply('Role removed from the menu. Existing holders keep it; staff can remove it manually. Refresh the published panel.');
  }
  if(name==='publish'){
    if(!c.roles.length)throw new Error('Add at least one role before publishing.');
    const ch=i.options.getChannel('channel',true);
    if(c.panel)throw new Error('A panel is already registered. Use /boutique refresh. If it was deleted, refresh clears a missing-message reference.');
    const m=await ch.send(panel(slug,c));c.panel={channel:ch.id,message:m.id};store.save();
    return i.editReply('Panel published in <#'+ch.id+'>.');
  }
  if(name==='refresh'){
    try{await refresh(i,slug,c);}catch(e){if([10008,10003].includes(e.code)){c.panel=null;store.save();return i.editReply('Previous panel was deleted. Use /boutique publish to create another.');}throw e;}
    return i.editReply('Panel refreshed.');
  }
}
async function processComponent(i,data){
  const [prefix,action,slug,version]=i.customId.split(':');
  if(action==='browse'||action==='open'){
    const key=action==='browse'?i.values[0]:slug;
    return i.editReply(privatePanel(key,category(data,key),await i.guild.members.fetch({user:i.user.id,force:true})));
  }
  if(action==='reset'){
    let changed=0;const failures=[];
    for(const [key,c]of Object.entries(data.categories)){
      try{const result=await apply(i,data,key,c,[]);changed+=result.remove.length;}catch(e){failures.push(c.name);}
    }
    return i.editReply('Removed '+changed+' boutique role(s).'+(failures.length?' Some changes could not complete: '+failures.join(', ').slice(0,1200)+'. Check /boutique myroles.':''));
  }
  if(!['select','clear'].includes(action))throw new Error('Unknown boutique action.');
  const c=category(data,slug);
  if(String(c.version)!==version)throw new Error('This collection changed. Reopen it before selecting roles.');
  const diff=await apply(i,data,slug,c,action==='clear'?[]:i.values);
  return i.editReply({embeds:[embed('💜 Your choices are saved','Added '+diff.add.length+' role(s), removed '+diff.remove.length+'. You can reopen any collection to make changes.')],components:[]});
}
client.once(Events.ClientReady,async ready=>{
  try{
    const guildId=process.env.GUILD_ID;
    if(guildId){const g=await ready.guilds.fetch(guildId);await g.commands.create(command.toJSON());}
    else await ready.application.commands.create(command.toJSON());
    console.log('Role Boutique online as '+ready.user.tag);
  }catch(e){console.error('Command registration failed:',e.message);process.exitCode=1;client.destroy();}
});
client.on(Events.InteractionCreate,async i=>{
  if(!(i.isChatInputCommand()&&i.commandName==='boutique')&& !((i.isButton()||i.isStringSelectMenu())&&i.customId.startsWith('rb:')))return;
  if(!i.inGuild())return i.reply({content:'Use this in your server.',flags:privateFlag});
  try{
    await i.deferReply({flags:privateFlag});
    await lock(i.guildId,async()=>{
      const data=store.guild(i.guildId);
      if(i.isChatInputCommand())await processCommand(i,data);
      else await processComponent(i,data);
    });
  }catch(e){
    console.error('Boutique interaction:',e.message);
    const message=e.code?'Discord rejected this request. Check bot permissions and role hierarchy.':e.message;
    try{if(i.deferred||i.replied)await i.editReply({content:message.slice(0,1900),embeds:[],components:[]});else await i.reply({content:message.slice(0,1900),flags:privateFlag});}catch{}
  }
});
client.on(Events.Error,e=>console.error('Discord client error:',e.message));
client.login(token).catch(e=>{console.error('Login failed:',e.message);process.exitCode=1;});
module.exports={command,panel,privatePanel};
