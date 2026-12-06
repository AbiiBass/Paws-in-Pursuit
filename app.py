"""
Hide & Seek Safari - multiplayer server (Flask + Flask-SocketIO)

Run:  python app.py      then open http://localhost:5000
Friends on the same Wi-Fi can open  http://<your-LAN-IP>:5000
"""
import math
import random
import re
import socket as pysocket
import threading
import time
import os

from flask import Flask, render_template, request
from flask_socketio import SocketIO, emit, join_room, leave_room

app = Flask(__name__)
app.config["SECRET_KEY"] = "hide-and-seek-safari"
socketio = SocketIO(app, cors_allowed_origins="*", async_mode="threading")

# ----------------------------------------------------------------- tuning --
WORLD_W, WORLD_H = 2000, 1300
HIDE_TIME = 15            # seconds hiders get before the seeker opens their eyes
SEEK_TIME = 120           # seconds the seeker has to find everybody
MAX_PLAYERS = 10
TAG_RANGE = 38            # seeker touches a hider closer than this => found
ATTACK_RANGE = 78         # SPACE reaches this far
RESOLVE_DELAY = 0.2       # window in which two SPACE presses count as "both attacking"
ATTACK_COOLDOWN = 0.7
FIGHT_TIME = 1.4          # both pressed SPACE => brawl, nobody is pushed
PUSH_FORCE = 640          # px/s initial knock-back speed (client decays it, ~130px)
STUN_TIME = 0.5
SEEKER_STUN = 1.2         # a hider who shoves the seeker gets a head start
HIDE_FACTOR = 0.55        # stand within 55% of a bush radius to be hidden
SEEK_REVEAL = 85          # seeker sees hidden hiders closer than this
VISION_R = 230            # seeker only receives players inside this radius (client draws ~210)
TICK = 0.05

# ---- lobby room (players walk around while waiting) ----
LOBBY_W, LOBBY_H, LOBBY_MIN_Y = 1200, 760, 230
STATIONS = {"plane": (170, 360), "snow": (1030, 370)}   # paper desk / snowball maker
GRAB_RANGE = 190
THROW_COOLDOWN = 0.25

ANIMALS = ["dog", "cat", "giraffe", "koala", "elephant",
           "bunny", "panda", "tiger", "lion", "monkey"]
TOPS = {"hoodie", "jacket", "tee", "none"}
BOTTOMS = {"pants", "shorts", "skirt", "overalls"}
HATS = {"none", "cap", "beanie", "crown", "party", "cowboy", "wizard", "tophat"}
GLASSES = {"none", "round", "sunglasses", "heart"}
ACCS = {"none", "bowtie", "scarf", "headphones", "bandana", "necklace"}
HEX = re.compile(r"^#[0-9a-fA-F]{6}$")

lock = threading.RLock()
rooms = {}       # code -> room dict
sid_room = {}    # sid  -> code
profiles = {}    # sid  -> {name, avatar}


# ---------------------------------------------------------------- helpers --
def clean_name(n):
    n = re.sub(r"\s+", " ", str(n or "")).strip()[:14]
    return n or "Player"


def clean_avatar(a):
    a = a if isinstance(a, dict) else {}

    def hexc(v, default):
        return v if isinstance(v, str) and HEX.match(v) else default

    def pick(key, allowed, default):
        return a.get(key) if a.get(key) in allowed else default

    return {
        "animal": pick("animal", set(ANIMALS), "dog"),
        "top": pick("top", TOPS, "hoodie"),
        "topColor": hexc(a.get("topColor"), "#c8372d"),
        "bottom": pick("bottom", BOTTOMS, "pants"),
        "bottomColor": hexc(a.get("bottomColor"), "#2f3542"),
        "hat": pick("hat", HATS, "none"),
        "glasses": pick("glasses", GLASSES, "none"),
        "acc": pick("acc", ACCS, "none"),
    }


def new_code():
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    while True:
        code = "".join(random.choices(alphabet, k=5))
        if code not in rooms:
            return code


