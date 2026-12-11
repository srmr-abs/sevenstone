#!/usr/bin/env python3
"""Builds screens.html: all the Seven Stone screens, in a cartoon GAME style, drawn from the SVG assets.

Run from this folder:   python3 generate_screens.py .
Then open screens.html in a browser (arrow keys = next / previous, G = grid view).
The screens follow doc/Seven_Stone_Simple_Story.md.
"""
import math, os, random, sys, html

OUT = sys.argv[1] if len(sys.argv) > 1 else "."
W, H = 960, 540
esc = html.escape
rnd = random.Random(5)

STONE_COL = {1: "#FFD54F", 2: "#FFB74D", 3: "#81C784", 4: "#4DB6AC", 5: "#64B5F6", 6: "#9575CD", 7: "#F06292"}
TEAM = {"red": {"name": "RED", "col": "#E53935", "dark": "#8E1B1B", "icon": "ui/icon_team_red.svg"},
        "blue": {"name": "BLUE", "col": "#1E88E5", "dark": "#0D3B7A", "icon": "ui/icon_team_blue.svg"}}

AX0, AX1, AY0, AY1 = 34, 926, 66, 508        # arena inside the walls
TX, TY = 480, 305                             # tower centre
CIRCLE_RX, CIRCLE_RY = 150, 96


# ============================================================ small helpers
def img(src, x, y, w=None, h=None, z=0, cls="", style=""):
    s = f"left:{x:.0f}px;top:{y:.0f}px;z-index:{z:.0f};"
    if w: s += f"width:{w:.0f}px;"
    if h: s += f"height:{h:.0f}px;"
    return f'<img class="a {cls}" src="{src}" style="{s}{style}">'


def stone_geom(n):
    r = 10 + 2.6 * n
    ry = r * .62
    th = 6 + .9 * n
    return r, ry, th, 60 - ry


def stone_on_floor(n, x, y, lift=0, cls="", scale=1.0):
    _, ry, _, b = stone_geom(n)
    sh = f'<div class="shadow" style="left:{x-28*scale:.0f}px;top:{y-9*scale:.0f}px;width:{56*scale:.0f}px;height:{18*scale:.0f}px;z-index:{y-1:.0f}"></div>'
    return sh + img(f"stones/stone_{n}.svg", x - 32 * scale, y - b * scale - lift, 64 * scale, 64 * scale, z=y, cls="spr " + cls)


def tower(stones, wobble=False, border=False, warn=False, cx=TX, cy=TY, k=1.0, glow=False):
    inner = img("tower/tower_pad.svg", -56, -48, 112, 96)
    if border:
        inner = img("effects/tower_red_border.svg", -80, -64, 160, 120, cls="redb") + inner
    base = -2
    for n in stones:
        _, ry, th, b = stone_geom(n)
        inner += img(f"stones/stone_{n}.svg", -32, base - b, 64, 64)
        base -= th
    if warn:
        inner += img("effects/wobble_warning.svg", -24, base - 66, 48, 48, cls="bob")
    return (f'<div class="tower {"wobble" if wobble else ""}" style="left:{cx}px;top:{cy}px;z-index:{cy};transform:scale({k})">'
            f'{"<div class=towerglow></div>" if glow else ""}<div class="tin spr">{inner}</div></div>')


def player(team, x, y, name=None, you=False, carry=None, frozen=False, shield=False, k=1.0, bob=True):
    src = f"players/player_{team}{'_frozen' if frozen else ''}.svg"
    sz = 64 * k
    out = f'<div class="shadow" style="left:{x-22*k:.0f}px;top:{y-7*k:.0f}px;width:{44*k:.0f}px;height:{14*k:.0f}px;z-index:{y-1:.0f}"></div>'
    delay = (hash((x, y)) % 10) / 10
    out += img(src, x - sz / 2, y - 53 * k, sz, sz, z=y, cls="spr " + ("pb" if bob and not frozen else ""), style=f"animation-delay:-{delay}s")
    if shield:
        out += img("effects/shield_bubble.svg", x - 36 * k, y - 62 * k, 72 * k, 72 * k, z=y + 1)
    if carry:
        out += img(f"stones/stone_{carry}.svg", x - 18, y - 98 * k, 36, 36, z=y + 2, cls="spr")
    if name:
        cls = "tag you" if you else "tag"
        out += (f'<div class="{cls} gt" style="left:{x:.0f}px;top:{y-82*k - (28 if carry else 0):.0f}px;z-index:{y+3:.0f};'
                f'--tc:{TEAM[team]["col"]}">{esc(name)}</div>')
    return out


def frisbee(x, y, trail_angle=None, trail_len=0, z=None, spin=True):
    out = ""
    z = y if z is None else z
    if trail_angle is not None:
        out += (f'<div class="trail" style="left:{x:.0f}px;top:{y-6:.0f}px;width:{trail_len}px;'
                f'transform:rotate({trail_angle}deg);z-index:{z-1:.0f}"></div>')
    out += f'<div class="shadow" style="left:{x-20:.0f}px;top:{y-2:.0f}px;width:40px;height:11px;z-index:{z-1:.0f}"></div>'
    out += img("items/frisbee_ice.svg", x - 24, y - 30, 48, 48, z=z, cls="spr frz")
    return out


def ring(x, y, r, frac, col="#29B6F6", z=900, width=8):
    c = 2 * math.pi * r
    size = 2 * r + width * 2
    return (f'<svg class="a" style="left:{x-size/2:.0f}px;top:{y-size/2:.0f}px;z-index:{z}" width="{size}" height="{size}">'
            f'<circle cx="{size/2}" cy="{size/2}" r="{r}" fill="none" stroke="#14213d" stroke-opacity=".7" stroke-width="{width+4}"/>'
            f'<circle cx="{size/2}" cy="{size/2}" r="{r}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="{width}"/>'
            f'<circle cx="{size/2}" cy="{size/2}" r="{r}" fill="none" stroke="{col}" stroke-width="{width}" stroke-linecap="round" '
            f'stroke-dasharray="{c*frac:.1f} {c:.1f}" transform="rotate(-90 {size/2} {size/2})"/></svg>')


def aim_line(sx, sy, ang_deg):
    a = math.radians(ang_deg)
    dx, dy = math.cos(a), math.sin(a)
    ts = []
    if dx > 0: ts.append((AX1 - sx) / dx)
    if dx < 0: ts.append((AX0 - sx) / dx)
    if dy > 0: ts.append((AY1 - sy) / dy)
    if dy < 0: ts.append((AY0 - sy) / dy)
    t_end = min(ts)
    out, d = "", 34
    while d < t_end - 20:
        out += img("effects/aim_dot.svg", sx + dx * d - 8, sy + dy * d - 8, 16, 16, z=700, cls="aimdot", style=f"animation-delay:-{(d%130)/100:.2f}s")
        d += 26
    ex, ey = sx + dx * t_end, sy + dy * t_end
    out += img("effects/target_x.svg", ex - 16, ey - 16, 32, 32, z=700, cls="pulse2")
    return out


def sparkles(n, x0=0, x1=W, y0=0, y1=H, seed=1, col="#fff"):
    r = random.Random(seed)
    out = ""
    for _ in range(n):
        x, y = r.uniform(x0, x1), r.uniform(y0, y1)
        sz = r.choice([3, 4, 5, 6])
        out += (f'<i class="spark" style="left:{x:.0f}px;top:{y:.0f}px;width:{sz}px;height:{sz}px;background:{col};'
                f'animation-delay:-{r.uniform(0,3):.1f}s;animation-duration:{r.uniform(2,4):.1f}s"></i>')
    return out


def floor_scene(inner, dim=False, tint=None, over=""):
    circle = (f'<img class="a circle" src="tower/guard_circle.svg" '
              f'style="left:{TX-104}px;top:{TY-104}px;width:208px;height:208px;'
              f'transform:scale({CIRCLE_RX/100:.3f},{CIRCLE_RY/100:.3f});z-index:1">')
    marks = ('<svg class="a marks" width="960" height="540"><rect x="52" y="76" width="856" height="422" rx="30" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="5" stroke-dasharray="22 14"/>'
             '<ellipse cx="480" cy="305" rx="300" ry="185" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="4"/></svg>')
    t = f'<div class="tint" style="background:{tint}"></div>' if tint else ""
    return (f'<div class="floor"></div>{marks}<div class="wall wt"></div><div class="wall wb"></div>'
            f'<div class="wall wl"></div><div class="wall wr"></div>{circle}{inner}{t}{over}'
            '<div class="light"></div><div class="vig"></div>' + ('<div class="dim"></div>' if dim else ""))


# ============================================================ in-game HUD
def slot_row(slots):
    cells = ""
    for i, s in enumerate(slots):
        n = 7 - i
        if s is None:
            cells += f'<div class="st off"><img src="stones/stone_{n}.svg"></div>'
        elif isinstance(s, tuple):
            cells += f'<div class="st bad"><img src="stones/stone_{s[1]}.svg"></div>'
        else:
            cells += f'<div class="st on"><img src="stones/stone_{s}.svg"></div>'
    return f'<div class="slots">{cells}</div>'


