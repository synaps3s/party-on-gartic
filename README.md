<p align="center"><img src="docs/images/icon-512.png" alt="Party on Gartic" width="128"></p>

# Party on Gartic

A Chrome extension I made for [Gartic Phone](https://garticphone.com), for anyone who plays it. It does three things, and they're apart: you can use any one without the others.

- **[Latecomers](#latecomers)**, for the host of a Masterpiece: a link that lets people who arrive after the start still play, and their drawings come at the end of your album. Only the host needs the extension. It's in the box that shows next to Gartic's lobby once you pick Masterpiece, and it doesn't need Party mode.
- **[Party mode](#party-mode)**, off unless you turn it on in the extension's popup: a Party game in Gartic's lobby, where everyone in the room who has the extension draws one drawing together.
- **[Moderation](#moderation)**, on Gartic's moderator page: the lines a drawing covered up, drawn in orange on its card, and pictures sent by a bot blocked by themselves. Only the moderator needs the extension, and what they block is blocked for everyone.

None of them changes the game. Everyone draws with Gartic's own pen, on their own sheet, within Gartic's own limits.

The website, where you can try being the latecomer yourself: **[synaps3s.github.io/party-on-gartic](https://synaps3s.github.io/party-on-gartic/)**.

[Latecomers](#latecomers) · [Party mode](#party-mode) · [Moderation](#moderation) · [How to install](#how-to-install) · [The server](#the-server) · [How I built it](#how-i-built-it) · [Tests](#tests) · [What's next](#whats-next) · [Credits](#credits)

## Latecomers

Gartic makes whoever comes after the start wait for the next game. With Latecomers, they play this one.

1. Open a room and pick **Masterpiece**, as always. The **Latecomers** box shows at the top left: turn it on.
2. Share its link. Until the game starts it brings people straight to your room.
3. Once the game has started, the same link takes them to a room of their own that your extension opens in the background, with no tab. A bot with your name runs it: it starts their round 10 seconds after the first latecomer comes in (so those coming together draw together), draws one line of its own, and presses Done when you do, so their round ends with yours.
4. In the album they're in Gartic's list of players from the start, after your players, as if they'd been there all along. Their books come right after your players' books, the way Gartic goes on: by themselves in an automatic album, with your own Show and Next when you go by hand. Each one is highlighted on their own book, and Previous goes back through them.

| Who | What they see |
|---|---|
| The host, with the extension | Their room as always; the latecomers' books at the end of the album |
| The players in the room | A normal Masterpiece |
| A latecomer, through the link | Their own room with the host's bot, the round ending with the host's, and their own album |

In a room for Twitch or Discord accounts (Gartic's room code starts with 1 or 2), the latecomers' room is for the same accounts: the bot comes in with the host's Gartic login, which goes only to Gartic's own game server, so latecomers sign in as in the room. If Gartic makes an open room anyway (the login has run out), it's closed at once and the box asks the host to sign in again.

Nobody moderates the latecomers' room, so their pages go through [Moderation](#moderation)'s checks before your album shows them: a bot's picture comes as Gartic's block sign, and what a drawing covered up is taken out of it, so its replay never shows it.

Nobody but the host needs the extension. Every host has a link of their own, so any number of hosts can use it at the same time: each one's bots run in their own browser. The link stays the same from game to game, and it follows your room only while it has Masterpiece: pick another game, or leave, and it brings nobody until you have a Masterpiece again (the page it opens tries again by itself). With Gartic open in more tabs, it goes to the Masterpiece you had in sight last, unless the one holding it is in a game; the other tabs' box says so, with a button to take it there.

## Party mode

Off unless you turn it on: click the Party on Gartic icon, switch on **Party mode**, and reload Gartic. Everyone who wants to draw together needs the extension with Party mode on; the others play a normal Masterpiece and don't notice a thing. I made it for big rooms: Gartic takes up to 50 players, and Party is built for 40 and more.

- **A Party tile in the lobby.** Everyone with Party mode on sees it, first among Gartic's games; only the host can pick it, as with every game in Gartic. Its picture is Masterpiece's own, three times, like three people drawing: it's taken from Gartic's tile while you play, so no Gartic drawing ships with the extension.
- **One drawing for everyone.** Your lines go to Gartic as always, and to the server, which passes them on. Everyone in the party sees one drawing: everyone's lines, in the order they were drawn.
- **Live lines with names.** While someone draws, the others see a dot in that player's colour with their name, and the line following it, instead of jumping forward once a second as Gartic sends it.
- **Bucket and colour picker on the shared drawing.** Gartic's bucket stops at everyone's lines, not only at yours.
- **Undo and redo** take back your own lines, for everyone.
- **A map of the paper while zoomed in.** Gartic's own zoom (its + and - keys, or Cmd/Ctrl and the wheel) goes up to 3x; while it's on, a map in the paper's corner shows the whole drawing, the part on screen, and a dot where each of the others is drawing. Press or drag on it to move the view there.
- **The album is Gartic's own,** with the party drawing in it once, replayed and saved as PNG by Gartic itself. The pages of the other players in the party would show the same drawing again, so they never show: when only those are left, the host gets Gartic's end-of-album buttons straight away (Previous, New game) instead of Next. Players outside the party keep their own page.
- **For the host:** from the box at the top left, take someone's lines off the shared drawing.
- **Plays well with Ps On Gartic** in its Gartic look. Extensions that redraw Gartic's paper (Artist Tools, Gartic Big Canvas) make that player draw alone, and the box says which one.

How to play:

1. Everyone who wants to draw together turns on Party mode.
2. The host opens a room and picks **Party**. Gartic switches to Masterpiece, and everyone in the party sees "Party is on".
3. Start, and draw. The box at the top left says how many are drawing together.
4. Press Done: the album shows the drawing once.

| Who | What they see |
|---|---|
| Has the extension, Party mode on | One drawing, live and in the album |
| Doesn't have it, or has Party mode off | A normal Masterpiece: their drawing is theirs alone, and their album page has their own lines |
| Also has Ps On Gartic, in its Gartic look | The same as with Party on Gartic alone |
| Has Artist Tools or Gartic Big Canvas on | Draws alone, and the box says which extension keeps them out |
| Has an extension that only changes the look (Garticverse, NataDeGallery, Streamer Tools, Custom Avatars) | No change |

Latecomers works in a Party game too: the latecomers draw in their own room as in any Masterpiece.

## Moderation

Gartic's moderator page (`mod.garticphone.com`) gets every drawing of the turn, whole, before anyone else sees it, and what's blocked there is blocked for everyone, players without any extension included: the album shows Gartic's block sign instead, with no replay. With Party on Gartic, the moderator's page also reads how each drawing was made:

- **Hidden lines.** Something drawn and then covered up (rubbed out, filled over with the bucket, hidden under a white box or drawn over) doesn't show on the card, but Gartic's album replays the drawing line by line and shows it to everyone. Those lines are drawn over the card in orange, and the card is tagged HIDDEN LINES. Shading, a colour laid over a close one of the same family, doesn't count, and neither does a spot filled again in another colour. Blocking is up to the moderator.
- **Bot pictures.** Pictures sent by a bot, like a photo painted with thousands of bucket fills, are blocked by themselves and tagged DRAWN BY A BOT, and Confirm is pressed about 3 seconds before the moderator's time runs out, since Gartic lets through whatever isn't confirmed. A card the moderator lets through stays through. The bot it knows for sure is Gartic Phone DrawBot: its pieces have numbers no hand drawing reaches, and its fills are joined by boxes of no size. Other bots that paint pictures one over another get the orange mark.
- A count at the top of the page: how many drawings came from a bot, how many have hidden lines.

Only the moderator needs the extension, and it all happens in their browser: nothing is sent anywhere. It doesn't tell what a drawing shows, so a drawing in plain sight still takes the moderator's eye.

## How to install

It's loaded by hand, from this repo.

1. **Make a folder that will stay where it is.** Chrome loads the extension from it every time it starts.
2. Copy everything inside `extension/` into it (`manifest.json`, `background.js`, `popup.html`, `popup.js`, `icons`, `src`).
3. In Chrome open `chrome://extensions`, turn on **Developer mode** (top right), click **Load unpacked** and pick your folder.
4. If your copy has no server built in (no `config.js`), click the Party on Gartic icon, paste the server's address, press **Save**, and reload Gartic.

To update, copy the new files over the old ones in the same folder and press the reload arrow on the extension's card. An address saved in the popup stays; **Default** goes back to the built-in one.

It works in Chrome 116 or later and in the browsers built on it, on a computer.

## The server

`server/server.js` is a small server in Node, with only `ws`, that both things use. For Latecomers it keeps the hosts' links. For Party mode it's a relay, with rooms keyed by Gartic's room code: it passes on lines, undos and cursors, keeps the round's drawing for whoever reloads or comes in during the round, and the host's removals. Limits: 60,000 pieces per round, 80 messages a second per connection, 4 MB per message. The extension connects to it only when something needs it: Party mode on, or a host with Latecomers on in a Masterpiece. Through a Cloudflare Worker each connection is one request on the worker's daily quota (100,000 on the free plan); the messages on it aren't counted. A lost connection is tried again after 1, 2, 4... up to 60 seconds.

- **On your own computer:** `npm install` in `server/`, then `./start-server.sh`. It starts the server on port 8790 and a temporary Cloudflare tunnel (`cloudflared`, no account), and prints the `wss://` address for the others. That address changes every time the tunnel starts.
- **For good:** on a Linux machine with nginx and certbot, copy `server/` there, point a name at the machine, and run `sudo bash install.sh that.name`. It makes a systemd service on 127.0.0.1:8790, nginx in front of it with HTTPS (Gartic is on https, so it has to be `wss://`), and can be run again any time.
- **Without showing the server:** `server/worker.js` is a Cloudflare Worker (free, no domain needed) that passes everything on, WebSocket included. Set its `ORIGIN` variable to the server's https address, use the worker's address in the extension, and run `install.sh` again with `--cloudflare-only`: then only Cloudflare gets through to the server, and the links people open show the worker's address.
- **Built in:** copy `extension/config.example.js` to `extension/config.js` and put the address there. The extension uses it unless someone saved another one in the popup, and nobody has to paste anything. `config.js` stays out of git, so the address isn't in the repo; it's in the extension you hand out, as with any extension.

The server also serves the privacy policy, at `/privacy`, and its log has times, room numbers and link ids: no names and no room codes.

The latecomer links live on the server too: `GET /<id>` sends whoever opens one to the room the host's extension says is open for them. Each link has a secret only its host's extension knows, kept hashed in `links.json`.

## How I built it

- **Why it holds 40 people.** Gartic's server takes about 16 pieces every 2 seconds from each player. Here everyone sends only their own lines, on their own sheet, so nobody goes over; the server only passes messages along.
- **Your lines** are read as they leave for Gartic (`42[2,7,...]`: a piece starts, a line's points so far, an undo) in `src/socket.js`. A line also counts as finished when another piece starts or after 1.5 s of nothing new, because Ps On Gartic can hold the last points back under Gartic's limit.
- **The paper:** Gartic's canvas stays, hidden; ours sits over it with everyone's drawing, in a shadow root so other extensions looking for Gartic's canvases find only Gartic's (`src/canvas.js`). Gartic's bucket and colour picker copy its canvas when you click: at that moment they get ours.
- **The map** (`src/minimap.js`) reads Gartic's zoom from the paper's transform. To move the view it also sets where Gartic keeps it, a ref of its drawing screen, so Gartic's own pan and zoom go on from there.
- **Latecomers** (`src/late.js`). One Gartic player is one connection to Gartic's game server, so the host's extension can be several players at once, without tabs: each bot is a WebSocket to Gartic, opened from a hidden frame so the lines Party and Ps On Gartic watch on the page stay the host's. In a Masterpiece the turn ends on the host's decision: the owner's Done starts a clock and the turn ends for everyone, so a bot that owns the room ends its latecomers' round with yours. The bot runs its room's album and keeps their pages. When the host's album starts, the latecomers go into Gartic's list of players, with ids of their own, as people coming in without Gartic's sound, after the room's own: Gartic highlights the player whose number is the book's, so at the end of the room's last book it offers Next, and the last latecomer's book ends the album. Gartic's server is done with its album by then, so their books are handed to Gartic's page from here: at the pace of Gartic's automatic album (3.4 s after the last book, as its next one would come), or with the host's own Show and Next by hand, and whole when the host comes back to them.
- **Cursors** (`src/cursors.js`): while the pen is down your position goes out 12 times a second, as fractions of the paper; the server sends everyone's together every 60 ms. The others' live line is drawn on up to the cursor, and Gartic's real points take over as they come.
- **The album** (`src/album.js`): Gartic reads its messages through `onmessage`, so on Gartic's connection alone that's wrapped, and the album's messages pass through the extension first. Other extensions listen with `addEventListener` and get them as Gartic sent them.
- **Drawing like Gartic:** the renderer (`src/render.js`) is Ps On Gartic's port of Gartic's own drawing code. None of Gartic's code is in this repo.
- **Party mode off** means no Party tile and no room on the server: the page still reads Gartic's room and who the host is, for Latecomers.
- **Moderation** (`src/moderator.js`): the moderator page's cards hold Gartic's pieces in its props. Each drawing is drawn twice off screen, whole and piece by piece, and a line whose pixels are gone from the finished drawing was covered up; the work is cut in slices so the page never stalls (50 drawings in about 0.2 s). A bot's card is blocked with one click per tick, as Gartic's page takes them, and a click that didn't take is tried again; Confirm sends the turn's blocks to Gartic's server, which goes on about 2 s after the moderator's time (12 s and 1.5 s per card).
- **One permission,** `storage`, for the server's address and Party mode. Other extensions are recognised from what they show on Gartic's page.

## Tests

- `tests/party.js`: two players with Party mode on, each in their own headless Chrome on a recorded Gartic client with a fake Gartic server, and a server of their own on port 8799, so a live one on 8790 is left alone. It goes through the lobby tile, Party on, the named cursor and its line, each one's lines on the other's paper, the bucket stopping at the other's lines, undo and redo, the map while zoomed in, and the album. The Gartic bench isn't in this repo: `GARTIC_BENCH` points to it.
  - `PSOG=1`: the host has Ps On Gartic on too (`PS_ON_GARTIC` points to it, `PSOG_LOOK` picks its look).
  - `ALBUM=hand-party`: the host turns the album's pages by hand. `ALBUM=hand`: the same, with a bot outside the party as third player. The fake server's album by hand is a model of Gartic's, not a recording.
  - `PARTY_MODE=off`: a host and a player with Party mode off: no tile and no room on the server, the Latecomers box on Masterpiece, the latecomer in Gartic's list of players from the album's start, their book after the room's last one (by itself, as Gartic's next book would come; with `ALBUM=hand-party`, with Next and Show by hand), Previous and Next through it, and off the list back in the lobby.
  - Pictures of each step go to `tests/output/`.
  - `ROOM_CODE=1BANC001` with `PARTY_MODE=off`: the room is for Twitch accounts, and the bot comes in with the host's login. `LATE_REPLY=0` with it: Gartic makes an open room for the bot, which is closed, and the host is told.
- `tests/moderator.js`: a page at `mod.garticphone.com` built like Gartic's moderator page, in headless Chrome: hidden lines found (rubbed out, under a box, under the bucket), shading and spots filled again left alone, a bot's picture blocked with one click and Confirm pressed by itself before the time runs out, a lost click tried again, a card let through by the moderator left alone, 50 drawings read without stalling the page, and latecomers' pages cleaned. Its drawings are in `tests/moderator-drawings.js`.
- `tests/player.js`: a player with a visible Chrome for live rooms, driven over HTTP on 127.0.0.1:9781.
- `tests/screens.js`: the Chrome Web Store pictures (1280x800, in `tests/output/store/`), through the server in `extension/config.js`: first a Masterpiece with Latecomers (the latecomer's book goes through the real injection; only the bot's room, which the bench's Gartic can't hold, is left out), then two players with Party mode on drawing a small scene together.

## What's next

- The Party tile in Ps On Gartic's Studio look, whose lobby covers Gartic's.
- Italian and Spanish, like Ps On Gartic.

## Credits

Made by **synaps3s**. The icon is made for Party on Gartic; the renderer comes from Ps On Gartic.

Party on Gartic isn't made by or connected to Gartic Phone. Gartic Phone belongs to its owners.