def new_player(name, avatar):
    return {
        "name": name, "avatar": avatar,
        "x": WORLD_W / 2, "y": WORLD_H / 2, "dir": 1,
        "role": "hider", "found": False,
        "pending": None, "press_t": -1e9,
        "cooldown_until": 0.0, "fight_until": 0.0, "stun_until": 0.0,
        "immune_until": 0.0, "last_move": 0.0, "moving": False,
        "hold": None, "throw_t": 0.0,
    }


def lobby_spawn(p):
    p["x"] = random.uniform(430, 770)
    p["y"] = random.uniform(430, 650)


def reset_lobby(room):
    """Everyone back on the lobby floor with a clean slate."""
    room["state"] = "lobby"
    for p in room["players"].values():
        lobby_spawn(p)
        p.update(role="hider", found=False, pending=None, press_t=-1e9, fight_until=0.0,
                 stun_until=0.0, immune_until=0.0, hold=None, cooldown_until=0.0)


def unique_name(room, name):
    taken = {p["name"] for p in room["players"].values()}
    if name not in taken:
        return name
    i = 2
    while f"{name[:11]} {i}" in taken:
        i += 1
    return f"{name[:11]} {i}"


def public_room(room):
    return {
        "code": room["code"], "host": room["host"], "state": room["state"],
        "round": room["round"], "max": MAX_PLAYERS, "map": room["map"],
        "players": [
            {"id": sid, "name": p["name"], "avatar": p["avatar"],
             "score": room["scores"].get(sid, 0)}
            for sid, p in room["players"].items()
        ],
    }


def broadcast_room(room):
    socketio.emit("room_update", public_room(room), to=room["code"])


def scoreboard(room):
    rows = [{"id": sid, "name": p["name"], "avatar": p["avatar"],
             "score": room["scores"].get(sid, 0)}
            for sid, p in room["players"].items()]
    rows.sort(key=lambda r: -r["score"])
    return rows


def ctx():
    sid = request.sid
    code = sid_room.get(sid)
    room = rooms.get(code) if code else None
    p = room["players"].get(sid) if room else None
    return sid, room, p


def dist(a, b):
    return math.hypot(a["x"] - b["x"], a["y"] - b["y"])


# -------------------------------------------------------------------- map --
MAPS = {   # kind -> (count, min radius, max radius)
    "meadow": {"bush": (26, 72, 96), "tree": (24, 18, 24), "rock": (14, 24, 34)},
    "forest": {"bush": (22, 72, 92), "tree": (72, 16, 22), "rock": (8, 24, 32)},
    "desert": {"bush": (20, 70, 88), "cactus": (34, 14, 18), "rock": (22, 24, 40)},
    "snow":   {"bush": (22, 72, 92), "tree": (38, 16, 22), "rock": (14, 24, 36)},
}
MAP_IDS = list(MAPS) + ["maze"]


