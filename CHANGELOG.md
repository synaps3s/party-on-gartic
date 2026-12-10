# Changelog

## 0.7.0 (2026-12-10)

- Moderation, on Gartic's moderator page: the lines a drawing covered up (rubbed out, filled over with the bucket, under a white box, drawn over) are drawn on its card in orange and the card is tagged HIDDEN LINES, since Gartic's album replays them for everyone. Shading in the same colour family, and a spot filled again in another colour, don't count. A count at the top says how many
- Pictures sent by a bot are blocked by themselves and tagged DRAWN BY A BOT, and Confirm is pressed about 3 s before the moderator's time runs out, since Gartic lets through what isn't confirmed. A card the moderator lets through stays through. Bots that paint pictures one over another get the orange mark
- Latecomers in a room for Twitch or Discord accounts get a room for the same accounts: the bot comes in with the host's Gartic login, sent only to Gartic's game server. If Gartic makes an open room anyway, it's closed and the box asks the host to sign in again
- The latecomers' pages go through the moderator's checks before the host's album shows them: a bot's picture comes as Gartic's block sign, and what a drawing covered up, or had before a clear, is taken out of it

## 0.6.1 (2026-12-07)

- The latecomers are in Gartic's list of players from the album's start, after the room's players, instead of coming in at its end. Their books follow the room's last one the way Gartic goes on: by themselves in an automatic album, 3.4 s after the last book as Gartic's next one would come, and with the host's own Next and Show in an album by hand. Books already shown come back whole
- A latecomer who drew nothing gets a blank page, as in Gartic, instead of no book

## 0.6.0 (2026-12-06)

- Latecomers and Party mode are apart. Party mode is off unless turned on in the popup: off, there's no Party tile and no shared drawing, and Latecomers works the same
- The latecomers show in Gartic's list of players while their books are on, each highlighted on their own book; Gartic's Next and Previous go through their books and back to the room's last one, and they leave the list in the lobby
- The latecomers' link follows the room only while it has Masterpiece; in another game, or out of the room, it brings nobody. With more Gartic tabs it goes to the Masterpiece in sight last, unless the one holding it is in a game, and the box of the others has a button to take it. A tab without a Masterpiece no longer touches it
- The extension connects to the server only when something needs it: Party mode on, or a host with Latecomers on in a Masterpiece. Before, every Gartic tab did. A lost connection is tried again up to every 60 s instead of 15 s
- The popup's address field is called Server: both things use it
- The server serves the privacy policy at `/privacy`, and no longer writes nicknames or Gartic room codes in its log

## 0.5.0 (2026-12-06)

- Latecomers, for the host of a Masterpiece: a link of yours on the Party server. Until the game starts it brings people to your room; after, to a room of their own that your extension opens in the background, with no tab. There they draw while you do, their round ends when you press Done, and their drawings come at the end of your album. Only the host needs the extension
- The server's address can be built in with `extension/config.js`, which stays out of the repo. **Default** in the popup goes back to it, and keeps following it in later updates
- `server/install.sh` sets up the server on a Linux machine (service, nginx, HTTPS), and `server/worker.js` is a Cloudflare Worker that keeps the server's address hidden

## 0.4.0 (2026-12-06)

- While Gartic's zoom is on, a map of the whole paper in its bottom right corner: the party's drawing, the part on screen, and a dot where each of the others is drawing. Press or drag on it to move the view there

## 0.3.1 (2026-12-06)

- At the end of the party drawing the host gets Gartic's end-of-album buttons straight away (Previous, New game) instead of Next, when only party pages are left. Those pages never show, and the host's extension takes Gartic's server past them

## 0.3.0 (2026-12-06)

- The album is Gartic's own: the first page of a player in the party has the whole drawing, replayed and saved as PNG by Gartic. The other party pages don't show it again, and the host's extension turns them by itself. Players outside the party keep their own page
- The separate album panel is gone

## 0.2.0 (2026-12-06)

- Works with Ps On Gartic on, in its Gartic look
- While someone draws, the others see a dot in their colour with their name, and the line following it instead of jumping once a second
- A line whose last points leave late is finished anyway, when the next piece starts or after 1.5 s
- Only Artist Tools and Gartic Big Canvas make a player draw alone, and the box says which one
- Next to Ps On Gartic the box sits at the bottom left, shorter

## 0.1.1 (2026-12-06)

- Everyone with the extension sees the Party tile; only the host can pick it
- The tile's picture is Masterpiece's, three times, taken from Gartic's own tile

## 0.1.0 (2026-12-06)

- First version: the Party tile in the lobby, the shared drawing live, Gartic's bucket and colour picker on it, undo and redo for everyone, an album panel with the one drawing, the host's removals, and the relay server
