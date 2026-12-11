#!/usr/bin/env python3
"""Generates all Seven Stone SVG assets into <out>/ ."""
import math, os, random, sys, json

OUT = sys.argv[1]
manifest = []

def save(folder, name, w, h, body, desc, defs=""):
    d = os.path.join(OUT, folder)
    os.makedirs(d, exist_ok=True)
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" '
           f'viewBox="0 0 {w} {h}">\n<title>{name}</title>\n'
           f'<defs>{defs}</defs>\n{body}\n</svg>\n')
    with open(os.path.join(d, name + ".svg"), "w", encoding="utf-8") as f:
        f.write(svg)
    manifest.append({"file": f"{folder}/{name}.svg", "width": w, "height": h, "use": desc})

# ---------------------------------------------------------------- colours
TEAMS = {
    "red":  {"main": "#E53935", "dark": "#B71C1C", "light": "#FF8A80", "shape": "triangle", "name": "Team A (Red, triangle)"},
    "blue": {"main": "#1E88E5", "dark": "#0D47A1", "light": "#82B1FF", "shape": "square",   "name": "Team B (Blue, square)"},
}
SKIN, HAIR = "#F1C27D", "#3E2723"

def shape_badge(kind, cx, cy, s, fill="#fff"):
    if kind == "triangle":
        return (f'<polygon points="{cx},{cy-s} {cx+s},{cy+s*0.8} {cx-s},{cy+s*0.8}" fill="{fill}"/>')
    return f'<rect x="{cx-s*0.85}" y="{cy-s*0.85}" width="{s*1.7}" height="{s*1.7}" rx="1.5" fill="{fill}"/>'

# ---------------------------------------------------------------- players
def player_body(t):
    c = TEAMS[t]
    return f'''
<ellipse cx="32" cy="53" rx="19" ry="7" fill="#000" opacity=".28"/>
<ellipse cx="19" cy="52" rx="5" ry="3.5" fill="#37474F"/><ellipse cx="45" cy="52" rx="5" ry="3.5" fill="#37474F"/>
<ellipse cx="32" cy="40" rx="18" ry="14" fill="{c['dark']}"/>
<ellipse cx="32" cy="38" rx="17" ry="13" fill="{c['main']}"/>
<circle cx="13" cy="40" r="4.5" fill="{SKIN}"/><circle cx="51" cy="40" r="4.5" fill="{SKIN}"/>
{shape_badge(c['shape'], 32, 40, 5.5)}
<circle cx="32" cy="22" r="11" fill="{SKIN}"/>
<path d="M21 21 A11 11 0 0 1 43 21 L43 18 A11 11 0 0 0 21 18 Z" fill="{HAIR}"/>
<path d="M21 18 A11 11 0 0 1 43 18 L43 22 Q32 15 21 22 Z" fill="{HAIR}"/>
<rect x="21" y="19" width="22" height="4" fill="{c['main']}"/>
<circle cx="27.5" cy="26" r="1.6" fill="#212121"/><circle cx="36.5" cy="26" r="1.6" fill="#212121"/>
<path d="M28 30 Q32 32.5 36 30" stroke="#8D4B2A" stroke-width="1.4" fill="none" stroke-linecap="round"/>'''

ICE_BLOCK = '''
<polygon points="8,24 32,10 56,24 56,50 32,62 8,50" fill="#B3E5FC" opacity=".55"/>
<polygon points="8,24 32,10 56,24 32,38" fill="#E1F5FE" opacity=".6"/>
<polygon points="32,38 56,24 56,50 32,62" fill="#4FC3F7" opacity=".35"/>
<polygon points="8,24 32,38 32,62 8,50" fill="#81D4FA" opacity=".35"/>
<polygon points="8,24 32,10 56,24 56,50 32,62 8,50" fill="none" stroke="#E1F5FE" stroke-width="2" stroke-linejoin="round"/>
<path d="M14 26 L22 20" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".9"/>
<path d="M40 44 L46 40 M44 48 L48 46" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".8"/>'''

for t in TEAMS:
    save("players", f"player_{t}", 64, 64, player_body(t), f"{TEAMS[t]['name']} player. Same sprite for Striker and Defender.")
    save("players", f"player_{t}_frozen", 64, 64,
         f'<g style="filter:saturate(.3)">{player_body(t)}</g>' + ICE_BLOCK,
         f"{TEAMS[t]['name']} frozen: player inside an ice block.")

