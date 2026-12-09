> **DRAFT. Review before publishing.** Written from what Rally's code does as of version 0.1.0. Replace every
> `[BRACKETED]` placeholder. If you change what Rally stores, update this page. This is not legal advice.

# Rally Privacy Policy

_Last updated: [DATE]_

Rally ("the bot") is a Discord app for scheduling events and collecting RSVPs. It is run by [YOUR NAME OR
TEAM NAME] ("we"). This policy explains what Rally stores, why, and how to get it deleted.

## What Rally stores

Rally only stores what it needs to run events. It does not read message content in your server, and it
does not request any privileged Discord intents (Message Content, Server Members or Presence).

**When someone creates an event (`/event create`):**

- Server ID, channel ID and the ID of the event's message
- The Discord user ID of the person who created it (the host)
- The title and description the host typed
- Start time, time zone, attendance cap and reminder setting
- When the event was created, and whether it has been reminded, closed or cancelled

**When someone taps Going, Maybe or Can't make it:**

- Their Discord user ID
- Their choice (going, maybe, can't make it, or waitlisted)
- The time of their most recent change, which sets their place on the waitlist

**Server settings (`/event timezone`):**

- The server ID and its default time zone

Rally stores user IDs, not usernames, avatars or profiles. Names on event posts are shown by Discord.

## What Rally does not do

- It does not read, log or store messages in your server
- It does not store email addresses, IP addresses or payment details
- It does not sell, rent or share stored data with anyone
- It does not use stored data for advertising or profiling
- It does not send direct messages

## How the data is used

- To show the event post with the list of who is going, maybe, can't make it or waitlisted
- To move people from the waitlist when a spot opens
- To ping the people going when a reminder is due or the host sends one
- To list upcoming events and let hosts and moderators cancel them

Event titles, descriptions and RSVP lists are shown publicly in the channel where the event was posted, to
anyone who can see that channel.

## Third parties

- **Discord** delivers all commands and button presses to Rally and displays its messages. Discord's own
  [Privacy Policy](https://discord.com/privacy) applies to your use of Discord.
- **Hosting:** Rally runs on [HOSTING PROVIDER], which stores Rally's database and logs on its servers.
- **Google Calendar:** the "Add to calendar" button is a plain link. If you click it, your browser opens
  Google Calendar with the event's title and time filled in, and Google's privacy policy applies. Rally
  itself does not contact Google or send it any data.

## Logs

Rally writes technical logs to help fix bugs. They contain event numbers and error messages. When a request
to Discord fails, the log can include the content of that request, such as an event's title or the user IDs
being pinged. Logs are kept by [HOSTING PROVIDER] for [LOG RETENTION PERIOD] and are only used for
debugging.

## How long data is kept

- Events, RSVPs and server settings are kept while Rally is in the server.
- When Rally is removed from a server, everything stored for that server is deleted. If Rally is removed
  while it is offline, the data is deleted the next time it starts.
- [OPTIONAL, ONLY IF YOU ADD IT: Past events and their RSVPs are deleted automatically N days after they start.]
- Database backups are kept for [BACKUP RETENTION PERIOD], then deleted.

## Your choices and deletion requests

- You can change your RSVP at any time with the buttons on the event post.
- A host or moderator can cancel an event with `/event cancel`.
- A server admin can delete all of that server's Rally data by removing Rally from the server.
- To ask us to delete the data stored about you (for example your RSVPs) or to ask what we hold, contact us
  at [SUPPORT SERVER LINK OR EMAIL]. Include your Discord user ID. We will respond within [30] days.

## Children

Rally is only available through Discord, which requires users to meet its minimum age. Rally does not
knowingly collect any information beyond what is described above.

## Changes

If we change this policy, we will update the date above and post a notice in [SUPPORT SERVER].

## Contact

[SUPPORT SERVER LINK] · [CONTACT EMAIL]