def hud_top(team, role, clock, slots=None, rnd=1, frisbees=None, frac=.8, extra=""):
    t = TEAM[team]
    role_cls = "striker" if role == "STRIKER" else "defender"
    role_icon = "ui/icon_role_striker.svg" if role == "STRIKER" else "ui/icon_role_defender.svg"
    out = (f'<div class="hud teamb" style="--tc:{t["col"]};--td:{t["dark"]}"><img class="tb" src="{t["icon"]}">'
           f'<div class="tn"><b class="gt sm">{t["name"]}</b><span class="role {role_cls}"><img src="{role_icon}">{role}</span></div></div>')
    out += (f'<div class="hud timer"><img src="ui/icon_timer.svg"><b class="gt md">{clock}</b>'
            f'<i class="tbar"><u style="width:{frac*100:.0f}%"></u></i></div>')
    out += (f'<div class="hud rbox"><b class="gt xs">ROUND {rnd}/2</b>'
            f'<span><img src="ui/icon_lock.svg">Score hidden</span></div>')
    if slots is not None:
        out += slot_row(slots)
    if frisbees is not None:
        out += f'<div class="hud fcount"><img src="items/frisbee_ice.svg"><b class="gt sm">×{frisbees}</b></div>'
    return out + extra


def weather_badge(kind, secs, frac):
    name, icon, col = (("CROSS WIND", "ui/icon_hurdle_wind.svg", "#4FC3F7") if kind == "wind"
                       else ("STICKY RAIN", "ui/icon_hurdle_sticky.svg", "#9BE22B"))
    return (f'<div class="hud wbadge" style="--wc:{col}"><img src="{icon}"><div><b class="gt xs">{name}</b>'
            f'<i class="wbar"><u style="width:{frac*100:.0f}%"></u></i></div><span class="gt xs">0:{secs:02d}</span></div>')


def joystick(dx=14, dy=-10):
    return (img("ui/joystick_base.svg", 30, 350, 160, 160, z=950, style="opacity:.85")
            + img("ui/joystick_knob.svg", 30 + 44 + dx, 350 + 44 + dy, 72, 72, z=951))


def action_button(label, pulse=True, frac=None, kind="action"):
    src = "ui/btn_action.svg" if kind == "action" else "ui/btn_kick.svg"
    col = "#FFCA28" if kind == "action" else "#4FC3F7"
    out = ""
    if pulse:
        out += f'<div class="pulse" style="left:810px;top:390px;width:132px;height:132px;z-index:949;border-color:{col}"></div>'
    out += img(src, 820, 400, 112, 112, z=950, cls="btnimg")
    if frac is not None:
        out += ring(876, 456, 62, frac, col=col, z=952, width=9)
    out += f'<div class="ribbon btnlabel gt xs" style="left:876px;top:366px;z-index:953">{esc(label)}</div>'
    return out


def toast(text, icon=None, y=84, col="#fff"):
    ic = f'<img src="{icon}">' if icon else ""
    return f'<div class="toast gt xs" style="top:{y}px;--tc:{col}">{ic}{text}</div>'


def banner(big, small="", col="y", y=210):
    return (f'<div class="banner" style="top:{y}px"><b class="gt xl {col}">{big}</b>'
            + (f'<span class="gt xs">{small}</span>' if small else "") + "</div>")


# ============================================================ menu helpers
def menu_bg(inner, sparks=True):
    bd = ('<div class="bd"><div class="floor"></div><div class="wall wt"></div><div class="wall wb"></div>'
          '<div class="wall wl"></div><div class="wall wr"></div></div>')
    return (f'<div class="menu">{bd}<div class="menuglow"></div>{sparkles(34, seed=3) if sparks else ""}{inner}<div class="vig"></div></div>')


def title_logo(x=40, y=26):
    return (f'<div class="logo" style="left:{x}px;top:{y}px"><b class="gt huge y">SEVEN</b><b class="gt huge b">STONE</b>'
            '<span class="gt xs tag2">BUILD THE TOWER · FREEZE THE BUILDERS</span></div>')


def hero():
    out = '<div class="spot" style="left:60px;top:200px;width:420px;height:330px"></div>'
    out += tower([7, 6, 5, 4, 3, 2, 1], cx=250, cy=450, k=1.75, glow=True)
    out += player("red", 100, 495, "", k=1.9) + player("blue", 410, 505, "", k=1.9)
    out += stone_on_floor(5, 450, 395, scale=1.3) + stone_on_floor(3, 60, 410, scale=1.3)
    out += frisbee(330, 515, trail_angle=180, trail_len=100)
    return out


def gfield(label, value="", err=False, note=""):
    v = f'<span class="val">{esc(value)}</span>'
    return (f'<div class="gfield{" err" if err else ""}"><b class="gt xs">{label}</b><div class="ginp">{v}</div>{note}</div>')


def code_boxes(code, err=False):
    boxes = "".join(f'<i class="{"err" if err else ""}">{code[i] if i < len(code) else ""}</i>' for i in range(6))
    return f'<div class="gfield"><b class="gt xs">GAME CODE</b><div class="codeboxes">{boxes}</div></div>'


def gbtn(text, kind="go", w=None, small=False, extra=""):
    st = (f"width:{w}px;" if w else "") + extra
    return f'<div class="gbtn {kind}{" small" if small else ""}" style="{st}"><b class="gt {"sm" if small else "md"}">{text}</b></div>'


def gpanel(title, body, x=None, y=40, w=390):
    return (f'<div class="gpanel" style="right:44px;top:{y}px;width:{w}px"><div class="ribbonhead"><b class="gt md">{title}</b></div>{body}</div>')


