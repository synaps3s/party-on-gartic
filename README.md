<p align="center"><img src="docs/images/icon-512.png" alt="Party on Gartic" width="128"></p>

# Party on Gartic

A Chrome extension I made for [Gartic Phone](https://garticphone.com). It adds a game to Gartic's lobby, **Party**: everyone in the room who has the extension draws one drawing together and watches it grow while they draw. I made it for big rooms: Gartic takes up to 50 players, and Party is built for 40 and more.

Players without it play a normal Masterpiece and don't notice a thing.

It doesn't change the game. Everyone still draws with Gartic's own pen, on their own sheet, within Gartic's own limits: the extension only puts everyone's lines together on the screens of those who have it.

[What it does](#what-it-does) · [How to play](#how-to-play) · [Who sees what](#who-sees-what) · [How to install](#how-to-install) · [The server](#the-server) · [How I built it](#how-i-built-it) · [Tests](#tests) · [What's next](#whats-next) · [Credits](#credits)

## What it does

- **A Party tile in the lobby.** Everyone with the extension sees it, first among Gartic's games; only the host can pick it, as with every game in Gartic. Its picture is Masterpiece's own, three times, like three people drawing: it's taken from Gartic's tile while you play, so no Gartic drawing ships with the extension.
- **One drawing for everyone.** Your lines go to Gartic as always, and to the Party server, which passes them on. Everyone with the extension sees one drawing: everyone's lines, in the order they were drawn.
- **Live lines with names.** While someone draws, the others see a dot in that player's colour with their name, and the line following it, instead of jumping forward once a second as Gartic sends it.
- **Bucket and colour picker on the shared drawing.** Gartic's bucket stops at everyone's lines, not only at yours.
- **Undo and redo** take back your own lines, for everyone.
- **A map of the paper while zoomed in.** Gartic's own zoom (its + and - keys, or Cmd/Ctrl and the wheel) goes up to 3x; while it's on, a map in the paper's corner shows the whole drawing, the part on screen, and a dot where each of the others is drawing. Press or drag on it to move the view there.
- **The album is Gartic's own,** with the party drawing in it once, replayed and saved as PNG by Gartic itself. The pages of the other players in the party would show the same drawing again, so they never show: when only those are left, the host gets Gartic's end-of-album buttons straight away (Previous, New game) instead of Next. Players outside the party keep their own page.
- **Latecomers, for the host of a Masterpiece.** Gartic makes whoever comes after the start wait for the next game. Turn on **Latecomers** in the host's box and share its link: until the game starts it brings people to your room; once it has started, to a room of their own that your extension opens in the background, with no tab. A bot with your name runs it: it starts the round 10 seconds after the first latecomer comes in (so those coming together draw together), draws one line of its own, and presses Done when you do, so their round ends with yours. Their drawings come at the end of your album, after your players'. They see their own album; nobody but the host needs the extension.
- **For the host:** from the box at the top left, take someone's lines off the shared drawing.
- **Plays well with Ps On Gartic** in its Gartic look. Extensions that redraw Gartic's paper (Artist Tools, Gartic Big Canvas) make that player draw alone, and the box says which one.

## How to play

1. Everyone who wants to draw together installs the extension and puts the Party server's address in it ([The server](#the-server)).
2. The host opens a room and picks **Party**. Gartic switches to Masterpiece, and everyone with the extension sees "Party is on".
3. Start, and draw. The box at the top left says how many are drawing together.
4. Press Done: the album shows the drawing once.

## Who sees what

| Who | What they see |
|---|---|
| Has the extension | One drawing, live and in the album |
| Doesn't have it | A normal Masterpiece: their drawing is theirs alone, and their album page has their own lines |
| Also has Ps On Gartic, in its Gartic look | The same as with Party on Gartic alone |
| Has Artist Tools or Gartic Big Canvas on | Draws alone, and the box says which extension keeps them out |
| Has an extension that only changes the look (Garticverse, NataDeGallery, Streamer Tools, Custom Avatars) | No change |
| Came late, through the host's Latecomers link | Their own room with the host's bot, the round ending with the host's, and their own album. Their drawing is in the host's album at the end |

## How to install

It's loaded by hand, from this repo.

1. **Make a folder that will stay where it is.** Chrome loads the extension from it every time it starts.
2. Copy everything inside `extension/` into it (`manifest.json`, `background.js`, `popup.html`, `popup.js`, `icons`, `src`).
3. In Chrome open `chrome://extensions`, turn on **Developer mode** (top right), click **Load unpacked** and pick your folder.
4. If your copy has no server built in (no `config.js`), click the Party on Gartic icon, paste the Party server's address, press **Save**, and reload Gartic.

To update, copy the new files over the old ones in the same folder and press the reload arrow on the extension's card. An address saved in the popup stays; **Default** goes back to the built-in one.

It works in Chrome 116 or later and in the browsers built on it, on a computer.

## The server

`server/server.js` is a small relay in Node, with only `ws`. Rooms are keyed by Gartic's room code: it passes on lines, undos and cursors, keeps the round's drawing for whoever joins late or reloads, and the host's removals. Limits: 60,000 pieces per round, 80 messages a second per connection, 4 MB per message.

- **On your own computer:** `npm install` in `server/`, then `./start-server.sh`. It starts the server on port 8790 and a temporary Cloudflare tunnel (`cloudflared`, no account), and prints the `wss://` address for the others. That address changes every time the tunnel starts.
- **For good:** on a Linux machine with nginx and certbot, copy `server/` there, point a name at the machine, and run `sudo bash install.sh that.name`. It makes a systemd service on 127.0.0.1:8790, nginx in front of it with HTTPS (Gartic is on https, so it has to be `wss://`), and can be run again any time.
- **Without showing the server:** `server/worker.js` is a Cloudflare Worker (free, no domain needed) that passes everything on, WebSocket included. Set its `ORIGIN` variable to the server's https address, use the worker's address in the extension, and run `install.sh` again with `--cloudflare-only`: then only Cloudflare gets through to the server, and the links people open show the worker's address.
- **Built in:** copy `extension/config.example.js` to `extension/config.js` and put the address there. The extension uses it unless someone saved another one in the popup, and nobody has to paste anything. `config.js` stays out of git, so the address isn't in the repo; it's in the extension you hand out, as with any extension.

The latecomer links live on the server too: `GET /<id>` sends whoever opens one to the room the host's extension says is open for them. Each link has a secret only its host's extension knows, kept hashed in `links.json`.

## How I built it

- **Why it holds 40 people.** Gartic's server takes about 16 pieces every 2 seconds from each player. Here everyone sends only their own lines, on their own sheet, so nobody goes over; the Party server only passes messages along.
- **Your lines** are read as they leave for Gartic (`42[2,7,...]`: a piece starts, a line's points so far, an undo) in `src/socket.js`. A line also counts as finished when another piece starts or after 1.5 s of nothing new, because Ps On Gartic can hold the last points back under Gartic's limit.
- **The paper:** Gartic's canvas stays, hidden; ours sits over it with everyone's drawing, in a shadow root so other extensions looking for Gartic's canvases find only Gartic's (`src/canvas.js`). Gartic's bucket and colour picker copy its canvas when you click: at that moment they get ours.
- **The map** (`src/minimap.js`) reads Gartic's zoom from the paper's transform. To move the view it also sets where Gartic keeps it, a ref of its drawing screen, so Gartic's own pan and zoom go on from there.
- **Latecomers** (`src/late.js`). One Gartic player is one connection to Gartic's game server, so the host's extension can be several players at once, without tabs: each bot is a WebSocket to Gartic, opened from a hidden frame so the lines Party and Ps On Gartic watch on the page stay the host's. In a Masterpiece the turn ends on the host's decision: the owner's Done starts a clock and the turn ends for everyone, so a bot that owns the room ends its latecomers' round with yours. The bot runs its room's album, keeps their pages, and once yours is over the host's extension hands them to Gartic's page as more books, with ids of their own.
- **Cursors** (`src/cursors.js`): while the pen is down your position goes out 12 times a second, as fractions of the paper; the server sends everyone's together every 60 ms. The others' live line is drawn on up to the cursor, and Gartic's real points take over as they come.
- **The album** (`src/album.js`): Gartic reads its messages through `onmessage`, so on Gartic's connection alone that's wrapped, and the album's messages pass through the extension first. Other extensions listen with `addEventListener` and get them as Gartic sent them.
- **Drawing like Gartic:** the renderer (`src/render.js`) is Ps On Gartic's port of Gartic's own drawing code. None of Gartic's code is in this repo.
- **One permission,** `storage`, for the server's address. Other extensions are recognised from what they show on Gartic's page.

## Tests

- `tests/party.js`: two players in their own headless Chrome on a recorded Gartic client with a fake Gartic server, and a Party server of their own on port 8799, so a live one on 8790 is left alone. It goes through the lobby tile, Party on, the named cursor and its line, each one's lines on the other's paper, the bucket stopping at the other's lines, undo and redo, the map while zoomed in, and the album. The Gartic bench isn't in this repo: `GARTIC_BENCH` points to it.
  - `PSOG=1`: the host has Ps On Gartic on too (`PS_ON_GARTIC` points to it, `PSOG_LOOK` picks its look).
  - `ALBUM=hand-party`: the host turns the album's pages by hand. `ALBUM=hand`: the same, with a bot outside the party as third player. The fake server's album by hand is a model of Gartic's, not a recording.
  - Pictures of each step go to `tests/output/`.
- `tests/player.js`: a player with a visible Chrome for live rooms, driven over HTTP on 127.0.0.1:9781.
- `tests/screens.js`: the Chrome Web Store pictures (1280x800, in `tests/output/store/`): two players on the bench draw a small scene together through the Party server in `extension/config.js`. The latecomer's book in the last one goes through the real injection; only the bot's room, which the bench's Gartic can't hold, is left out.

## What's next

- The Party tile in Ps On Gartic's Studio look, whose lobby covers Gartic's.
- Italian and Spanish, like Ps On Gartic.
- In the album, Gartic's player list highlights the last player instead of the drawing's author, also for the latecomers' books.

## Credits

Made by **synaps3s**. The icon is made for Party on Gartic; the renderer comes from Ps On Gartic.

Party on Gartic isn't made by or connected to Gartic Phone. Gartic Phone belongs to its owners.
