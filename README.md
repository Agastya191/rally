<p align="center"><img src="assets/icon.png" width="96" alt="rally icon"></p>

<h1 align="center">rally</h1>

<p align="center">by <a href="https://github.com/hearth-studio">hearth studio</a></p>

Events, RSVPs and reminders for any Discord server. Post an event with `/event create`. Members tap
**Going / Maybe / Can't make it**, everyone sees the time in their own time zone, and everyone going is
pinged before it starts.

**[Add Rally to your server](https://discord.com/oauth2/authorize?client_id=1579981479738474518)** · **[Support server](https://discord.gg/57mvCd2AMS)** ·
[Privacy Policy](docs/privacy.md) · [Terms of Service](docs/terms.md)

## Features

- Natural-language times: `friday 8pm`, `tomorrow 18:30`, `in 2 hours`, `2026-12-31 21:00`, `8pm EST`
- Times render in each viewer's local time zone (Discord timestamps)
- Attendance caps with an automatic waitlist that moves people up when spots open
- Automatic reminders (15 minutes to 1 day before), plus `/event remind` to ping manually
- RSVPs close and the post updates when the event starts
- "Add to calendar" button (Google Calendar)
- Per-server default time zone
- No privileged intents. Only the `Guilds` intent is used.

## Commands

| Command | Options | What it does | Who can use it |
| --- | --- | --- | --- |
| `/event create` | `title`, `when`, optional `description`, `timezone`, `cap`, `reminder` | Post an event with RSVP buttons | Anyone (admins can restrict it in Server Settings → Integrations → Rally) |
| `/event list` | none | Upcoming events in this server | Anyone |
| `/event cancel` | `event` | Cancel an event. The post is marked cancelled | Host, Manage Events, or Manage Server |
| `/event remind` | `event`, optional `message` | Ping everyone going right now | Host, Manage Events, or Manage Server |
| `/event timezone` | `zone` | Set the server's default time zone for new events | Manage Server |
| `/help` | none | How to use Rally | Anyone |
| `/ping` | none | Bot latency | Anyone |

`/event` commands only work inside servers, not in DMs.

Limits: 50 upcoming events per server, scheduled up to one year ahead, caps up to 1,000 people.

## Invite

Use the link above, or build one from the Application ID:

```
https://discord.com/oauth2/authorize?client_id=YOUR_CLIENT_ID&permissions=19456&scope=bot+applications.commands
```

Scopes: `bot applications.commands`. Permissions: View Channels, Send Messages, Embed Links (`19456`).
Send Messages is only used for reminder pings. Event posts and RSVP updates go through interactions.

## Support

Questions, bugs or data deletion requests: [support server](https://discord.gg/57mvCd2AMS).

## Self-hosting

1. `npm install`
2. Copy `.env.example` to `.env` and fill in `DISCORD_TOKEN` and `CLIENT_ID` (and `GUILD_ID` for a test server).
3. `npm run deploy` registers slash commands (instantly in `GUILD_ID`, or globally if it's empty).
4. `npm run dev` starts the bot with auto-reload. In production, `npm run build && npm start`.

Data is stored in SQLite at `data/rally.db` (change with `DATA_DIR`). Back up that folder in production.
See [docs/DEPLOY.md](docs/DEPLOY.md) for running it 24/7 on a server.

## Data stored

- Per event: server ID, channel ID, message ID, host's user ID, title, description, start time, time zone, cap,
  reminder setting, and when it was created
- Per RSVP: user ID, status (going / maybe / can't / waitlist), time of last change
- Per server: default time zone
- Everything for a server is deleted when Rally is removed from it. Removals that happen while Rally is offline
  are cleaned up the next time it starts.
- Past events are kept until then (there is no automatic expiry yet).

## Scaling notes

- A single process handles up to about 2,500 servers. Past that, Discord requires sharding (`ShardingManager`).
  The reminder scheduler and the startup cleanup of removed servers must then run on one shard only, or move to
  a shared database such as Postgres.
