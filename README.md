# Hide & Seek Safari

Multiplayer hide-and-seek in the browser. Flask + Flask-SocketIO on the server, plain HTML/CSS/JS canvas on the client.

## Run it

```bash
pip install -r requirements.txt
python app.py
```

Open http://localhost:5000. Friends on the same Wi-Fi open the LAN address printed in the terminal.
(The page loads Socket.IO and the Fredoka font from a CDN, so the browser needs internet access.)

## Flow
1. Design your animal (10 animals, each in its own signature outfit; change the top, bottoms, colours, hat, glasses and accessory), name it, log in.
2. Create a room (you get a 5-character code) or join with a friend's code. The lobby is a room you can walk around in: make paper planes at the desk (left) and snowballs at the machine (right), then throw them at friends. Space pushes, and if you both press it you fight. The host picks the map and presses Start.
3. When the game starts, Everyone else hides for 15 seconds while the seeker waits blindfolded.
4. The seeker has 120 seconds to touch every hider. "Play again" passes the seeker role to the next player.

## Characters
The animals are 2D cartoon characters drawn in the style of the reference sheet (natural proportions, dark-brown outlines, flat cel shading, jackets, wide trousers, sneakers, hands with fingers). Each one is drawn from three real 2D angles - front, back and side (mirrored for left) - with its own walk cycle per angle, plus idle, push, throw, hold and stun poses. Everything is drawn in code in `static/js/avatar.js`, so tops, bottoms, colours, hats, glasses and accessories are all customizable.

## Controls
- Move: WASD / arrow keys (touch devices get a joystick plus Push and Use buttons)
- Lobby: E (or click) at the desk / snowball machine to make something, then click a player or press F to throw it
- Space: attack anyone within reach
  - only one player presses Space: the other is pushed
  - both press Space: they fight (both frozen for ~1.4s, nobody is pushed)

## Maps
The host picks a map in the lobby (or Random for a new one each round): Meadow, Deep Forest, Desert, Snowfield and Hedge Maze.

## Rules worth knowing
- The seeker sees only a small circle of light; the rest is black. A glowing leaf at the edge of the light means a bush is rustling in that direction. The server also only sends the seeker players inside that circle.
- Stand near the middle of a bush to hide. The seeker can't see you, but other hiders still see your name tag, so keep moving or find a friend's bush and shove them out.
- Found players become ghosts and can see every hider on the map. Moving inside a bush makes it rustle.
- Pushing the seeker stuns them longer than a normal push, giving you time to run.
- Points: seeker +1 per catch (+1 if all caught), each hider who escapes +2.

Tweak timers, speeds and ranges in the constants at the top of `app.py`.