# ---------------------------------------------------------------- stones 1..7
STONE_COL = {1: "#FFD54F", 2: "#FFB74D", 3: "#81C784", 4: "#4DB6AC", 5: "#64B5F6", 6: "#9575CD", 7: "#F06292"}

def shade(hexc, f):
    hexc = hexc.lstrip("#")
    r, g, b = [int(hexc[i:i+2], 16) for i in (0, 2, 4)]
    return "#%02X%02X%02X" % tuple(max(0, min(255, int(v * f))) for v in (r, g, b))

def stone_svg(n):
    r = 10 + 2.6 * n               # drawn radius: 1 -> 12.6 ... 7 -> 28.2
    ry = r * 0.62
    h = 6 + n * 0.9                # thickness
    cx, bottom = 32, 60
    top_y = bottom - ry - h        # centre y of the top ellipse
    col = STONE_COL[n]
    dark, mid = shade(col, .62), shade(col, .82)
    fs = max(11, r * 0.95)
    body = f'''
<ellipse cx="{cx}" cy="{bottom-ry+2}" rx="{r+3}" ry="{ry+2}" fill="#000" opacity=".25"/>
<path d="M{cx-r} {top_y} L{cx-r} {bottom-ry} A{r} {ry} 0 0 0 {cx+r} {bottom-ry} L{cx+r} {top_y} Z" fill="{dark}"/>
<path d="M{cx-r} {top_y} L{cx-r} {bottom-ry} A{r} {ry} 0 0 0 {cx-r*0.2} {bottom-ry+ry*0.98} L{cx-r*0.2} {top_y+ry*0.98} Z" fill="{mid}" opacity=".6"/>
<ellipse cx="{cx}" cy="{top_y}" rx="{r}" ry="{ry}" fill="{mid}"/>
<ellipse cx="{cx}" cy="{top_y}" rx="{r-3}" ry="{ry-2}" fill="{col}"/>
<ellipse cx="{cx-r*0.3}" cy="{top_y-ry*0.35}" rx="{r*0.3}" ry="{ry*0.18}" fill="#fff" opacity=".35"/>
<text x="{cx}" y="{top_y+fs*0.36:.1f}" font-family="Arial, Helvetica, sans-serif" font-weight="bold" font-size="{fs:.1f}"
 text-anchor="middle" fill="#263238" transform="translate(0,0)">{n}</text>'''
    return body

for n in range(1, 8):
    save("stones", f"stone_{n}", 64, 64, stone_svg(n),
         f"Stone number {n}. {'Biggest, tower base' if n == 7 else 'Smallest, tower top' if n == 1 else 'Middle size'}. Bottom-centre of the image is the stand point, so stack by moving each one up.")

# ---------------------------------------------------------------- frisbee
frisbee = '''
<ellipse cx="25" cy="38" rx="19" ry="7" fill="#000" opacity=".25"/>
<ellipse cx="24" cy="26" rx="20" ry="14" fill="#0288D1"/>
<ellipse cx="24" cy="22" rx="20" ry="14" fill="url(#ice)"/>
<ellipse cx="24" cy="22" rx="20" ry="14" fill="none" stroke="#E1F5FE" stroke-width="2"/>
<ellipse cx="24" cy="22" rx="12" ry="8" fill="#B3E5FC" opacity=".7"/>
<g stroke="#fff" stroke-width="1.8" stroke-linecap="round" opacity=".95">
 <line x1="24" y1="16" x2="24" y2="28"/><line x1="17" y1="19" x2="31" y2="25"/><line x1="17" y1="25" x2="31" y2="19"/>
</g>
<ellipse cx="14" cy="15" rx="5" ry="1.8" fill="#fff" opacity=".7"/>'''
save("items", "frisbee_ice", 48, 48, frisbee,
     "Ice frisbee. Lies on the smooth floor and slides when a Defender kicks it. Only a FAST frisbee freezes a Striker or knocks the tower down.",
     defs='<radialGradient id="ice" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#E1F5FE"/><stop offset="1" stop-color="#4FC3F7"/></radialGradient>')

