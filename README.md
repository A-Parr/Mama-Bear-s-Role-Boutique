# Mama Bear's Role Boutique v1.0.0 🐻

A Discord self-service role catalogue for Mama Bear's Server. It uses regular Discord slash commands, buttons and private dropdown menus. No message-content, presence or server-members privileged gateway intents are required.

## 1. Create the Discord application

1. Visit https://discord.com/developers/applications and select New Application.
2. Name it Mama Bear's Role Boutique. In Bot, create/reset its token and keep it private.
3. Configure a server installation using the bot and applications.commands scopes.
4. For the bot, grant **Manage Roles**, **View Channels**, **Send Messages**, **Embed Links**, and **Read Message History**. Do not grant Administrator just to run this bot.
5. Install it into Mama Bear's Server. In Server Settings > Roles, move its bot role **above every assignable boutique role** but below Trusted/Moderator/Admin staff roles. Never place staff or sensitive access roles in the boutique.
6. Right-click the server and Copy Server ID (enable Developer Mode if necessary).

## 2. Host on Railway

1. Extract this ZIP. Upload the extracted project files to the root of a new GitHub repository. Include package.json, index.js, core.js, Dockerfile, railway.json and the test directory. Do not upload any real .env or token.
2. In Railway, create a service from that GitHub repository. It builds with the provided Dockerfile.
3. In Variables add:
   - DISCORD_TOKEN = your bot token
   - GUILD_ID = your Discord server ID
   - DATA_DIR = /data
4. Attach a Railway persistent volume to the service, mounted at /data. This is required for preserving the collections, panel references, activity counts and settings through redeploys.
5. Deploy a **single replica**. This is a Discord Gateway worker, not a web server; no public domain or HTTP health check is needed.
6. Look for "Role Boutique online as..." in deployment logs.
7. Open Discord and type /boutique. Guild registration normally appears quickly; if needed reload the client. Without GUILD_ID the command registers globally and may take longer to appear.

## 3. Stock your boutique

Create ordinary Discord roles in Server Settings > Roles first. The bot does not create roles or change their permission settings. Existing Carl-bot roles can be reused, but disable the corresponding Carl-bot panels after verifying the new panels so the two bots don't conflict.

Run /boutique setup as an administrator to create ten empty suggested collections:
colors, pronouns, gaming, creative, notifications, social, birthday, night-owls, enchanted, animals.

Example:
- /boutique addrole collection:colors role:@Lavender
- /boutique addrole collection:colors role:@Amethyst
- /boutique addrole collection:colors role:@Silver
- /boutique publish collection:colors channel:#role-boutique

Colors are single-choice by default; choosing a new color removes the previous color configured in that collection. Other roles remain unchanged. Discord may permit other color roles to take precedence according to role hierarchy.

Each public panel opens a personalized, private dropdown. Members see their current selections, choose which roles to retain, or clear that collection. Public panels remain usable after bot restarts as long as saved data persists. A fresh selection replaces the previous choices within that collection, not across the server.

## Commands

Member-facing:

- /boutique browse — privately browse stocked collections
- /boutique myroles — view your configured boutique roles
- /boutique reset — confirm removal of all currently configured boutique roles
- /boutique help — instructions

Administrator-only:

- /boutique setup — add missing preset collections; preserves existing collections
- /boutique collections — list your collection IDs
- /boutique category collection:<id> name:<display name> mode:<single|multiple> — create/update a collection
- /boutique addrole collection:<id> role:<role> label:<optional display text>
- /boutique removerole collection:<id> role:<role> — removes availability; existing role holders retain it
- /boutique publish collection:<id> channel:<channel> — post one permanent panel per collection
- /boutique refresh collection:<id> — update saved panel; if a deleted panel is detected, publish again
- /boutique settings audit:<enable|disable> channel:<optional channel> — optional private staff audit logs, off by default
- /boutique stats — total successful individual role additions/removals per collection since creation; not live role-holder counts

You can configure 25 collections with up to 25 existing Discord roles each. A role can appear in only one collection. Collection IDs are lowercase letters, digits and hyphens. Commands remain visible to members, but every configuration operation checks Administrator permission.

## Permission and privacy safeguards

- Member changes apply only to their own server membership; no arbitrary member or arbitrary role selection.
- Every change checks actual role hierarchy, role management permissions, managed-role restrictions, and elevated server/channel permission flags.
- Staff should still review all channel access associated with any offered role, since assigning a role can grant access to private channels even without moderation permissions. Keep staff, confidential support, paid/VIP, verification and access-control roles out of the catalogue unless intentionally making them self-selectable.
- Members receive ephemeral confirmations. Public panel messages contain role labels only.
- Optional audit records contain member ID, collection ID and added/removed role IDs. The bot refuses audit setup when @everyone can view the channel. Verify permissions for all other roles yourself.
- Data is separate per server. The bot stores configuration and aggregate counts, not a separate database of member role choices. Discord stores actual member assignments.
- Stale selection menus are rejected after edits. Reopen the collection.
- Failed or partial changes are reported; re-open the menu to see actual current assignments.
- Run one service replica; the JSON database is atomically saved and is not designed for multiple concurrent processes.
- Back up /data/boutique.json regularly.

## Local run and validation

Use Node.js 22.12+:
```sh
npm install
cp .env.example .env
# Edit .env and set DATA_DIR=./data for local testing
npm test
npm run check
npm start
```

The included tests cover role change planning, scoped clearing, invalid selections, collection IDs, persistence, and serialized operations. A live Discord test with your bot token is required to verify deployment, UI and server permissions. Start with a non-privileged test role in a private test channel before migrating your public roles.