def gen_maze(rng):
    """Hedge maze: recursive-backtracker corridors + extra openings, with an open plaza in the middle."""
    cell, cols, rows, oy = 200, 10, 6, 50
    cx, cy = WORLD_W / 2, WORLD_H / 2
    passages, seen, stack = set(), {(0, 0)}, [(0, 0)]
    while stack:
        c, r = stack[-1]
        nxt = [(c + dc, r + dr) for dc, dr in ((1, 0), (-1, 0), (0, 1), (0, -1))
               if 0 <= c + dc < cols and 0 <= r + dr < rows and (c + dc, r + dr) not in seen]
        if not nxt:
            stack.pop()
            continue
        n = rng.choice(nxt)
        passages.add(frozenset(((c, r), n)))
        seen.add(n)
        stack.append(n)
    objs = []

    def hedge_line(x1, y1, x2, y2):
        n = max(1, int(math.hypot(x2 - x1, y2 - y1) // 28))
        for i in range(n + 1):
            x, y = x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n
            if math.hypot(x - cx, y - cy) < 215:
                continue                      # keep the central plaza open
            objs.append({"k": "hedge", "x": round(x), "y": round(y), "r": 20, "v": rng.randint(0, 2)})

    for c in range(cols):
        for r in range(rows):
            if c + 1 < cols and frozenset(((c, r), (c + 1, r))) not in passages and rng.random() > 0.22:
                hedge_line((c + 1) * cell, oy + r * cell, (c + 1) * cell, oy + (r + 1) * cell)
            if r + 1 < rows and frozenset(((c, r), (c, r + 1))) not in passages and rng.random() > 0.22:
                hedge_line(c * cell, oy + (r + 1) * cell, (c + 1) * cell, oy + (r + 1) * cell)
    cells = [(c, r) for c in range(cols) for r in range(rows)]
    rng.shuffle(cells)
    n = 0
    for c, r in cells:
        x, y = c * cell + cell / 2, oy + r * cell + cell / 2
        if math.hypot(x - cx, y - cy) < 260 or n >= 22:
            continue
        objs.append({"k": "bush", "x": round(x), "y": round(y), "r": rng.randint(64, 72), "v": rng.randint(0, 2)})
        n += 1
    return objs


def gen_map(map_id="meadow"):
    rng = random.Random()
    if map_id == "maze":
        return gen_maze(rng)
    objs = []
    cx, cy = WORLD_W / 2, WORLD_H / 2

    def ok(x, y, r):
        if math.hypot(x - cx, y - cy) < 190 + r:
            return False
        return all(math.hypot(x - o["x"], y - o["y"]) >= r + o["r"] + 28 for o in objs)

    for kind, (count, rmin, rmax) in MAPS.get(map_id, MAPS["meadow"]).items():
        n = tries = 0
        while n < count and tries < 4000:
            tries += 1
            r = rng.uniform(rmin, rmax)
            x = rng.uniform(90 + r, WORLD_W - 90 - r)
            y = rng.uniform(90 + r, WORLD_H - 90 - r)
            if ok(x, y, r):
                objs.append({"k": kind, "x": round(x), "y": round(y), "r": round(r), "v": rng.randint(0, 2)})
                n += 1
    return objs


def bush_at(room, p):
    for o in room["objects"]:
        if o["k"] == "bush" and math.hypot(p["x"] - o["x"], p["y"] - o["y"]) < o["r"] * HIDE_FACTOR:
            return o
    return None


# ------------------------------------------------------------------ rounds --
def start_round(room):
    players = room["players"]
    sids = list(players.keys())
    if len(sids) < 2:
        return
    last = room.get("last_seeker")
    seeker = sids[(sids.index(last) + 1) % len(sids)] if last in sids else random.choice(sids)
    theme = random.choice(MAP_IDS) if room["map"] == "random" else room["map"]
    room.update(state="playing", phase="hide", round=room["round"] + 1,
                seeker_sid=seeker, last_seeker=seeker, objects=gen_map(theme), theme=theme)
    now = time.time()
    room["hide_end"] = now + HIDE_TIME
    room["end_time"] = room["hide_end"] + SEEK_TIME
    room["seeker_name"] = players[seeker]["name"]
    room["seeker_avatar"] = players[seeker]["avatar"]

    cx, cy = WORLD_W / 2, WORLD_H / 2
    hiders = [s for s in sids if s != seeker]
    for i, sid in enumerate(sids):
        p = players[sid]
        if sid == seeker:
            x, y = cx, cy
        else:
            ang = 2 * math.pi * hiders.index(sid) / len(hiders)
            x, y = cx + math.cos(ang) * 120, cy + math.sin(ang) * 120
        p.update(x=x, y=y, dir=1, role="seeker" if sid == seeker else "hider",
                 found=False, pending=None, press_t=-1e9, cooldown_until=0.0,
                 fight_until=0.0, stun_until=0.0, immune_until=0.0,
                 last_move=0.0, moving=False, hold=None)

    socketio.emit("round_start", {
        "world": {"w": WORLD_W, "h": WORLD_H}, "theme": theme,
        "objects": room["objects"], "seeker": seeker, "round": room["round"],
        "hide": HIDE_TIME, "seek": SEEK_TIME,
        "players": [{"id": s, "name": p["name"], "avatar": p["avatar"],
                     "x": p["x"], "y": p["y"], "role": p["role"]}
                    for s, p in players.items()],
    }, to=room["code"])
    broadcast_room(room)


def end_round(room, winner, abort=False, note=""):
    if room["state"] != "playing":
        return
    room["state"] = "ended"
    players = room["players"]
    seeker_sid = room["seeker_sid"]
    hiders = [(s, p) for s, p in players.items() if p["role"] == "hider"]
    found = [p["name"] for s, p in hiders if p["found"]]
    survivors = [(s, p) for s, p in hiders if not p["found"]]
    if not abort:
        if winner == "seeker" and seeker_sid in players:
            room["scores"][seeker_sid] = room["scores"].get(seeker_sid, 0) + 1
        if winner == "hiders":
            for s, _ in survivors:
                room["scores"][s] = room["scores"].get(s, 0) + 2
    sp = players.get(seeker_sid)
    socketio.emit("round_end", {
        "winner": winner, "abort": abort, "note": note,
        "seeker": {"id": seeker_sid,
                   "name": sp["name"] if sp else room["seeker_name"],
                   "avatar": sp["avatar"] if sp else room["seeker_avatar"]},
        "found": found, "survivors": [p["name"] for _, p in survivors],
        "scoreboard": scoreboard(room),
    }, to=room["code"])
    broadcast_room(room)


def resolve_attacks(room, now):
    players = room["players"]
    code = room["code"]
    for sid, a in list(players.items()):
        if a["pending"] is None or a["pending"] > now:
            continue
        a["pending"] = None
        if a["fight_until"] > now or a["found"]:
            continue
        best, bd = None, ATTACK_RANGE
        for tid, b in players.items():
            if tid == sid or b["found"] or b["fight_until"] > now or b["stun_until"] > now:
                continue
            d = dist(a, b)
            if d < bd:
                best, bd = (tid, b), d
        if not best:
            continue
        tid, b = best
        if abs(a["press_t"] - b["press_t"]) <= 0.3:
            # both pressed SPACE => they brawl, nobody gets pushed
            until = now + FIGHT_TIME
            for x in (a, b):
                x["fight_until"] = until
                x["pending"] = None
                x["immune_until"] = until + 1.0
            socketio.emit("fight", {"a": sid, "b": tid, "t": FIGHT_TIME,
                                    "x": (a["x"] + b["x"]) / 2,
                                    "y": (a["y"] + b["y"]) / 2}, to=code)
        else:
            dx, dy = b["x"] - a["x"], b["y"] - a["y"]
            d = math.hypot(dx, dy) or 1.0
            stun = SEEKER_STUN if b["role"] == "seeker" else STUN_TIME
            b["stun_until"] = now + stun
            socketio.emit("knockback", {"vx": dx / d * PUSH_FORCE,
                                        "vy": dy / d * PUSH_FORCE,
                                        "stun": stun}, to=tid)
            socketio.emit("pushed", {"target": tid, "by": sid,
                                     "x": b["x"], "y": b["y"]}, to=code)


def tick_room(room, now):
    players = room["players"]
    seeker = players.get(room["seeker_sid"])
    if room["phase"] == "hide" and now >= room["hide_end"]:
        room["phase"] = "seek"

    resolve_attacks(room, now)

    # seeker catches hiders by touching them
    if room["phase"] == "seek" and seeker and seeker["stun_until"] <= now \
            and seeker["fight_until"] <= now:
        for tid, h in players.items():
            if h is seeker or h["found"] or h["immune_until"] > now or h["fight_until"] > now:
                continue
            if dist(seeker, h) < TAG_RANGE:
                h["found"] = True
                room["scores"][room["seeker_sid"]] = room["scores"].get(room["seeker_sid"], 0) + 1
                left = sum(1 for p in players.values() if p["role"] == "hider" and not p["found"])
                socketio.emit("found", {"id": tid, "by": room["seeker_sid"],
                                        "x": h["x"], "y": h["y"], "left": left}, to=room["code"])

    if all(p["found"] for p in players.values() if p["role"] == "hider"):
        end_round(room, "seeker")
        return
    if room["phase"] == "seek" and now >= room["end_time"]:
        end_round(room, "hiders")
        return
    send_states(room, now)


def send_states(room, now):
    players = room["players"]
    phase = room["phase"]
    left = max(0.0, (room["hide_end"] if phase == "hide" else room["end_time"]) - now)
    total = sum(1 for p in players.values() if p["role"] == "hider")
    found = sum(1 for p in players.values() if p["role"] == "hider" and p["found"])

    bush_of = {}
    for sid, p in players.items():
        p["moving"] = now - p["last_move"] < 0.25
        bush_of[sid] = bush_at(room, p) if (p["role"] == "hider" and not p["found"]) else None

    for vsid, v in players.items():
        arr, rustles = [], []
        for sid, p in players.items():
            if v["role"] == "seeker" and sid != vsid:
                if phase == "hide":
                    continue                      # seeker has their eyes closed
                d = dist(v, p)
                b = bush_of[sid]
                if b is not None and d > SEEK_REVEAL:
                    if p["moving"] and d < 650:
                        rustles.append([b["x"], b["y"]])
                    continue                      # hidden: not sent at all
                if d > VISION_R:
                    continue                      # outside the seeker's circle of light
            # hiders and ghosts receive everyone (a hidden hider is drawn crouched in the
            # bush, but their name tag stays visible so friends can find and shove them)
            arr.append({"id": sid, "x": round(p["x"], 1), "y": round(p["y"], 1),
                        "d": p["dir"], "f": p["found"],
                        "h": bush_of[sid] is not None,
                        "s": p["stun_until"] > now, "g": p["fight_until"] > now,
                        "m": p["moving"]})
        socketio.emit("state", {"t": phase, "left": round(left, 2), "p": arr,
                                "rustles": rustles, "found": found, "total": total},
                      to=vsid)


def tick_lobby(room, now):
    players = room["players"]
    resolve_attacks(room, now)
    arr = []
    for sid, p in players.items():
        p["moving"] = now - p["last_move"] < 0.25
        arr.append({"id": sid, "x": round(p["x"], 1), "y": round(p["y"], 1), "d": p["dir"],
                    "m": p["moving"], "s": p["stun_until"] > now, "g": p["fight_until"] > now,
                    "h": p["hold"]})
    socketio.emit("lobby_state", {"p": arr}, to=room["code"])


def game_loop():
    while True:
        socketio.sleep(TICK)
        try:
            with lock:
                now = time.time()
                for room in list(rooms.values()):
                    if room["state"] == "playing":
                        tick_room(room, now)
                    elif room["state"] == "lobby":
                        tick_lobby(room, now)
        except Exception as exc:  # keep the loop alive no matter what
            print("tick error:", exc)


# ----------------------------------------------------------- room plumbing --
def add_to_room(room, sid):
    prof = profiles[sid]
    room["players"][sid] = new_player(unique_name(room, prof["name"]), prof["avatar"])
    room["scores"].setdefault(sid, 0)
    lobby_spawn(room["players"][sid])
    sid_room[sid] = room["code"]
    join_room(room["code"], sid=sid)


def remove_player(sid):
    code = sid_room.pop(sid, None)
    room = rooms.get(code) if code else None
    if not room:
        return
    try:
        leave_room(code, sid=sid)
    except Exception:
        pass
    p = room["players"].pop(sid, None)
    room["scores"].pop(sid, None)
    if not room["players"]:
        rooms.pop(code, None)
        return
    if room["host"] == sid:
        room["host"] = next(iter(room["players"]))
    socketio.emit("toast", {"msg": f"{p['name'] if p else 'Someone'} left the room"}, to=code)

    if room["state"] == "playing":
        if sid == room["seeker_sid"]:
            end_round(room, "hiders", abort=True, note="The seeker left, so this round is cancelled.")
        elif len(room["players"]) < 2:
            reset_lobby(room)
            socketio.emit("to_lobby", {}, to=code)
        else:
            hiders = [q for q in room["players"].values() if q["role"] == "hider"]
            if hiders and all(q["found"] for q in hiders):
                end_round(room, "seeker")
    elif room["state"] == "ended" and len(room["players"]) < 2:
        reset_lobby(room)
        socketio.emit("to_lobby", {}, to=code)
    broadcast_room(room)


# ------------------------------------------------------------ socket events --
@app.route("/")
def index():
    return render_template("index.html")


@socketio.on("disconnect")
def on_disconnect(*_args):
    with lock:
        remove_player(request.sid)
        profiles.pop(request.sid, None)


@socketio.on("login")
def on_login(data):
    data = data if isinstance(data, dict) else {}
    name, avatar = clean_name(data.get("name")), clean_avatar(data.get("avatar"))
    with lock:
        profiles[request.sid] = {"name": name, "avatar": avatar}
        # logging in again (e.g. changing look) leaves any room we were in
        remove_player(request.sid)
    emit("logged_in", {"id": request.sid, "name": name, "avatar": avatar})


@socketio.on("create_room")
def on_create_room():
    with lock:
        sid = request.sid
        if sid not in profiles:
            emit("error_msg", {"msg": "Please log in first."})
            return
        remove_player(sid)
        code = new_code()
        room = {"code": code, "host": sid, "players": {}, "scores": {},
                "state": "lobby", "round": 0, "phase": "hide", "objects": [], "map": "meadow", "theme": "meadow",
                "seeker_sid": None, "last_seeker": None, "hide_end": 0, "end_time": 0,
                "seeker_name": "", "seeker_avatar": None}
        rooms[code] = room
        add_to_room(room, sid)
        emit("joined_room", {"code": code})
        broadcast_room(room)


@socketio.on("join_room_code")
def on_join(data):
    code = str((data or {}).get("code", "")).strip().upper()
    with lock:
        sid = request.sid
        if sid not in profiles:
            emit("error_msg", {"msg": "Please log in first."})
            return
        room = rooms.get(code)
        if not room:
            emit("error_msg", {"msg": f"No room with code {code or '?'}. Check the code and try again."})
            return
        if sid in room["players"]:
            emit("joined_room", {"code": code})
            return
        if room["state"] != "lobby":
            emit("error_msg", {"msg": "That game is in progress. Try again when everyone is back in the lobby."})
            return
        if len(room["players"]) >= MAX_PLAYERS:
            emit("error_msg", {"msg": "That room is full (10 players)."})
            return
        remove_player(sid)
        add_to_room(room, sid)
        emit("joined_room", {"code": code})
        broadcast_room(room)


@socketio.on("leave_room")
def on_leave():
    with lock:
        remove_player(request.sid)


@socketio.on("start_game")
def on_start():
    with lock:
        sid, room, _ = ctx()
        if not room or room["host"] != sid or room["state"] != "lobby":
            return
        if len(room["players"]) < 2:
            emit("error_msg", {"msg": "You need at least 2 players to start."})
            return
        start_round(room)


@socketio.on("play_again")
def on_again():
    with lock:
        sid, room, _ = ctx()
        if not room or room["host"] != sid or room["state"] != "ended":
            return
        if len(room["players"]) < 2:
            emit("error_msg", {"msg": "You need at least 2 players to play."})
            return
        start_round(room)       # the seeker role moves to the next player


@socketio.on("back_to_lobby")
def on_back():
    with lock:
        sid, room, _ = ctx()
        if not room or room["host"] != sid or room["state"] != "ended":
            return
        reset_lobby(room)
        socketio.emit("to_lobby", {}, to=room["code"])
        broadcast_room(room)


@socketio.on("set_map")
def on_set_map(data):
    mid = str((data or {}).get("map", ""))
    with lock:
        sid, room, _ = ctx()
        if not room or room["host"] != sid or room["state"] == "playing":
            return
        if mid != "random" and mid not in MAP_IDS:
            return
        room["map"] = mid
        broadcast_room(room)


@socketio.on("move")
def on_move(data):
    with lock:
        sid, room, p = ctx()
        if not p or room["state"] not in ("playing", "lobby") or not isinstance(data, dict):
            return
        in_lobby = room["state"] == "lobby"
        if not in_lobby and p["role"] == "seeker" and room["phase"] == "hide":
            return
        try:
            if in_lobby:
                x = min(max(float(data.get("x")), 40), LOBBY_W - 40)
                y = min(max(float(data.get("y")), LOBBY_MIN_Y), LOBBY_H - 40)
            else:
                x = min(max(float(data.get("x")), 20), WORLD_W - 20)
                y = min(max(float(data.get("y")), 20), WORLD_H - 20)
        except (TypeError, ValueError):
            return
        moved = math.hypot(x - p["x"], y - p["y"])
        if moved > 700:           # ignore teleports
            return
        if moved > 0.5:
            p["last_move"] = time.time()
        p["x"], p["y"] = x, y
        p["dir"] = 1 if (data.get("d") or 1) >= 0 else -1


@socketio.on("attack")
def on_attack():
    with lock:
        sid, room, p = ctx()
        if not p or room["state"] not in ("playing", "lobby") or p["found"]:
            return
        now = time.time()
        if room["state"] == "playing" and p["role"] == "seeker" and room["phase"] == "hide":
            return
        if now < p["cooldown_until"] or now < p["stun_until"] or now < p["fight_until"]:
            return
        p["press_t"] = now
        p["pending"] = now + RESOLVE_DELAY
        p["cooldown_until"] = now + ATTACK_COOLDOWN
        socketio.emit("attack_anim", {"id": sid}, to=room["code"])


@socketio.on("lobby_grab")
def on_lobby_grab(data):
    kind = (data or {}).get("kind")
    with lock:
        sid, room, p = ctx()
        if not p or room["state"] != "lobby" or kind not in STATIONS or p["hold"]:
            return
        sx, sy = STATIONS[kind]
        if math.hypot(p["x"] - sx, p["y"] - sy) > GRAB_RANGE:
            emit("error_msg", {"msg": "Walk closer first."})
            return
        p["hold"] = kind
        socketio.emit("lobby_hold", {"id": sid, "kind": kind}, to=room["code"])


@socketio.on("lobby_throw")
def on_lobby_throw(data):
    data = data if isinstance(data, dict) else {}
    with lock:
        sid, room, p = ctx()
        now = time.time()
        if not p or room["state"] != "lobby" or not p["hold"] or now - p["throw_t"] < THROW_COOLDOWN:
            return
        try:
            tx = min(max(float(data.get("tx")), 0), LOBBY_W)
            ty = min(max(float(data.get("ty")), 0), LOBBY_H)
        except (TypeError, ValueError):
            return
        target = data.get("target")
        target = target if target in room["players"] and target != sid else None
        kind, p["hold"], p["throw_t"] = p["hold"], None, now
        socketio.emit("lobby_throw", {"by": sid, "kind": kind, "x": p["x"], "y": p["y"],
                                      "tx": tx, "ty": ty, "target": target}, to=room["code"])
        socketio.emit("lobby_hold", {"id": sid, "kind": None}, to=room["code"])


# --------------------------------------------------------------------- main --
socketio.start_background_task(game_loop)


def lan_ip():
    try:
        s = pysocket.socket(pysocket.AF_INET, pysocket.SOCK_DGRAM)
        s.connect(("10.255.255.255", 1))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


if __name__ == "__main__":
    print("\n  Hide & Seek Safari is running!")
    print("  This computer : http://localhost:5000")
    print(f"  Friends (same Wi-Fi) : http://{lan_ip()}:5000\n")
    socketio.run(app, host="0.0.0.0", port=int(os.environ.get("PORT", 5000)), allow_unsafe_werkzeug=True)