# frisbee spawn marker
save("items", "frisbee_spawn_marker", 64, 64, '''
<ellipse cx="32" cy="34" rx="28" ry="20" fill="#4FC3F7" opacity=".18"/>
<ellipse cx="32" cy="34" rx="28" ry="20" fill="none" stroke="#4FC3F7" stroke-width="3" stroke-dasharray="6 5"/>''',
     "Ground marker where a frisbee lies at the start of a round.")

# ---------------------------------------------------------------- tower
save("tower", "tower_pad", 112, 96, '''
<ellipse cx="56" cy="58" rx="52" ry="34" fill="#546E7A"/>
<path d="M4 50 L4 58 A52 34 0 0 0 108 58 L108 50 Z" fill="#37474F"/>
<ellipse cx="56" cy="48" rx="52" ry="34" fill="#90A4AE"/>
<ellipse cx="56" cy="48" rx="44" ry="28" fill="#B0BEC5"/>
<ellipse cx="56" cy="48" rx="44" ry="28" fill="none" stroke="#78909C" stroke-width="2" stroke-dasharray="5 4"/>''',
     "Round stone platform under the tower. Stone 7 stands on it.")

save("tower", "guard_circle", 208, 208, '''
<circle cx="104" cy="104" r="100" fill="#FFF59D" opacity=".18"/>
<circle cx="104" cy="104" r="100" fill="none" stroke="#FBC02D" stroke-width="4" stroke-dasharray="14 8"/>''',
     "Tower circle (radius 100). Strikers build inside it; Defenders cannot step in.")

# ---------------------------------------------------------------- effects
save("effects", "ice_block", 64, 64, ICE_BLOCK, "Ice block drawn over a frozen player (use when you want to tint the normal sprite in code).")
save("effects", "thaw_ring_track", 88, 88,
     '<circle cx="44" cy="44" r="36" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="8"/>'
     '<circle cx="44" cy="44" r="40" fill="none" stroke="#01579B" stroke-opacity=".5" stroke-width="2"/>'
     '<circle cx="44" cy="44" r="32" fill="none" stroke="#01579B" stroke-opacity=".5" stroke-width="2"/>',
     "Empty ring around frozen player. Draw the blue progress arc (colour #29B6F6) on top in code while thawing.")
save("effects", "shield_bubble", 64, 64, '''
<circle cx="32" cy="32" r="29" fill="url(#bub)" stroke="#FFE082" stroke-width="2.5"/>
<path d="M14 22 A22 22 0 0 1 26 12" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".85"/>''',
     "Bubble around a player for the 2 safe seconds after a thaw.",
     defs='<radialGradient id="bub" cx="50%" cy="50%" r="50%"><stop offset=".6" stop-color="#FFECB3" stop-opacity=".05"/><stop offset="1" stop-color="#FFC107" stop-opacity=".55"/></radialGradient>')
save("effects", "hit_burst", 96, 96, '''
<g stroke="#E1F5FE" stroke-width="4" stroke-linecap="round">
 <line x1="48" y1="8" x2="48" y2="28"/><line x1="48" y1="68" x2="48" y2="88"/>
 <line x1="8" y1="48" x2="28" y2="48"/><line x1="68" y1="48" x2="88" y2="48"/>
 <line x1="20" y1="20" x2="34" y2="34"/><line x1="62" y1="62" x2="76" y2="76"/>
 <line x1="76" y1="20" x2="62" y2="34"/><line x1="34" y1="62" x2="20" y2="76"/></g>
<polygon points="48,34 54,48 48,62 42,48" fill="#81D4FA"/><polygon points="34,48 48,42 62,48 48,54" fill="#4FC3F7"/>''',
     "Ice crystal burst. Play for 0.3 s when a frisbee hits a player.")
save("effects", "stone_drop_dust", 64, 48, '''
<g fill="#D7CCC8" opacity=".85"><circle cx="16" cy="30" r="10"/><circle cx="32" cy="24" r="13"/><circle cx="48" cy="30" r="10"/><circle cx="24" cy="36" r="8"/><circle cx="42" cy="38" r="8"/></g>''',
     "Dust puff when a stone drops or the tower loses a stone.")