# ============================================================ lobby (players stand on team pads)
def lobby(red, blue, me, host_name, switch=None, msg="", ok=False):
    def pad(team, names, x0):
        t = TEAM[team]
        other = "BLUE" if team == "red" else "RED"
        out = (f'<div class="pad" style="left:{x0}px;top:132px;--tc:{t["col"]};--td:{t["dark"]}"></div>'
               f'<div class="padhead" style="left:{x0+60}px;top:112px;--tc:{t["col"]};--td:{t["dark"]}"><img src="{t["icon"]}">'
               f'<b class="gt md">TEAM {t["name"]}</b><em class="gt xs">{len(names)}/6</em></div>')
        cols = [x0 + 72, x0 + 204, x0 + 336]
        rows = [276, 392]
        for i in range(6):
            x, y = cols[i % 3], rows[i // 3]
            if i < len(names):
                n = names[i]
                is_me = n == me[0]
                out += player(team, x, y, None, k=1.3)
                out += f'<div class="plate gt xs{" me" if is_me else ""}" style="left:{x}px;top:{y+8}px;--tc:{t["col"]}">{esc(n)}</div>'
                if n == host_name:
                    out += img("ui/icon_crown.svg", x + 18, y - 84, 32, 32, z=900, cls="bob spr")
                if is_me:
                    out += f'<div class="youarrow gt xs" style="left:{x}px;top:{y-94}px">▼ YOU</div>'
                    if switch is None:
                        out += f'<div class="lockbadge" style="left:{x+30}px;top:{y-56}px"><img src="ui/icon_lock.svg"></div>'
            else:
                out += f'<div class="slot2" style="left:{x}px;top:{y-20}px"><b class="gt md">+</b></div>'
        return out

    inner = pad("red", red, 44) + pad("blue", blue, 504)
    if switch is not None:
        other = "BLUE" if me[1] == "red" else "RED"
        c = 2 * math.pi * 34
        inner += (f'<div class="swapbtn"><svg width="86" height="86"><circle cx="43" cy="43" r="34" fill="none" stroke="#14213d" stroke-width="12"/>'
                  f'<circle cx="43" cy="43" r="34" fill="none" stroke="#FFCA28" stroke-width="8" stroke-linecap="round" '
                  f'stroke-dasharray="{c*switch/10:.1f} {c:.1f}" transform="rotate(-90 43 43)"/></svg>'
                  f'<img src="ui/icon_swap.svg"><b class="gt sm">{switch}</b></div>'
                  f'<div class="swaplabel gt xs">SWITCH TO {other}</div>')
    hostme = me[0] == host_name
    sign = (f'<div class="codesign"><span class="rope l"></span><span class="rope r"></span>'
            f'<small class="gt xs">GAME CODE</small><b class="gt lg y">K7X4Q2</b></div>')
    host = f'<div class="hostpill gt xs"><img src="ui/icon_crown.svg">HOST: {esc(host_name)}</div>'
    if hostme:
        btn = gbtn("START GAME", "go" if ok else "off", w=300)
    else:
        btn = '<div class="gbtn wait" style="width:340px"><span class="spin"></span><b class="gt sm">WAITING FOR THE HOST…</b></div>'
    m = f'<div class="msg gt xs {"okm" if ok else "badm"}">{msg}</div>' if msg else ""
    foot = ('<div class="rules gt xs">3–6 PLAYERS PER TEAM · BOTH TEAMS EQUAL TO START · TEAM LOCKS AFTER 10 SECONDS</div>'
            f'<div class="startbox">{m}{btn}</div>')
    return inner + sign + host + foot


# ============================================================ weather helpers
def rain(n=46, seed=2):
    r = random.Random(seed)
    out = ""
    for _ in range(n):
        x, d, dur = r.uniform(30, 930), r.uniform(0, 1.4), r.uniform(.7, 1.2)
        out += (f'<img class="a drop" src="hurdles/rain_drop.svg" style="left:{x:.0f}px;top:-40px;width:16px;height:24px;'
                f'animation-delay:-{d:.2f}s;animation-duration:{dur:.2f}s">')
    return out


def puddle(x, y, k=1.0, cls=""):
    w = 220 * k
    return img("hurdles/sticky_puddle.svg", x - w / 2, y - w * .28, w, w, z=3, cls="puddle " + cls)


def windstreaks(n=14, seed=4):
    r = random.Random(seed)
    out = ""
    for _ in range(n):
        y, w, d = r.uniform(80, 500), r.uniform(90, 260), r.uniform(0, 1.6)
        out += (f'<i class="streak" style="top:{y:.0f}px;width:{w:.0f}px;animation-delay:-{d:.2f}s;animation-duration:{r.uniform(.9,1.6):.2f}s"></i>')
    return out


# ============================================================ the screens
screens = []


def add(title, note, body, cls=""):
    screens.append({"title": title, "note": note, "body": body, "cls": cls})


# ---- 1. create game
add("Create Game (Admin)",
    "The Admin types a name and presses <b>Create Game</b>. The game gives <b>one code</b> for the whole game. The Admin plays too.",
    menu_bg(title_logo() + hero() + gpanel("CREATE GAME",
            gfield("YOUR NAME", "Arun") + gbtn("CREATE GAME", "go")
            + '<div class="hint gt xs">YOU GET ONE CODE · SHARE IT WITH EVERYBODY · YOU PLAY TOO</div>'
            + '<div class="or gt xs"><span>OR</span></div>' + gbtn("I HAVE A CODE", "blue", small=True))))

# ---- 2. join game
add("Join Game (player)",
    "A player types the <b>code</b> from the Admin and a <b>username</b>, then presses Join. The game puts them in the team that has fewer players.",
    menu_bg(title_logo() + hero() + gpanel("JOIN GAME", code_boxes("K7X4Q2") + gfield("YOUR NAME", "Meena")
            + gbtn("JOIN", "go") + '<div class="hint gt xs">SAME CODE FOR EVERYBODY · NO TEAM CODE</div>')))

# ---- 3. join error
add("Join error: username taken",
    "The <b>first</b> player to use a username keeps it. The second one sees <b>“User already exists”</b> and must pick another name. "
    "(A wrong code shows “Wrong code” in the same place.)",
    menu_bg(title_logo() + hero() + gpanel("JOIN GAME", code_boxes("K7X4Q2")
            + gfield("YOUR NAME", "Meena", err=True, note='<div class="errmsg gt xs"><b>!</b> USER ALREADY EXISTS · PICK ANOTHER NAME</div>')
            + gbtn("JOIN", "go"))))

# ---- 4-6. lobbies
add("Lobby: host, teams not equal",
    "Everybody waits here, standing on their team pad. The host sees the code. Start stays <b>off</b> until both teams are <b>equal</b> and have 3+ players. "
    "The round button on top of the pads is your <b>10 second switch</b>.",
    menu_bg(lobby(["Arun", "Ravi", "Kavi", "Dev"], ["Meena", "Sara", "Joe"], ("Arun", "red"), "Arun", switch=6,
                  msg="TEAMS MUST BE EQUAL (RED 4 · BLUE 3)"), sparks=False))
add("Lobby: host, ready to start",
    "Both teams have 4 players. The 10 seconds are over, so the host's team is <b>locked</b> (padlock). <b>Start Game</b> lights up.",
    menu_bg(lobby(["Arun", "Ravi", "Kavi", "Dev"], ["Meena", "Sara", "Joe", "Nila"], ("Arun", "red"), "Arun", switch=None,
                  msg="BOTH TEAMS HAVE 4 PLAYERS · READY!", ok=True), sparks=False))
add("Lobby: player waiting",
    "A player who just joined. The <b>10 second switch</b> is counting down. After that, locked. The host starts the game.",
    menu_bg(lobby(["Arun", "Ravi", "Kavi", "Dev"], ["Sara", "Joe", "Nila", "Meena"], ("Meena", "blue"), "Arun", switch=7), sparks=False))

# ---- 7. roles
add("Round start: who is Striker",
    "Before round 1 the game picks <b>one team at random</b> to be Strikers (no coin toss). In round 2 the teams swap.",
    '<div class="roles"><div class="half r"></div><div class="half b"></div>'
    + sparkles(24, seed=9)
    + '<div class="rtop"><b class="gt lg">ROUND 1</b><span class="gt xs">PICKED AT RANDOM · NEXT ROUND YOU SWAP</span></div>'
    + player("red", 230, 400, None, k=3.2) + player("blue", 730, 400, None, k=3.2)
    + '<div class="rname l"><b class="gt xl y">STRIKERS</b><span class="gt xs">BUILD THE TOWER · 7 AT THE BOTTOM · 1 ON TOP</span></div>'
    + '<div class="rname r"><b class="gt xl b">DEFENDERS</b><span class="gt xs">KICK FRISBEES · FREEZE THEM · KNOCK IT DOWN</span></div>'
    + '<div class="vsburst"><b class="gt lg">VS</b></div>'
    + '<div class="youbar gt sm">YOU ARE ON <u style="color:#FF8A80">RED</u> · YOU ARE A <u style="color:#FFCA28">STRIKER</u></div></div>')

# ---- 8. scatter
stone_pos = {7: (230, 440), 6: (700, 250), 5: (770, 440), 4: (150, 230), 3: (360, 480), 2: (610, 470), 1: (560, 150)}
sc = ""
for n, (x, y) in stone_pos.items():
    sc += stone_on_floor(n, x, y, lift=(int(46 + 8 * n) if n in (7, 5, 2) else 0), cls="fly" if n in (7, 5, 2) else "")
sc += img("effects/hit_burst.svg", TX - 80, TY - 110, 160, 160, z=800, cls="boom")
sc += img("effects/stone_drop_dust.svg", TX - 70, TY - 20, 140, 105, z=TY + 5, cls="dust")
sc += img("tower/tower_pad.svg", TX - 56, TY - 48, 112, 96, z=TY - 1)
for (tx, ty, tm) in [(110, 330, "red"), (110, 430, "red"), (850, 330, "blue"), (850, 240, "blue")]:
    sc += player(tm, tx, ty)
sc += frisbee(880, 470) + frisbee(95, 150)
add("The tower breaks and the stones scatter",
    "At the start of every round nobody breaks the tower. The <b>game does it by itself</b> and throws the 7 stones to <b>random places outside the tower circle</b>.",
    floor_scene(sc) + hud_top("red", "STRIKER", "2:00", frac=1) + banner("THE TOWER BREAKS!", "STONES ARE FLYING · GET READY", y=98), cls="game")

# ---- 9. countdown
sc = ""
for n, (x, y) in stone_pos.items():
    sc += stone_on_floor(n, x, y)
sc += img("tower/tower_pad.svg", TX - 56, TY - 48, 112, 96, z=TY - 1)
for (tx, ty, tm) in [(110, 330, "red"), (110, 430, "red"), (850, 330, "blue"), (850, 240, "blue")]:
    sc += player(tm, tx, ty)
sc += frisbee(880, 470) + frisbee(95, 150)
add("Countdown 3 · 2 · 1",
    "A short countdown before <b>every</b> round. The clock and the frisbees start only when it reaches zero.",
    floor_scene(sc, dim=True) + hud_top("red", "STRIKER", "2:00", frac=1)
    + '<div class="count"><div class="burst"></div><b class="gt giant y">3</b><span class="gt sm">GET READY!</span></div>', cls="game")

# ---- 10. striker picks up stones
sc = tower([7, 6])
spos = {5: (250, 190), 3: (640, 460), 2: (790, 190), 1: (470, 480)}
for n, (x, y) in spos.items():
    sc += stone_on_floor(n, x, y)
sc += '<div class="pickring" style="left:250px;top:200px"></div>'
sc += player("red", 285, 255, "YOU", you=True)
sc += player("red", 600, 330, "Ravi", carry=4)
sc += player("red", 410, 410, "Kavi")
sc += player("blue", 770, 400, "Meena") + player("blue", 330, 490, "Sara")
sc += frisbee(700, 300, trail_angle=200, trail_len=120) + frisbee(120, 330)
add("Striker: picking up stones",
    "Walk next to a stone and press <b>Action</b>. You carry one stone at a time (a little slower). "
    "A fast frisbee is sliding across the smooth floor (speed lines). The tower so far: 7 and 6.",
    floor_scene(sc) + hud_top("red", "STRIKER", "1:42", slots=[7, 6, None, None, None, None, None], frac=.85)
    + toast("JOE LEFT THE GAME · HE CAN COME BACK", "ui/icon_wifi_off.svg", y=132)
    + joystick() + action_button("PICK UP"), cls="game")

# ---- 11. place a stone
sc = tower([7, 6])
sc += player("red", TX - 70, TY + 38, "YOU", you=True, carry=5)
sc += player("red", TX + 80, TY + 42, "Ravi", carry=4)
sc += ring(TX - 70, TY - 62, 30, .6, col="#FFCA28", z=900, width=6)
sc += player("blue", 780, 380, "Meena") + player("blue", 160, 470, "Sara")
sc += stone_on_floor(3, 790, 190) + stone_on_floor(2, 190, 190) + stone_on_floor(1, 520, 480)
sc += frisbee(200, 330)
add("Striker: placing a stone",
    "Inside the tower circle, <b>hold Action for 1 second</b> to place the stone. If two friends place together, the <b>higher number goes first</b>. "
    "You carry 5 and Ravi carries 4, so 5 goes first and 4 goes right after it.",
    floor_scene(sc) + hud_top("red", "STRIKER", "1:21", slots=[7, 6, None, None, None, None, None], frac=.65)
    + joystick(8, -4) + action_button("PLACE · HOLD 1s", frac=.6), cls="game")

# ---- 12. wrong stone
sc = tower([7, 6, 3], wobble=True, border=True, warn=True)
sc += player("red", TX - 60, TY + 40, "YOU", you=True)
sc += player("red", 250, 430, "Ravi", carry=4)
sc += player("red", 740, 300, "Kavi")
sc += player("blue", 690, 470, "Meena") + player("blue", 150, 230, "Sara")
sc += stone_on_floor(5, 700, 190) + stone_on_floor(2, 200, 330) + stone_on_floor(1, 520, 485)
sc += frisbee(840, 330)
add("Striker: wrong stone, red border, take off",
    "A wrong stone (3 on top of 6) makes the tower <b>wobble at once</b>. <b>20 seconds</b> later a <b>red border</b> shows. "
    "With empty hands in the circle, <b>hold Action 1 second</b> to take off the top stone. A strong wind or any hit knocks a wobbly tower down.",
    floor_scene(sc) + hud_top("red", "STRIKER", "1:05", slots=[7, 6, ("bad", 3), None, None, None, None], frac=.54)
    + toast("RED BORDER · THE TOWER HAS A WRONG STONE", None, y=132, col="#FF5252")
    + joystick(-6, 6) + action_button("TAKE OFF · HOLD 1s", frac=.35), cls="game")

# ---- 13. thaw
sc = tower([7, 6, 5])
sc += player("red", 330, 270, "Ravi", frozen=True)
sc += stone_on_floor(4, 372, 292)
sc += ring(330, 232, 42, .62, col="#29B6F6", z=900, width=7)
sc += player("red", 285, 335, "YOU", you=True)
sc += player("red", 690, 380, "Kavi")
sc += player("blue", 160, 190, "Sara") + player("blue", 560, 470, "Joe")
sc += frisbee(250, 200) + frisbee(760, 200)
sc += stone_on_floor(3, 800, 280) + stone_on_floor(2, 150, 440) + stone_on_floor(1, 470, 500)
add("Striker: thaw a frozen friend",
    "A fast frisbee froze Ravi for 5 seconds. His stone dropped. Stand next to him and <b>hold Action 1.5 seconds</b>. "
    "After the thaw he is <b>safe for 2 seconds</b>. A slow or stopped frisbee is harmless.",
    floor_scene(sc, over=sparkles(14, 250, 420, 150, 300, seed=12, col="#B3E5FC")) + hud_top("red", "STRIKER", "0:58", slots=[7, 6, 5, None, None, None, None], frac=.48)
    + joystick(-10, 4) + action_button("THAW · HOLD 1.5s", frac=.62)
    + toast("RAVI IS FROZEN · 5s", "ui/icon_frozen.svg", y=132, col="#4FC3F7"), cls="game")

# ---- 14. defender kicks
sc = tower([7, 6, 5])
sc += (f'<div class="noentry" style="left:{TX-CIRCLE_RX}px;top:{TY-CIRCLE_RY}px;width:{CIRCLE_RX*2}px;height:{CIRCLE_RY*2}px"></div>'
       f'<div class="ribbon noentrylabel gt xs" style="left:{TX}px;top:{TY+CIRCLE_RY-8}px;z-index:700">NO ENTRY · DEFENDERS STAY OUT</div>')
px, py = 230, 440
sc += aim_line(px + 30, py - 30, -70)
sc += frisbee(px + 40, py - 10)
sc += player("blue", px, py, "YOU", you=True)
sc += player("blue", 720, 460, "Sara")
sc += player("red", 500, 225, "Ravi", carry=3) + player("red", 760, 250, "Kavi") + player("red", 400, 380, "Arun")
sc += frisbee(850, 430) + stone_on_floor(2, 150, 200) + stone_on_floor(1, 640, 125) + stone_on_floor(4, 860, 330)
sc += f'<div class="charge" style="left:{px-40}px;top:{py+16}px"><i style="width:70%"></i></div>'
add("Defender: kick with aim line",
    "Frisbees lie on the smooth floor. <b>Hold Kick</b> to charge (stronger kick) and aim. The <b>aim line</b> shows the way up to the <b>first wall bounce</b>. "
    "Let go and it slides. Defenders <b>cannot enter</b> the tower circle. There are 2 frisbees because 4 or 5 Strikers means 2.",
    floor_scene(sc) + hud_top("blue", "DEFENDER", "0:44", frisbees=2, frac=.37)
    + joystick(-4, 2) + action_button("KICK · HOLD", frac=.7, kind="kick"), cls="game")

# ---- 15. tower hit
sc = img("tower/tower_pad.svg", TX - 56, TY - 48, 112, 96, z=TY - 1)
sc += img("effects/hit_burst.svg", TX - 70, TY - 110, 140, 140, z=800, cls="boom")
sc += img("effects/stone_drop_dust.svg", TX - 80, TY - 30, 160, 120, z=TY + 6, cls="dust")
fall = {7: (TX + 70, TY + 30), 6: (TX - 100, TY + 50), 5: (TX + 20, TY + 78), 4: (TX - 60, TY - 25), 3: (TX + 105, TY - 10), 2: (TX - 30, TY + 20), 1: (TX + 60, TY + 62)}
for n, (x, y) in fall.items():
    sc += stone_on_floor(n, x, y)
sc += frisbee(TX - 10, TY + 118)
sc += player("blue", 480, 490, "YOU", you=True) + player("blue", 800, 420, "Sara")
sc += player("red", 250, 330, "Ravi") + player("red", 820, 300, "Kavi") + player("red", 140, 420, "Arun")
add("A fast frisbee hits the tower",
    "A fast frisbee knocks the <b>whole tower</b> down, even a perfect 7-6-5-4-3-2-1. All stones fall <b>close to the tower</b>. "
    "Strikers must build again. (A hit during the final 3 seconds also drops it.)",
    floor_scene(sc) + hud_top("blue", "DEFENDER", "0:31", frisbees=2, frac=.26)
    + banner("TOWER DOWN!", "ALL STONES FELL · THE STRIKERS START AGAIN", col="r", y=130)
    + joystick(0, -8) + action_button("KICK", pulse=False, kind="kick"), cls="game")

# ---- 16. weather warning
sc = tower([7, 6, 5])
sc += player("red", 300, 340, "YOU", you=True) + player("red", 640, 400, "Ravi", carry=4) + player("blue", 760, 270, "Meena") + player("blue", 200, 200, "Sara")
sc += stone_on_floor(3, 790, 450) + stone_on_floor(2, 150, 450) + stone_on_floor(1, 470, 490) + stone_on_floor(4, 560, 150)
sc += frisbee(850, 380) + frisbee(120, 330)
add("Weather warning: 5 seconds before",
    "Before the weather starts, a <b>5 second warning</b> shows which one is coming: <b>Cross Wind</b> or <b>Sticky Rain</b>. Everybody gets time to react.",
    floor_scene(sc, tint="#12204455")
    + hud_top("red", "STRIKER", "1:30", slots=[7, 6, 5, None, None, None, None], frac=.75)
    + '<div class="warnstripe t"></div><div class="warnstripe b"></div>'
    + '<div class="banner" style="top:170px;z-index:9300"><img class="warnicon" src="ui/icon_hurdle_wind.svg"><b class="gt xl b">CROSS WIND</b>'
      '<span class="gt xs">STARTS IN <u>5</u> · LASTS 30 SECONDS</span></div>'
    + joystick() + action_button("PICK UP", pulse=False), cls="game")

# ---- 17. cross wind
sc = tower([7, 6, 5])
sc += player("blue", 230, 440, "YOU", you=True) + player("red", 750, 345, "Ravi", carry=4) + player("blue", 850, 250, "Sara") + player("red", 330, 300, "Kavi")
sc += stone_on_floor(3, 790, 460) + stone_on_floor(2, 150, 200) + stone_on_floor(1, 470, 490) + stone_on_floor(4, 560, 150)
sc += frisbee(120, 330)
curve = ('<svg class="a" width="960" height="540" style="z-index:690"><path d="M 232 432 Q 460 470 760 330" fill="none" stroke="#fff" stroke-width="5" stroke-dasharray="3 12" stroke-linecap="round"/>'
         '<path d="M 232 432 L 760 330" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="3" stroke-dasharray="10 10"/></svg>')
sc += curve + frisbee(470, 448, trail_angle=170, trail_len=150, z=900)
sc += img("effects/target_x.svg", 744, 316, 32, 32, z=690)
add("Cross Wind: the wind bends the frisbee",
    "<b>Cross Wind</b> blows for <b>30 seconds</b>, then it disappears. The arrow shows the direction. A fast frisbee <b>curves sideways</b>, so Defenders must aim a little against the wind. "
    "A <b>wobbly tower falls</b> in the wind. A good tower is safe.",
    floor_scene(sc, tint="#4FC3F714", over=windstreaks()
                + img("hurdles/wind_arrow.svg", 250, 110, 200, 94, z=8000, cls="windarrow") + img("hurdles/wind_arrow.svg", 620, 440, 200, 94, z=8000, cls="windarrow"))
    + hud_top("blue", "DEFENDER", "1:12", frisbees=2, frac=.6) + weather_badge("wind", 24, .8)
    + joystick(6, -6) + action_button("KICK", pulse=False, kind="kick"), cls="game")

# ---- 18. sticky rain
sc = tower([7, 6, 5])
sc += puddle(250, 440, 1.0) + puddle(640, 215, .85) + puddle(760, 450, .7)
sc += player("red", 270, 420, "YOU", you=True) + '<div class="slowtag gt xs" style="left:270px;top:436px"><img src="ui/icon_hurdle_sticky.svg">SLOW</div>'
sc += player("red", 650, 330, "Ravi", carry=4) + player("blue", 760, 440, "Meena") + '<div class="slowtag gt xs" style="left:760px;top:456px"><img src="ui/icon_hurdle_sticky.svg">SLOW</div>'
sc += player("blue", 110, 270, "Sara")
sc += stone_on_floor(3, 560, 480) + stone_on_floor(2, 150, 330) + stone_on_floor(1, 470, 500) + stone_on_floor(4, 860, 330)
sc += frisbee(840, 230) + frisbee(120, 450)
clouds = (img("hurdles/rain_cloud.svg", 80, 38, 260, 143, z=8800, cls="cloud") + img("hurdles/rain_cloud.svg", 420, 20, 300, 165, z=8800, cls="cloud c2")
          + img("hurdles/rain_cloud.svg", 700, 44, 240, 132, z=8800, cls="cloud"))
add("Sticky Rain: sticky puddles slow everyone",
    "<b>Sticky Rain</b> replaces Mud. Sticky drops fall for <b>30 seconds</b> and leave <b>sticky puddles</b> on the floor. Anyone standing in a puddle (Strikers and Defenders) moves at <b>half speed</b>. "
    "After 30 seconds the rain stops and the puddles disappear.",
    floor_scene(sc, tint="#3b1d6a33", over=rain(48) + clouds)
    + hud_top("red", "STRIKER", "1:12", slots=[7, 6, 5, None, None, None, None], frac=.6) + weather_badge("rain", 24, .8)
    + joystick(-8, 8) + action_button("PICK UP", pulse=False), cls="game")

# ---- 19. weather gone
sc = tower([7, 6, 5])
sc += puddle(250, 440, 1.0, cls="fadeout") + puddle(640, 215, .85, cls="fadeout") + puddle(760, 450, .7, cls="fadeout")
sc += player("red", 330, 400, "YOU", you=True, carry=3) + player("red", 650, 330, "Ravi") + player("blue", 760, 440, "Meena") + player("blue", 180, 200, "Sara")
sc += stone_on_floor(2, 150, 330) + stone_on_floor(1, 470, 500) + stone_on_floor(4, 860, 330)
sc += frisbee(840, 230) + frisbee(120, 450)
sc += img("hurdles/rain_cloud.svg", 700, 40, 240, 132, z=8800, cls="cloud leave")
add("The weather disappears after 30 seconds",
    "When the 30 seconds are over, the <b>weather disappears</b>: the rain stops, the clouds go and the puddles dry up. Everybody moves at normal speed again.",
    floor_scene(sc, over=sparkles(30, 40, 920, 90, 500, seed=21, col="#fff"))
    + hud_top("red", "STRIKER", "0:42", slots=[7, 6, 5, None, None, None, None], frac=.35)
    + toast("THE SKY IS CLEAR · BACK TO NORMAL SPEED", "ui/icon_hurdle_sticky.svg", y=132, col="#9BE22B")
    + joystick() + action_button("PLACE · HOLD 1s", pulse=True), cls="game")

# ---- 20. round end
sc = tower([7, 6, 5, 4, 3])
sc += player("red", 330, 400) + player("red", 620, 400) + player("blue", 480, 470) + player("blue", 800, 300)
add("Round 1 finished: swap sides",
    "No score is shown (so nobody plays “just enough”). The teams <b>swap</b>: Red becomes Defenders, Blue becomes Strikers. "
    "A countdown starts round 2.",
    floor_scene(sc, dim=True)
    + '<div class="endpanel"><div class="ribbonhead big"><b class="gt lg">ROUND 1 FINISHED</b></div>'
      '<div class="bigstat"><b class="gt giant y">5</b><span class="gt sm">STONES STANDING</span></div>'
      '<div class="lockline gt xs"><img src="ui/icon_lock.svg">SCORE IS HIDDEN UNTIL THE END OF THE MATCH</div>'
      '<div class="swaprow"><div class="swp r"><img src="ui/icon_team_red.svg"><b class="gt sm">RED</b><em class="gt xs">STRIKERS → DEFENDERS</em></div>'
      '<img class="sw" src="ui/icon_swap.svg">'
      '<div class="swp b"><img src="ui/icon_team_blue.svg"><b class="gt sm">BLUE</b><em class="gt xs">DEFENDERS → STRIKERS</em></div></div>'
      '<div class="next gt sm">ROUND 2 STARTS IN <u>5</u></div></div>', cls="game")

# ---- 21. match result
confetti = ""
cr = random.Random(8)
for _ in range(46):
    confetti += (f'<i class="conf" style="left:{cr.uniform(10,940):.0f}px;background:{cr.choice(["#FFCA28","#4FC3F7","#FF5252","#9BE22B","#fff","#E040FB"])};'
                 f'animation-delay:-{cr.uniform(0,3):.1f}s;animation-duration:{cr.uniform(2.2,4):.1f}s"></i>')
pod = ''
pod += '<div class="rays"></div>'
pod += '<div class="podium p2"><b class="gt lg">90</b><span class="gt xs">RED</span></div><div class="podium p1"><b class="gt lg y">100</b><span class="gt xs">BLUE</span></div>'
pod += player("red", 130, 372, None, k=1.4) + player("red", 205, 380, None, k=1.4) + player("red", 280, 372, None, k=1.4)
pod += player("blue", 365, 322, None, k=1.4) + player("blue", 440, 332, None, k=1.4) + player("blue", 515, 322, None, k=1.4)
pod += img("ui/icon_trophy.svg", 395, 100, 96, 96, z=500, cls="bob spr trophyglow")
pod += '<div class="winner"><span class="gt xs">WINNER</span><b class="gt xl b">TEAM BLUE</b></div>'
tick = ('<div class="ticket"><div class="ribbonhead"><b class="gt md">POINTS</b></div>'
        '<table><tr><td>R1 · RED STRIKERS<br><small>4 stones × 10</small></td><td class="rr">40</td><td class="bb">–</td></tr>'
        '<tr><td>R1 · BLUE DEFENDERS<br><small>6 freezes × 5 + 2 tower hits × 10</small></td><td class="rr">–</td><td class="bb">50</td></tr>'
        '<tr><td>R2 · BLUE STRIKERS<br><small>5 stones × 10</small></td><td class="rr">–</td><td class="bb">50</td></tr>'
        '<tr><td>R2 · RED DEFENDERS<br><small>4 freezes × 5 + 3 tower hits × 10</small></td><td class="rr">50</td><td class="bb">–</td></tr>'
        '<tr class="tot"><td>TOTAL</td><td class="rr">90</td><td class="bb">100</td></tr></table></div>')
add("Match result",
    "After both rounds the points are added. Each team gets points as <b>Strikers</b> and as <b>Defenders</b>. The team with more points wins. (Example numbers.)",
    menu_bg(pod + tick + confetti + gbtn("BACK TO LOBBY", "go", w=260, small=True, extra="position:absolute;left:350px;top:462px;z-index:50;")))


# ============================================================ page
CSS = r"""
*{box-sizing:border-box;margin:0;padding:0}
:root{--ink:#14213d}
body{background:#080d18;color:#eaf2fb;font-family:"Lato","Segoe UI",system-ui,sans-serif;--s:1}
.bar{position:sticky;top:0;z-index:99999;background:#0f1a2d;border-bottom:1px solid #243650;padding:8px 12px;display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.bar button{background:#18273f;color:#cfe3f7;border:1px solid #2a4163;border-radius:6px;padding:5px 9px;font:inherit;font-size:12px;cursor:pointer}
.bar button.on{background:#FFB300;color:#222;border-color:#FFB300;font-weight:bold}
.bar .sp{flex:1}
.stage{padding:14px;display:flex;flex-direction:column;align-items:center;gap:6px}
.item{display:none;flex-direction:column;align-items:center}
body.single .item.cur{display:flex}
body.grid .item{display:flex}
body.grid .stage{flex-direction:row;flex-wrap:wrap;justify-content:center;gap:20px}
.frame{width:calc(960px*var(--s));height:calc(540px*var(--s));border-radius:calc(16px*var(--s));overflow:hidden;box-shadow:0 8px 30px #000a;border:2px solid #2c4263;position:relative}
.screen{width:960px;height:540px;position:absolute;left:0;top:0;transform:scale(var(--s));transform-origin:0 0;overflow:hidden;background:#0b1220}
.cap{width:calc(960px*var(--s));margin-top:10px}
.cap h3{font-size:18px;color:#FFCA28}
.cap p{font-size:14px;line-height:1.45;color:#c5d6e8;margin-top:4px}
body.grid .cap h3{font-size:15px} body.grid .cap p{font-size:12px}
.a{position:absolute;display:block;pointer-events:none}
/* ---------- game text */
.gt{font-family:"Lato","Arial Black",Impact,sans-serif;font-weight:900;font-style:italic;color:#fff;letter-spacing:.5px;text-transform:uppercase;
 -webkit-text-stroke:var(--sw,5px) var(--ink);paint-order:stroke fill;text-shadow:0 var(--sh,3px) 0 var(--ink)}
.gt.xs{font-size:13px;--sw:4px;--sh:2px}.gt.sm{font-size:19px;--sw:5px}.gt.md{font-size:25px;--sw:6px;--sh:3px}.gt.lg{font-size:40px;--sw:8px;--sh:4px}
.gt.xl{font-size:62px;--sw:10px;--sh:6px}.gt.huge{font-size:82px;--sw:12px;--sh:7px;line-height:.9}.gt.giant{font-size:150px;--sw:14px;--sh:8px;line-height:1}
.gt.y{color:#FFD83B}.gt.b{color:#5CC8FF}.gt.r{color:#FF6B5E}
/* ---------- arena */
.floor{position:absolute;inset:0;background:url(arena/ground_tile.svg) 0 0/128px 128px;filter:brightness(.78) saturate(1.5) contrast(1.05)}
.floor:after{content:"";position:absolute;inset:0;background:radial-gradient(ellipse at 50% 52%,#fffa 0,#fff0 55%),linear-gradient(#0000 55%,#0a2a5a33)}
.marks{inset:0;z-index:0}
.wall{position:absolute;background:url(arena/wall_tile.svg) 0 0/64px 64px;z-index:5}
.wt{left:0;right:0;top:0;height:58px;box-shadow:0 10px 0 #14213d,0 18px 24px #0007}.wb{left:0;right:0;bottom:0;height:28px;box-shadow:0 -6px 0 #14213d}
.wl{left:0;top:0;bottom:0;width:28px;box-shadow:6px 0 0 #14213d}.wr{right:0;top:0;bottom:0;width:28px;box-shadow:-6px 0 0 #14213d}
.vig{position:absolute;inset:0;z-index:8000;pointer-events:none;background:radial-gradient(ellipse at 50% 50%,#0000 55%,#050a1acc 100%)}
.light{position:absolute;inset:0;z-index:7999;pointer-events:none;background:radial-gradient(circle at 20% 15%,#fff3b055,#0000 40%),radial-gradient(circle at 85% 85%,#9fd8ff44,#0000 45%);mix-blend-mode:screen}
.dim{position:absolute;inset:0;background:#06101fc4;z-index:8500}
.tint{position:absolute;inset:0;z-index:7990;pointer-events:none}
.shadow{position:absolute;border-radius:50%;background:radial-gradient(#0009,#0000 70%)}
.spr{filter:drop-shadow(2px 0 0 #14213d) drop-shadow(-2px 0 0 #14213d) drop-shadow(0 2px 0 #14213d) drop-shadow(0 -2px 0 #14213d)}
.circle{filter:drop-shadow(0 0 6px #FFE06688)}
.tower{position:absolute;width:0;height:0;transform-origin:0 0}.tower .tin{position:absolute;left:0;top:0;transform-origin:0 0}
.towerglow{position:absolute;left:-90px;top:-170px;width:180px;height:220px;border-radius:50%;background:radial-gradient(#ffe98a88,#0000 70%)}
.redb{animation:rb .8s ease-in-out infinite alternate}@keyframes rb{from{opacity:.55}to{opacity:1}}
.wobble .tin{animation:wob .4s ease-in-out infinite alternate}
@keyframes wob{from{transform:rotate(-2.6deg)}to{transform:rotate(2.6deg)}}
.bob{animation:bob 1s ease-in-out infinite alternate}@keyframes bob{to{transform:translateY(-8px)}}
.pb{animation:pb .9s ease-in-out infinite alternate}@keyframes pb{from{transform:translateY(0) scaleY(1)}to{transform:translateY(-3px) scaleY(1.03)}}
.fly{animation:fly 1.2s ease-in-out infinite alternate}@keyframes fly{to{transform:translateY(-14px) rotate(8deg)}}
.boom{animation:boom .9s ease-out infinite}@keyframes boom{0%{transform:scale(.6);opacity:1}100%{transform:scale(1.35);opacity:.1}}
.dust{animation:dust 1.4s ease-out infinite}@keyframes dust{from{transform:scale(.8);opacity:.9}to{transform:scale(1.25);opacity:.25}}
.frz{animation:spin 2.4s linear infinite}@keyframes spin{from{transform:rotate(0)}to{transform:rotate(360deg)}}
.trail{position:absolute;height:14px;border-radius:7px;transform-origin:0 50%;background:linear-gradient(90deg,#e1f5fe,#4fc3f700)}
.tag{position:absolute;transform:translateX(-50%);padding:0 9px;border-radius:10px;background:var(--tc);border:3px solid var(--ink);white-space:nowrap;font-size:12px;--sw:3px;--sh:1px;line-height:18px}
.tag.you{background:#FFD83B;color:#14213d;-webkit-text-stroke:0;text-shadow:none;border-color:#fff;box-shadow:0 0 0 3px var(--ink)}
.aimdot{animation:aim .9s linear infinite}@keyframes aim{from{transform:scale(.8);opacity:.5}to{transform:scale(1.25);opacity:1}}
.pulse2{animation:bob .6s ease-in-out infinite alternate}
.pickring{position:absolute;width:70px;height:30px;margin:-4px 0 0 -35px;border-radius:50%;border:4px solid #FFD83B;box-shadow:0 0 14px #FFD83B;z-index:50;animation:pr 1s ease-in-out infinite alternate}
@keyframes pr{from{transform:scale(.85)}to{transform:scale(1.2)}}
.noentry{position:absolute;border-radius:50%;z-index:2;background:repeating-linear-gradient(45deg,#e5393544 0 10px,#0000 10px 22px);border:4px solid #ff5252cc;box-shadow:0 0 22px #ff525288}
.noentrylabel{transform:translateX(-50%)}
.charge{position:absolute;width:84px;height:14px;border-radius:7px;background:#14213d;border:3px solid #fff;z-index:800;overflow:hidden}
.charge i{display:block;height:100%;background:linear-gradient(90deg,#4FC3F7,#FFD83B)}
.spark{position:absolute;border-radius:50%;z-index:7000;box-shadow:0 0 8px #fff;animation:tw 2.5s ease-in-out infinite;pointer-events:none}
@keyframes tw{0%,100%{opacity:.1;transform:scale(.6)}50%{opacity:1;transform:scale(1.3)}}
.shake{animation:shk 1.2s linear infinite}@keyframes shk{0%,90%,100%{transform:translate(0)}92%{transform:translate(-3px,2px)}94%{transform:translate(3px,-2px)}96%{transform:translate(-2px,-2px)}98%{transform:translate(2px,2px)}}
/* ---------- hud */
.hud{position:absolute;z-index:9000}
.teamb{left:34px;top:12px;height:58px;padding:0 18px 0 62px;display:flex;align-items:center;background:linear-gradient(var(--tc),var(--td));border:4px solid var(--ink);border-radius:18px;box-shadow:0 5px 0 var(--ink),inset 0 3px 0 #fff5}
.teamb .tb{position:absolute;left:-14px;top:-8px;width:66px;height:66px;filter:drop-shadow(0 3px 0 var(--ink))}
.tn{display:flex;flex-direction:column;line-height:1.05}
.role{font-size:11px;font-weight:900;display:flex;align-items:center;gap:4px;color:#fff;letter-spacing:1px;text-shadow:0 2px 0 var(--ink)}.role img{width:18px;height:18px}
.timer{left:50%;top:8px;transform:translateX(-50%);height:58px;min-width:176px;padding:0 22px 0 56px;display:flex;align-items:center;justify-content:center;background:linear-gradient(#2a3d68,#14213d);border:4px solid #fff;border-radius:30px;box-shadow:0 0 0 4px var(--ink),0 8px 0 4px var(--ink)}
.timer>img{position:absolute;left:-6px;top:-8px;width:60px;height:60px;filter:drop-shadow(0 3px 0 var(--ink))}
.tbar{position:absolute;left:46px;right:18px;bottom:4px;height:6px;border-radius:3px;background:#0008;overflow:hidden}.tbar u{display:block;height:100%;background:linear-gradient(90deg,#9BE22B,#FFD83B);border-radius:3px}
.rbox{right:34px;top:12px;padding:6px 14px;text-align:right;background:linear-gradient(#2a3d68,#14213d);border:4px solid var(--ink);border-radius:16px;box-shadow:0 4px 0 var(--ink),inset 0 2px 0 #fff3;display:flex;flex-direction:column;align-items:flex-end}
.rbox span{font-size:10px;color:#b8c8da;display:flex;gap:4px;align-items:center;font-weight:900;letter-spacing:1px;text-transform:uppercase}.rbox span img{width:14px;height:14px}
.fcount{left:34px;top:78px;display:flex;align-items:center;gap:4px;background:linear-gradient(#2a3d68,#14213d);border:4px solid var(--ink);border-radius:20px;padding:0 12px 0 6px;height:42px}.fcount img{width:34px;height:34px}
.slots{position:absolute;z-index:9000;left:50%;top:76px;transform:translateX(-50%);display:flex;gap:2px;background:linear-gradient(#2a3d68,#14213d);border:4px solid var(--ink);border-radius:18px;padding:3px 8px;box-shadow:0 4px 0 var(--ink)}
.st{width:36px;height:34px;display:flex;align-items:center;justify-content:center;border-radius:10px}.st img{width:38px;height:38px;margin-top:-2px}
.st.off img{filter:grayscale(1) brightness(.55);opacity:.45}.st.on{background:#ffffff1a}.st.bad{background:#E53935;box-shadow:0 0 10px #FF5252}
.wbadge{right:34px;top:76px;display:flex;align-items:center;gap:8px;padding:4px 12px 4px 6px;background:linear-gradient(#2a3d68,#14213d);border:4px solid var(--wc);border-radius:20px;box-shadow:0 4px 0 var(--ink),0 0 14px var(--wc)}
.wbadge>img{width:34px;height:34px}.wbadge div{display:flex;flex-direction:column;gap:3px}.wbar{display:block;width:96px;height:7px;background:#0009;border-radius:4px;overflow:hidden}.wbar u{display:block;height:100%;background:var(--wc)}
.toast{position:absolute;z-index:9100;left:50%;transform:translateX(-50%);background:linear-gradient(#2a3d68,#14213d);border:4px solid var(--tc);border-radius:22px;padding:4px 18px;display:flex;gap:8px;align-items:center;white-space:nowrap;box-shadow:0 4px 0 var(--ink)}
.toast img{width:26px;height:26px}
.ribbon{position:absolute;background:linear-gradient(#ffe45c,#ffb300);border:4px solid var(--ink);border-radius:12px;padding:0 14px;white-space:nowrap;line-height:22px;box-shadow:0 3px 0 var(--ink)}
.btnlabel{transform:translateX(-50%)}
.btnimg{filter:drop-shadow(0 0 12px #fff7)}
.pulse{position:absolute;border-radius:50%;border:5px solid #FFD83B;animation:pulse 1.1s ease-out infinite}
@keyframes pulse{from{transform:scale(.8);opacity:1}to{transform:scale(1.25);opacity:0}}
.banner{position:absolute;z-index:9200;left:0;right:0;text-align:center}
.banner b{display:block}.banner>span{display:inline-block;margin-top:8px;background:linear-gradient(#2a3d68,#14213d);padding:2px 20px;border-radius:16px;border:4px solid var(--ink)}
.banner u{text-decoration:none;color:#FFD83B;font-size:20px}
.warnicon{position:static!important;display:inline-block!important;width:84px;height:84px;animation:bob .5s ease-in-out infinite alternate;filter:drop-shadow(0 4px 0 var(--ink))}
.warnstripe{position:absolute;left:0;right:0;height:30px;z-index:8900;background:repeating-linear-gradient(-45deg,#FFD83B 0 22px,#14213d 22px 44px);opacity:.9}.warnstripe.t{top:58px}.warnstripe.b{bottom:28px}
.count{position:absolute;z-index:9200;left:0;right:0;top:92px;text-align:center}
.count .giant{display:block;position:relative;z-index:2;margin-top:34px;animation:cp 1s ease-out infinite}@keyframes cp{from{transform:scale(1.5)}to{transform:scale(1)}}
.burst{position:absolute;left:50%;top:-10px;width:420px;height:420px;margin-left:-210px;border-radius:50%;background:repeating-conic-gradient(#FFD83B55 0 10deg,#0000 10deg 20deg);animation:spin 8s linear infinite;-webkit-mask-image:radial-gradient(#000 25%,#0000 70%);mask-image:radial-gradient(#000 25%,#0000 70%)}
.count>span{position:relative;z-index:2;display:inline-block;margin-top:-6px}
/* ---------- panels, buttons */
.gpanel{position:absolute;z-index:20;padding:62px 24px 22px;background:linear-gradient(#35599c,#1f3b72);border:5px solid var(--ink);border-radius:26px;box-shadow:inset 0 0 0 4px #7fa8ec,0 10px 0 var(--ink),0 22px 40px #000a}
.ribbonhead{position:absolute;left:-16px;right:-16px;top:-20px;height:56px;display:flex;align-items:center;justify-content:center;background:linear-gradient(#ffe45c,#ffb300);border:5px solid var(--ink);border-radius:14px;box-shadow:0 5px 0 var(--ink)}
.ribbonhead .gt{color:#fff}
.gfield{margin-bottom:14px}.gfield>b{display:block;margin-bottom:4px}
.ginp{height:50px;border-radius:14px;background:#fff;border:4px solid var(--ink);display:flex;align-items:center;padding:0 16px;font-size:22px;font-weight:900;color:#14213d;box-shadow:inset 0 4px 0 #0002}
.ginp .val:after{content:"";display:inline-block;width:3px;height:24px;background:#1E88E5;margin-left:2px;vertical-align:middle;animation:blink 1s steps(2) infinite}
@keyframes blink{50%{opacity:0}}
.gfield.err .ginp{border-color:#E53935;background:#ffe3e3;animation:shk2 .4s}
@keyframes shk2{25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}
.errmsg{margin-top:8px;display:flex;gap:8px;align-items:center;color:#FF8A80}.errmsg b{background:#E53935;color:#fff;width:22px;height:22px;border-radius:50%;text-align:center;line-height:22px;border:3px solid var(--ink)}
.codeboxes{display:flex;gap:7px}.codeboxes i{flex:1;height:56px;border-radius:12px;background:#fff;border:4px solid var(--ink);font-style:normal;font-size:30px;font-weight:900;color:#14213d;display:flex;align-items:center;justify-content:center;box-shadow:inset 0 4px 0 #0002}
.gbtn{height:58px;border-radius:18px;display:flex;align-items:center;justify-content:center;border:5px solid var(--ink);position:relative;margin:0 auto}
.gbtn.small{height:46px}
.gbtn.go{background:linear-gradient(#b6ff63,#36c23a);box-shadow:inset 0 4px 0 #fff8,0 7px 0 #1b7a22,0 7px 0 3px var(--ink)}
.gbtn.blue{background:linear-gradient(#7fd6ff,#1E88E5);box-shadow:inset 0 4px 0 #fff8,0 7px 0 #0d4a96,0 7px 0 3px var(--ink)}
.gbtn.off{background:linear-gradient(#8b96aa,#5b6679);box-shadow:inset 0 4px 0 #fff4,0 7px 0 #3a4254,0 7px 0 3px var(--ink);filter:saturate(.4)}
.gbtn.wait{background:linear-gradient(#35599c,#1f3b72);gap:12px;box-shadow:0 7px 0 #0e2147,0 7px 0 3px var(--ink)}
.spin{width:22px;height:22px;border-radius:50%;border:5px solid #FFD83B;border-top-color:transparent;animation:spin 1s linear infinite}
.hint{margin-top:22px;text-align:center;color:#cfe3f7;font-size:11px;line-height:1.5}
.or{margin:18px 0 14px;text-align:center;position:relative}.or:before{content:"";position:absolute;left:0;right:0;top:50%;border-top:3px solid #ffffff44}.or span{position:relative;background:#27498a;padding:0 12px}
/* ---------- menu */
.menu{position:absolute;inset:0;overflow:hidden}
.bd{position:absolute;inset:0;filter:blur(3px) brightness(.62) saturate(1.1);transform:scale(1.04)}
.menuglow{position:absolute;inset:0;background:radial-gradient(ellipse at 30% 55%,#ffd83b33,#0000 55%),radial-gradient(ellipse at 90% 10%,#5cc8ff33,#0000 50%)}
.spot{position:absolute;border-radius:50%;background:radial-gradient(ellipse,#fff6 0,#fff0 70%)}
.logo{position:absolute;z-index:30;transform:rotate(-5deg);transform-origin:0 0;display:flex;flex-direction:column;gap:0}
.logo .tag2{margin-top:8px;align-self:flex-start;background:var(--ink);padding:2px 12px;border-radius:10px;-webkit-text-stroke:0;text-shadow:none;font-size:11px;letter-spacing:1.5px;color:#cfe3f7}
.logo .huge+.huge{margin-top:-4px;margin-left:18px}
/* ---------- lobby */
.pad{position:absolute;width:412px;height:302px;border-radius:30px;background:linear-gradient(var(--tc),var(--td));border:5px solid var(--ink);box-shadow:inset 0 0 0 4px #fff4,0 14px 0 var(--ink),0 28px 40px #000a;opacity:.96}
.pad:before{content:"";position:absolute;inset:10px;border-radius:22px;background:repeating-linear-gradient(0deg,#fff1 0 2px,#0000 2px 36px),repeating-linear-gradient(90deg,#fff1 0 2px,#0000 2px 36px)}
.padhead{position:absolute;z-index:5;height:48px;width:292px;display:flex;align-items:center;gap:10px;padding:0 16px 0 52px;background:linear-gradient(#fff,#d8e4f2);border:5px solid var(--ink);border-radius:16px;box-shadow:0 5px 0 var(--ink);transform:skewX(-4deg)}
.padhead img{position:absolute;left:-14px;top:-12px;width:62px;height:62px;filter:drop-shadow(0 3px 0 var(--ink))}
.padhead b{color:var(--tc);-webkit-text-stroke:5px var(--ink)}.padhead em{margin-left:auto;background:var(--ink);padding:0 10px;border-radius:12px;-webkit-text-stroke:0;text-shadow:none}
.plate{position:absolute;transform:translateX(-50%);z-index:600;background:#fff;color:var(--ink);-webkit-text-stroke:0;text-shadow:none;border:4px solid var(--ink);border-radius:12px;padding:0 12px;line-height:22px;box-shadow:0 3px 0 var(--ink)}
.plate.me{background:#FFD83B}
.youarrow{position:absolute;transform:translateX(-50%);z-index:700;animation:bob .6s ease-in-out infinite alternate;color:#FFD83B}
.lockbadge{position:absolute;z-index:700;width:34px;height:34px;border-radius:50%;background:#14213d;border:3px solid #fff;display:flex;align-items:center;justify-content:center}.lockbadge img{width:22px;height:22px}
.slot2{position:absolute;transform:translateX(-50%);width:80px;height:60px;border-radius:50%;border:4px dashed #ffffff88;display:flex;align-items:center;justify-content:center;opacity:.8}
.swapbtn{position:absolute;left:437px;top:250px;width:86px;height:86px;z-index:900;border-radius:50%;background:#14213d;display:flex;align-items:center;justify-content:center;box-shadow:0 6px 0 var(--ink)}
.swapbtn svg{position:absolute;inset:0}.swapbtn img{position:absolute;width:30px;height:30px;top:14px}.swapbtn b{position:absolute;top:42px;color:#FFD83B}
.swaplabel{position:absolute;left:480px;top:346px;transform:translateX(-50%);z-index:900;background:var(--ink);padding:2px 10px;border-radius:10px;white-space:nowrap}
.codesign{position:absolute;left:50%;top:12px;transform:translateX(-50%);z-index:900;width:290px;height:84px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:linear-gradient(#a8743c,#7a4d22);border:5px solid var(--ink);border-radius:16px;box-shadow:inset 0 0 0 3px #d9a566,0 6px 0 var(--ink)}
.codesign small{margin-bottom:-4px}.codesign b{letter-spacing:8px}
.rope{position:absolute;top:-30px;width:6px;height:28px;background:#d9a566;border:2px solid var(--ink)}.rope.l{left:30px}.rope.r{right:30px}
.hostpill{position:absolute;left:34px;top:30px;z-index:900;display:flex;align-items:center;gap:6px;background:#14213d;padding:4px 14px 4px 8px;border-radius:20px;border:3px solid #FFD83B}.hostpill img{width:26px;height:26px}
.rules{position:absolute;left:34px;bottom:20px;width:380px;line-height:1.5;color:#cfe3f7;z-index:900;font-size:11px;background:#14213dcc;padding:6px 12px;border-radius:12px}
.startbox{position:absolute;right:34px;bottom:14px;z-index:900;display:flex;flex-direction:column;align-items:center;gap:10px}
.msg{padding:2px 14px;border-radius:12px;background:#14213dee}.badm{color:#FF8A80}.okm{color:#B6FF63}
/* ---------- roles */
.roles{position:absolute;inset:0;background:#0b1220}
.half{position:absolute;inset:0}
.half.r{background:radial-gradient(circle at 25% 60%,#ff8a80 0,#E53935 35%,#6d1111 100%);clip-path:polygon(0 0,57% 0,43% 100%,0 100%)}
.half.b{background:radial-gradient(circle at 75% 60%,#82c8ff 0,#1E88E5 35%,#0a2a66 100%);clip-path:polygon(57% 0,100% 0,100% 100%,43% 100%)}
.rtop{position:absolute;top:18px;left:0;right:0;text-align:center;z-index:5;display:flex;flex-direction:column;align-items:center;gap:6px}
.rname{position:absolute;z-index:5;text-align:center;top:104px;width:420px;display:flex;flex-direction:column;align-items:center;gap:6px}.rname.l{left:20px}.rname.r{right:20px}
.rname>span{background:var(--ink);padding:2px 12px;border-radius:12px;-webkit-text-stroke:0;text-shadow:none;font-size:11px}
.vsburst{position:absolute;left:50%;top:230px;transform:translateX(-50%);z-index:6;width:110px;height:110px;display:flex;align-items:center;justify-content:center;background:#fff;border:6px solid var(--ink);border-radius:50%;box-shadow:0 6px 0 var(--ink)}.vsburst b{color:#E53935}
.youbar{position:absolute;bottom:0;left:0;right:0;z-index:8;text-align:center;background:#14213df2;padding:10px 0 12px;border-top:5px solid #FFD83B;-webkit-text-stroke:0;text-shadow:none}
.youbar u{text-decoration:none}
/* ---------- weather */
.drop{z-index:8700;animation:fall 1s linear infinite;opacity:.95}@keyframes fall{from{transform:translateY(0) rotate(12deg)}to{transform:translateY(620px) rotate(12deg)}}
.cloud{animation:cl 5s ease-in-out infinite alternate;filter:drop-shadow(0 6px 0 #14213d)}.cloud.c2{animation-delay:-2s}@keyframes cl{to{transform:translateX(26px)}}
.cloud.leave{animation:none;transform:translateX(160px);opacity:.5}
.puddle{filter:drop-shadow(0 4px 0 #14213d) drop-shadow(0 0 10px #9BE22B88);transform:scaleY(.55)}.puddle.fadeout{opacity:.3;filter:none}
.slowtag{position:absolute;transform:translateX(-50%);z-index:900;background:#9BE22B;color:#fff;border:3px solid var(--ink);border-radius:12px;padding:0 10px 0 4px;display:flex;align-items:center;gap:2px;line-height:20px}.slowtag img{width:20px;height:20px}
.streak{position:absolute;left:-300px;height:5px;border-radius:3px;background:linear-gradient(90deg,#fff0,#fffd);z-index:8600;animation:wind 1.2s linear infinite}@keyframes wind{to{transform:translateX(1300px)}}
.windarrow{opacity:.55;animation:wa 1s ease-in-out infinite alternate}@keyframes wa{to{transform:translateX(24px);opacity:.85}}
/* ---------- end / result */
.endpanel{position:absolute;z-index:9200;left:50%;top:78px;transform:translateX(-50%);width:600px;padding:56px 30px 24px;text-align:center;background:linear-gradient(#35599c,#1f3b72);border:5px solid var(--ink);border-radius:26px;box-shadow:inset 0 0 0 4px #7fa8ec,0 10px 0 var(--ink)}
.ribbonhead.big{left:-22px;right:-22px;top:-26px;height:64px}
.bigstat{display:flex;align-items:center;justify-content:center;gap:16px;margin:0 0 8px}
.lockline{display:inline-flex;gap:8px;align-items:center;background:var(--ink);border-radius:20px;padding:4px 16px}.lockline img{width:20px;height:20px}
.swaprow{display:flex;align-items:center;justify-content:center;gap:12px;margin:18px 0 10px}
.swp{flex:1;border-radius:16px;padding:8px 6px 10px;display:flex;flex-direction:column;align-items:center;gap:2px;border:5px solid var(--ink)}.swp img{width:44px;height:44px;margin-top:-26px;filter:drop-shadow(0 3px 0 var(--ink))}
.swp.r{background:linear-gradient(#ff7a70,#c62828)}.swp.b{background:linear-gradient(#6cc3ff,#1565c0)}.sw{position:static;width:40px;height:40px;filter:drop-shadow(0 3px 0 var(--ink))}
.next u{text-decoration:none;color:#FFD83B;font-size:34px}
.rays{position:absolute;left:50px;top:-120px;width:540px;height:540px;background:repeating-conic-gradient(#FFD83B33 0 8deg,#0000 8deg 16deg);border-radius:50%;animation:spin 14s linear infinite;-webkit-mask-image:radial-gradient(#000 20%,#0000 70%);mask-image:radial-gradient(#000 20%,#0000 70%)}
.podium{position:absolute;bottom:80px;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;padding-top:62px;border:5px solid var(--ink);border-radius:14px 14px 0 0;z-index:300}
.podium.p1{left:310px;width:260px;height:150px;background:linear-gradient(#6cc3ff,#1565c0);box-shadow:0 8px 0 var(--ink);top:300px;z-index:200}
.podium.p2{left:90px;width:230px;height:120px;background:linear-gradient(#ff7a70,#c62828);box-shadow:0 8px 0 var(--ink);top:355px;z-index:200}
.podium.p2 b{margin-top:6px}
.winner{position:absolute;left:0;width:640px;top:22px;text-align:center;z-index:600;display:flex;flex-direction:column;align-items:center}
.trophyglow{filter:drop-shadow(0 0 18px #FFD83B)!important}
.ticket{position:absolute;right:36px;top:58px;width:290px;padding:50px 14px 14px;background:linear-gradient(#35599c,#1f3b72);border:5px solid var(--ink);border-radius:22px;box-shadow:inset 0 0 0 3px #7fa8ec,0 8px 0 var(--ink);z-index:20}
.ticket table{width:100%;border-collapse:collapse;font-size:11px;font-weight:900;color:#fff}.ticket td{padding:5px 3px;border-top:2px solid #ffffff33;vertical-align:middle}.ticket small{font-weight:700;color:#cfe3f7;font-size:10px}
.ticket .rr{color:#FF8A80;text-align:center;width:38px;font-size:15px}.ticket .bb{color:#82C8FF;text-align:center;width:38px;font-size:15px}
.ticket .tot td{font-size:16px;border-top:3px solid #FFD83B}.ticket .tot .rr,.ticket .tot .bb{font-size:20px}
.conf{position:absolute;top:-20px;width:9px;height:14px;z-index:9000;animation:conf 3s linear infinite}@keyframes conf{to{transform:translateY(600px) rotate(520deg)}}
"""

JS = r"""
const items=[...document.querySelectorAll('.item')];let cur=0;
const bar=document.getElementById('tabs');
items.forEach((it,i)=>{const b=document.createElement('button');b.textContent=i+1;b.title=it.dataset.t;b.onclick=()=>{go(i);setMode('single')};bar.appendChild(b)});
function go(i){cur=(i+items.length)%items.length;items.forEach((it,j)=>it.classList.toggle('cur',j==cur));[...bar.children].forEach((b,j)=>b.classList.toggle('on',j==cur));fit()}
function setMode(m){document.body.className=m;document.getElementById('gbtn').classList.toggle('on',m=='grid');fit()}
function fit(){let s;if(document.body.classList.contains('grid')){s=Math.min(.5,(innerWidth-80)/2/960)}else{s=Math.min((innerWidth-40)/960,(innerHeight-190)/540,1.4)}document.body.style.setProperty('--s',Math.max(.2,s))}
addEventListener('resize',fit);
addEventListener('keydown',e=>{if(e.key=='ArrowRight'||e.key==' ')go(cur+1);if(e.key=='ArrowLeft')go(cur-1);if(e.key=='g'||e.key=='G')setMode(document.body.classList.contains('grid')?'single':'grid')});
document.getElementById('gbtn').onclick=()=>setMode(document.body.classList.contains('grid')?'single':'grid');
document.getElementById('prev').onclick=()=>go(cur-1);document.getElementById('next').onclick=()=>go(cur+1);
const h=location.hash.slice(1);setMode(h=='grid'?'grid':'single');go(/^\d+$/.test(h)?+h-1:0);
"""

page = ['<!doctype html><html><head><meta charset="utf-8"><title>Seven Stone: screens</title>'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        f'<style>{CSS}</style></head><body class="single">'
        '<div class="bar"><button id="prev">◀</button><div id="tabs" style="display:flex;gap:4px;flex-wrap:wrap"></div>'
        '<button id="next">▶</button><span class="sp"></span><button id="gbtn">Grid (G)</button></div>'
        '<div class="stage">']
for i, sc_ in enumerate(screens, 1):
    title = f"{i} · {sc_['title']}"
    page.append(f'<div class="item" data-t="{esc(title)}"><div class="frame"><div class="screen {sc_["cls"]}">{sc_["body"]}</div></div>'
                f'<div class="cap"><h3>{esc(title)}</h3><p>{sc_["note"]}</p></div></div>')
page.append(f'</div><script>{JS}</script></body></html>')

with open(os.path.join(OUT, "screens.html"), "w", encoding="utf-8") as f:
    f.write("\n".join(page))
print(len(screens), "screens ->", os.path.join(OUT, "screens.html"))