save("effects", "wobble_warning", 48, 48, '''
<path d="M24 4 L45 41 H3 Z" fill="#E53935" stroke="#B71C1C" stroke-width="2.5" stroke-linejoin="round"/>
<rect x="22" y="15" width="4" height="14" rx="2" fill="#fff"/><circle cx="24" cy="34" r="2.6" fill="#fff"/>''',
     "Red warning above a tower that has a wrong stone (it wobbles at once).")
save("effects", "tower_complete_ring", 128, 128, '''
<circle cx="64" cy="64" r="56" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="10"/>
<circle cx="64" cy="64" r="56" fill="none" stroke="#66BB6A" stroke-width="10" stroke-dasharray="351.9"/>''',
     "Ring around the tower for the 3-second hold when all 7 stones are in order. Show it filling in code.")
save("effects", "aim_dot", 24, 24, '<circle cx="12" cy="12" r="5" fill="#fff" stroke="#0277BD" stroke-width="2"/>', "One dot of the aim line. Repeat along the kick path, up to the first wall bounce.")
save("effects", "aim_arrow", 40, 40, '<polygon points="6,6 36,20 6,34 12,20" fill="#fff" stroke="#0277BD" stroke-width="2.5" stroke-linejoin="round"/>', "Arrow head at the end of the aim line (points right, rotate in code).")
save("effects", "target_x", 40, 40, '<g stroke="#E53935" stroke-width="5" stroke-linecap="round"><line x1="8" y1="8" x2="32" y2="32"/><line x1="32" y1="8" x2="8" y2="32"/></g>', "Marker where the aim line meets the first wall (the bounce point).")

# ---------------------------------------------------------------- hurdles
save("hurdles", "wind_arrow", 120, 56, '''
<path d="M6 28 H78" stroke="#B3E5FC" stroke-width="8" stroke-linecap="round"/>
<polygon points="76,8 114,28 76,48" fill="#B3E5FC"/>
<path d="M6 14 Q30 4 54 14" stroke="#E1F5FE" stroke-width="4" fill="none" stroke-linecap="round" opacity=".8"/>
<path d="M6 42 Q30 52 54 42" stroke="#E1F5FE" stroke-width="4" fill="none" stroke-linecap="round" opacity=".8"/>''',
     "Strong wind arrow (a strong wind knocks down a wobbly tower). Points right, rotate to the wind direction.")
# ---------------------------------------------------------------- arena
save("arena", "ground_tile", 128, 128, '''
<rect width="128" height="128" fill="#B0BEC5"/>
<rect x="3" y="3" width="122" height="122" rx="6" fill="#CFD8DC"/>
<path d="M3 3 H125 V40 Q64 72 3 52 Z" fill="#fff" opacity=".18"/>
<path d="M14 118 L52 80 M30 120 L56 94" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".35"/>
<rect x="1.5" y="1.5" width="125" height="125" rx="7" fill="none" stroke="#90A4AE" stroke-width="3"/>''',
     "Smooth polished floor. Repeat as a tile. Things slide on it.")

save("arena", "wall_tile", 64, 64, '''
<rect width="64" height="64" fill="#6D4C41"/>
<rect y="0" width="64" height="30" fill="#8D6E63"/>
<g stroke="#4E342E" stroke-width="2.5"><line x1="0" y1="30" x2="64" y2="30"/><line x1="0" y1="62" x2="64" y2="62"/><line x1="32" y1="0" x2="32" y2="30"/><line x1="16" y1="30" x2="16" y2="62"/><line x1="48" y1="30" x2="48" y2="62"/></g>
<rect y="0" width="64" height="5" fill="#A1887F"/>''', "Arena wall. Repeat along the edges.")
for t in TEAMS:
    c = TEAMS[t]
    save("arena", f"start_zone_{t}", 240, 96, f'''
<rect width="240" height="96" rx="14" fill="{c['main']}" opacity=".2"/>
<rect x="2" y="2" width="236" height="92" rx="12" fill="none" stroke="{c['main']}" stroke-width="4" stroke-dasharray="12 8"/>
<g opacity=".5">{shape_badge(c['shape'], 120, 48, 18, c['dark'])}</g>''',
         f"Start area for {c['name']}.")
# ---------------------------------------------------------------- ui
for t in TEAMS:
    c = TEAMS[t]
    save("ui", f"icon_team_{t}", 48, 48, f'''
<circle cx="24" cy="24" r="21" fill="{c['main']}" stroke="{c['dark']}" stroke-width="3"/>
{shape_badge(c['shape'], 24, 25, 9)}''', f"Team icon for scoreboard and names: {c['name']}.")

save("ui", "icon_role_striker", 48, 48, '''
<circle cx="24" cy="24" r="21" fill="#FFF3E0" stroke="#EF6C00" stroke-width="3"/>
<ellipse cx="24" cy="30" rx="12" ry="7" fill="#BF360C"/><ellipse cx="24" cy="27" rx="12" ry="7" fill="#FF9800"/>
<ellipse cx="24" cy="21" rx="8" ry="5" fill="#FFB74D"/><ellipse cx="24" cy="16" rx="4.5" ry="3" fill="#FFCC80"/>''', "Role icon: Striker (builds the tower).")
save("ui", "icon_role_defender", 48, 48, '''
<circle cx="24" cy="24" r="21" fill="#E1F5FE" stroke="#0277BD" stroke-width="3"/>
<ellipse cx="24" cy="26" rx="13" ry="8" fill="#0288D1"/><ellipse cx="24" cy="23" rx="13" ry="8" fill="#81D4FA"/><ellipse cx="24" cy="23" rx="7" ry="4" fill="#E1F5FE"/>''', "Role icon: Defender (kicks ice frisbees).")

# buttons
save("ui", "btn_action", 112, 112, '''
<circle cx="56" cy="58" r="50" fill="#000" opacity=".25"/>
<circle cx="56" cy="54" r="50" fill="#FFA000" stroke="#E65100" stroke-width="4"/>
<circle cx="56" cy="54" r="40" fill="#FFCA28"/>
<path d="M40 56 L40 44 Q40 40 44 40 Q47 40 47 44 L47 36 Q47 32 51 32 Q54 32 54 36 L54 34 Q54 30 58 30 Q61 30 61 34 L61 38 Q61 34 65 35 Q68 36 68 40 L68 58 Q68 70 56 72 Q44 72 40 62 Z" fill="#fff" stroke="#E65100" stroke-width="2"/>''',
     "Action button (hand icon): pick up, place, take off, thaw. Mobile, Striker only.")
save("ui", "btn_kick", 112, 112, '''
<circle cx="56" cy="58" r="50" fill="#000" opacity=".25"/>
<circle cx="56" cy="54" r="50" fill="#0288D1" stroke="#01579B" stroke-width="4"/>
<circle cx="56" cy="54" r="40" fill="#4FC3F7"/>
<g stroke="#fff" stroke-width="4" stroke-linecap="round"><line x1="18" y1="46" x2="34" y2="46"/><line x1="14" y1="56" x2="32" y2="56"/><line x1="18" y1="66" x2="34" y2="66"/></g>
<ellipse cx="64" cy="58" rx="24" ry="14" fill="#E1F5FE" stroke="#01579B" stroke-width="2.5"/><ellipse cx="64" cy="58" rx="13" ry="7" fill="#81D4FA"/>''',
     "Kick button (frisbee with speed lines). Hold to aim and charge, let go to kick. Mobile, Defender only.")
save("ui", "joystick_base", 160, 160, '<circle cx="80" cy="80" r="74" fill="#fff" opacity=".2" stroke="#fff" stroke-opacity=".6" stroke-width="4"/>', "Joystick outer ring (mobile).")
save("ui", "joystick_knob", 72, 72, '<circle cx="36" cy="38" r="30" fill="#000" opacity=".25"/><circle cx="36" cy="34" r="30" fill="#ECEFF1" stroke="#90A4AE" stroke-width="3"/><circle cx="36" cy="34" r="18" fill="#CFD8DC"/>', "Joystick knob (mobile).")

# icons
def icon(name, body, desc):
    save("ui", name, 48, 48, body, desc)

icon("icon_timer", '''
<circle cx="24" cy="26" r="18" fill="#fff" stroke="#37474F" stroke-width="3.5"/>
<rect x="19" y="3" width="10" height="5" rx="2" fill="#37474F"/>
<path d="M24 26 L24 14 M24 26 L32 30" stroke="#E53935" stroke-width="3.5" stroke-linecap="round"/><circle cx="24" cy="26" r="2.5" fill="#37474F"/>''', "Round timer icon.")
icon("icon_frozen", '''
<g stroke="#4FC3F7" stroke-width="4" stroke-linecap="round">
<line x1="24" y1="5" x2="24" y2="43"/><line x1="7.5" y1="14.5" x2="40.5" y2="33.5"/><line x1="7.5" y1="33.5" x2="40.5" y2="14.5"/></g>
<g stroke="#4FC3F7" stroke-width="3" stroke-linecap="round" fill="none">
<polyline points="19,9 24,14 29,9"/><polyline points="19,39 24,34 29,39"/></g>''', "Snowflake: frozen status.")
icon("icon_shield", '''
<path d="M24 5 L40 11 L40 23 C40 33 33 39 24 43 C15 39 8 33 8 23 L8 11 Z" fill="#FFB300" stroke="#E65100" stroke-width="3" stroke-linejoin="round"/>
<path d="M24 10 L35 14 L35 23 C35 30 30 34 24 37 Z" fill="#FFE082"/>''', "Safe status icon: 2 seconds of safety after a thaw.")
icon("icon_ping_frisbee", '''
<circle cx="24" cy="24" r="21" fill="#E1F5FE" stroke="#0277BD" stroke-width="3"/>
<ellipse cx="24" cy="26" rx="13" ry="8" fill="#0288D1"/><ellipse cx="24" cy="23" rx="13" ry="8" fill="#81D4FA"/>''', "Ping: 'Frisbee here'.")
icon("icon_ping_tower", '''
<circle cx="24" cy="24" r="21" fill="#FFF3E0" stroke="#EF6C00" stroke-width="3"/>
<rect x="11" y="31" width="26" height="6" rx="2" fill="#BF360C"/><rect x="15" y="24" width="18" height="6" rx="2" fill="#E65100"/>
<rect x="19" y="17" width="10" height="6" rx="2" fill="#FF9800"/>''', "Ping: 'Tower'.")
icon("icon_ping_help", '''
<circle cx="24" cy="24" r="21" fill="#FFEBEE" stroke="#C62828" stroke-width="3"/>
<rect x="21.5" y="10" width="5" height="16" rx="2.5" fill="#C62828"/><circle cx="24" cy="34" r="3.4" fill="#C62828"/>''', "Ping: 'Need help'.")
icon("icon_hurdle_wind", '''
<g stroke="#4FC3F7" stroke-width="4" fill="none" stroke-linecap="round">
<path d="M6 17 H28 Q36 17 36 11 Q36 6 31 6"/><path d="M6 26 H36 Q44 26 44 32 Q44 38 38 38"/><path d="M6 35 H20 Q26 35 26 40 Q26 43 23 43"/></g>''', "Warning: strong wind (knocks down a wobbly tower).")
icon("icon_trophy", '''
<path d="M14 6 H34 V20 A10 10 0 0 1 14 20 Z" fill="#FFC107" stroke="#E65100" stroke-width="2.5" stroke-linejoin="round"/>
<path d="M14 10 H7 Q7 20 15 22 M34 10 H41 Q41 20 33 22" fill="none" stroke="#E65100" stroke-width="2.5"/>
<rect x="21" y="29" width="6" height="7" fill="#E65100"/><rect x="14" y="36" width="20" height="6" rx="2" fill="#BF360C"/>''', "Winner icon.")

# ---------------------------------------------------------------- new for the simple-story rules
save("effects", "tower_red_border", 160, 120, '''
<ellipse cx="80" cy="64" rx="72" ry="48" fill="#E53935" opacity=".12"/>
<ellipse cx="80" cy="64" rx="72" ry="48" fill="none" stroke="#E53935" stroke-width="6"/>
<ellipse cx="80" cy="64" rx="66" ry="43" fill="none" stroke="#FF8A80" stroke-width="2" stroke-dasharray="8 6"/>''',
     "Red border around the tower. Shows 20 seconds after a wrong stone is placed. Strikers can then take stones off.")
icon("icon_crown", '''
<path d="M6 34 L9 14 L18 24 L24 10 L30 24 L39 14 L42 34 Z" fill="#FFC107" stroke="#E65100" stroke-width="2.5" stroke-linejoin="round"/>
<rect x="7" y="35" width="34" height="6" rx="2" fill="#E65100"/>''', "Host (Admin) badge.")
icon("icon_lock", '''
<path d="M15 21 V15 A9 9 0 0 1 33 15 V21" fill="none" stroke="#CFD8DC" stroke-width="4" stroke-linecap="round"/>
<rect x="9" y="21" width="30" height="21" rx="4" fill="#90A4AE" stroke="#546E7A" stroke-width="2.5"/>
<circle cx="24" cy="30" r="3" fill="#37474F"/><rect x="22.6" y="31" width="2.8" height="6" rx="1.2" fill="#37474F"/>''', "Lock: team is locked / score is hidden.")
icon("icon_wifi_off", '''
<g fill="none" stroke="#B0BEC5" stroke-width="4" stroke-linecap="round"><path d="M6 20 Q24 4 42 20"/><path d="M12 28 Q24 17 36 28"/></g>
<circle cx="24" cy="36" r="3.5" fill="#B0BEC5"/>
<line x1="8" y1="42" x2="40" y2="6" stroke="#E53935" stroke-width="4.5" stroke-linecap="round"/>''', "Player left the game (can come back).")
icon("icon_swap", '''
<g fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 17 H36 M29 9 L37 17 L29 25"/><path d="M40 31 H12 M19 23 L11 31 L19 39"/></g>''', "Switch team.")

# ---------------------------------------------------------------- weather: Sticky Rain (replaces Mud) and Cross Wind
random.seed(11)
_pts = []
for _i in range(20):
    _a = _i / 20 * 2 * math.pi
    _rr = 98 + random.uniform(-10, 8)
    _pts.append((110 + _rr * math.cos(_a), 110 + _rr * math.sin(_a)))
_path = "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in _pts) + " Z"
_bub = "".join(f'<circle cx="{random.randint(45,175)}" cy="{random.randint(45,175)}" r="{random.randint(4,10)}" fill="#E6FF99" stroke="#76B900" stroke-width="2" opacity=".9"/>' for _ in range(9))
save("hurdles", "sticky_puddle", 220, 220, f'''
<path d="{_path}" fill="#5B8F00" stroke="#33550A" stroke-width="6" stroke-linejoin="round"/>
<path d="{_path}" fill="#9BE22B" transform="translate(110 106) scale(.9) translate(-110 -110)"/>
<path d="{_path}" fill="#C6F36B" transform="translate(110 100) scale(.62) translate(-110 -110)" opacity=".8"/>
{_bub}
<ellipse cx="70" cy="70" rx="26" ry="9" fill="#fff" opacity=".55" transform="rotate(-28 70 70)"/>''',
     "Sticky rain puddle (radius ~110). Slows everyone inside to half speed. Draw it flattened (scale Y ~0.55) on the floor.")
save("hurdles", "rain_drop", 24, 36, '''
<path d="M12 2 C12 2 3 16 3 24 A9 9 0 0 0 21 24 C21 16 12 2 12 2 Z" fill="#9BE22B" stroke="#33550A" stroke-width="2.5" stroke-linejoin="round"/>
<ellipse cx="8.5" cy="22" rx="2.2" ry="4" fill="#fff" opacity=".6"/>''',
     "One falling drop of sticky rain.")
save("hurdles", "rain_cloud", 200, 110, '''
<g fill="#37474F"><circle cx="58" cy="66" r="34"/><circle cx="104" cy="52" r="40"/><circle cx="150" cy="68" r="32"/><rect x="40" y="62" width="130" height="36" rx="18"/></g>
<g fill="#78909C"><circle cx="58" cy="60" r="32"/><circle cx="104" cy="46" r="38"/><circle cx="150" cy="62" r="30"/><rect x="40" y="58" width="130" height="32" rx="16"/></g>
<g fill="#9BE22B" opacity=".9"><circle cx="60" cy="70" r="5"/><circle cx="110" cy="76" r="6"/><circle cx="152" cy="72" r="5"/></g>
<ellipse cx="86" cy="34" rx="22" ry="7" fill="#fff" opacity=".35"/>''',
     "Rain cloud above the arena while Sticky Rain is active.")
icon("icon_hurdle_sticky", '''
<path d="M24 5 C24 5 11 22 11 31 A13 13 0 0 0 37 31 C37 22 24 5 24 5 Z" fill="#9BE22B" stroke="#33550A" stroke-width="3" stroke-linejoin="round"/>
<ellipse cx="18" cy="31" rx="3" ry="6" fill="#fff" opacity=".6"/>''', "Weather: Sticky Rain (slows everyone inside the puddles).")

# ---------------------------------------------------------------- manifest + preview
with open(os.path.join(OUT, "manifest.json"), "w", encoding="utf-8") as f:
    json.dump(manifest, f, indent=2, ensure_ascii=False)

groups = {}
for m in manifest:
    groups.setdefault(m["file"].split("/")[0], []).append(m)
html = ['<!doctype html><meta charset="utf-8"><title>Seven Stone assets</title>',
        '<style>body{font-family:Arial,sans-serif;background:#2b2b2b;color:#eee;margin:20px}h2{border-bottom:1px solid #666;padding-bottom:4px;text-transform:capitalize}'
        '.g{display:flex;flex-wrap:wrap;gap:14px}.c{background:#3c6e47;border-radius:8px;padding:10px;width:170px;text-align:center}'
        '.c.dark{background:#555}.c img{max-width:150px;max-height:130px;background:repeating-conic-gradient(#0002 0 25%,#0000 0 50%) 0 0/16px 16px}'
        '.c b{display:block;margin-top:6px;font-size:12px;word-break:break-all}.c small{display:block;color:#ddd;font-size:11px}</style>',
        '<h1>Seven Stone assets</h1>']
for g, items in groups.items():
    html.append(f'<h2>{g}</h2><div class="g">')
    for m in items:
        dark = " dark" if g in ("ui", "effects") else ""
        html.append(f'<div class="c{dark}"><img src="{m["file"]}"><b>{os.path.basename(m["file"])}</b><small>{m["width"]}×{m["height"]}</small></div>')
    html.append('</div>')
with open(os.path.join(OUT, "preview.html"), "w", encoding="utf-8") as f:
    f.write("\n".join(html))
print(len(manifest), "assets")

# ---------------------------------------------------------------- README (kept in sync with the manifest)
readme = ["""# Seven Stone Assets

All assets are **SVG** (sharp at any size, easy to load in Phaser or HTML). Open `preview.html` in a browser to see all of them, and `screens.html` to see the game screens built from them.

These assets follow `doc/Seven_Stone_Simple_Story.md`.

- Style: simple, flat colours, 3/4 (balcony) view, drawn at **1 image pixel = 1 game unit**.
- The floor is **smooth** (polished), so frisbees slide on it. There is no grass and no ice floor.
- Team A = **Red + triangle**. Team B = **Blue + square**. (Shape and colour, so colour-blind players can tell them apart.)
- Stones: biggest = **7** (tower base), smallest = **1** (tower top). Every stone image has its bottom-centre as the stand point, so to stack, draw each one a little higher than the one below.
- Frozen state: use `player_*_frozen`, or draw `ice_block` over the normal player.
- Progress rings (thaw 1.5 s, place 1 s, tower complete 3 s) are drawn in code on top of the ring images.
- Defenders **kick** frisbees (hold to aim and charge). There is no throw button, no coin toss, no shield pickup and no night hurdle any more. The weather is **Cross Wind** and **Sticky Rain** (Sticky Rain replaces Mud). Each lasts 30 seconds, then it disappears.
- To change a colour or size, edit `generate_assets.py` and run: `python3 generate_assets.py .` from this folder. This also rewrites this README, `manifest.json` and `preview.html`.
"""]
for g, items in groups.items():
    readme.append(f"\n## {g}\n\n| File | Size | What it is for |\n|---|---|---|")
    for m in items:
        readme.append(f"| `{m['file']}` | {m['width']}×{m['height']} | {m['use']} |")
with open(os.path.join(OUT, "README.md"), "w", encoding="utf-8") as f:
    f.write("\n".join(readme) + "\n")
