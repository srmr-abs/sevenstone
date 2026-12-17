#!/usr/bin/env python3
"""Paint small expression overlays onto the existing Red and Blue character art.
From game/: python3 tools/faces.py (uses Pillow and NumPy, like tools/slice.py).
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

PUBLIC = Path('public')
MOODS = ('focus', 'shock', 'joy', 'worry')
CELL_W, CELL_H = 96, 112
# Landmarks in each original sprite: near brow center and half-width, mouth
# center, and half-width/height of the smile that needs to be painted out.
MARKS = {
    'red': {
        'idle': (84, 100, 15, 108, 154, 19, 8),
        'run1': (157, 102, 17, 179, 161, 21, 14),
        'run2': (157, 105, 17, 176, 163, 21, 14),
        'carry1': (137, 106, 16, 160, 163, 18, 15),
        'carry2': (125, 101, 15, 147, 161, 17, 14),
        'kick': (150, 105, 15, 166, 162, 17, 14),
    },
    'blue': {
        'idle': (87, 102, 18, 112, 160, 17, 8),
        'run1': (168, 91, 19, 182, 153, 15, 8),
        'run2': (172, 91, 19, 186, 154, 16, 8),
        'carry1': (156, 90, 17, 166, 157, 17, 14),
        'carry2': (152, 96, 17, 164, 160, 16, 14),
        'kick': (168, 101, 17, 181, 162, 13, 8),
    },
}


def wipe_feature(base, x, y, rx, ry):
    """Extend the adjacent skin shading across an old eyebrow or mouth."""
    box = (x - rx - 2, y - ry - 2, x + rx + 3, y + ry + 3)
    patch = base.crop(box)
    a = np.asarray(patch.convert('RGB'), dtype=np.float32).copy()
    alpha = np.asarray(patch.getchannel('A'))
    mask = Image.new('L', patch.size)
    ImageDraw.Draw(mask).rounded_rectangle((2, 2, patch.width - 3, patch.height - 3), radius=4, fill=255)
    paint = np.asarray(mask) > 0
    # At the jaw, use the nearest skin color instead of bleeding transparent pixels or a collar into the face.
    skin = (alpha > 240) & (a[:, :, 0] > 170) & (a[:, :, 1] > 88) & (a[:, :, 0] > a[:, :, 2] + 25)
    samples = np.argwhere(skin & ~paint)
    if len(samples):
        for iy, ix in np.argwhere(~skin & ~paint):
            sy, sx = samples[np.argmin((samples[:, 0] - iy)**2 + (samples[:, 1] - ix)**2)]
            a[iy, ix] = a[sy, sx]
    inner = paint[1:-1, 1:-1]
    a[1:-1, 1:-1][inner] = a[0].mean(axis=0)
    for _ in range(250):
        avg = (a[1:-1, 2:] + a[1:-1, :-2] + a[2:, 1:-1] + a[:-2, 1:-1]) / 4
        a[1:-1, 1:-1][inner] = avg[inner]
    healed = Image.fromarray(a.round().astype('uint8'), 'RGB').convert('RGBA')
    feather = np.asarray(mask.filter(ImageFilter.GaussianBlur(.75)), dtype=np.float32) * (alpha / 255)
    healed.putalpha(Image.fromarray(feather.astype('uint8'), 'L'))
    return healed, box[:2]


def curve(points):
    """Quadratic Bézier with smooth endpoints for tiny brows and lips."""
    (x, y), (a, b), (u, v) = points
    return [((1 - t)**2*x + 2*t*(1 - t)*a + t*t*u, (1 - t)**2*y + 2*t*(1 - t)*b + t*t*v)
            for t in np.linspace(0, 1, 21)]


def expression(base, marks, mood, team):
    bx, by, bw, mx, my, mw, mh = marks
    x0, y0 = bx - 23, by - 23
    layer = Image.new('RGBA', (CELL_W, CELL_H))
    for x, y, w, h in ((bx, by, bw + 2, 9), (mx, my, mw, mh)):
        patch, (px, py) = wipe_feature(base, x, y, w, h)
        layer.alpha_composite(patch, (px - x0, py - y0))

    # Draw above native resolution, then downsample for clean edges.
    hi = Image.new('RGBA', (CELL_W * 3, CELL_H * 3))
    draw = ImageDraw.Draw(hi)
    def xy(x, y): return (round((x - x0) * 3), round((y - y0) * 3))
    def poly(points, c): draw.polygon([xy(*p) for p in points], fill=c)
    def ellipse(x, y, rx, ry, color): draw.ellipse([xy(x - rx, y - ry), xy(x + rx, y + ry)], fill=color)
    def stroke(points, c, w):
        pts = [xy(*p) for p in points]
        draw.line(pts, fill=c, width=round(w * 3), joint='curve')
        for x, y in (points[0], points[-1]): ellipse(x, y, w / 2, w / 2, c)

    brow = '#53301c' if team == 'red' else '#142c49'
    # The brow nearer the camera carries the expression; the far brow stays in the original lighting.
    offsets = {'focus': (-3, -2, 4), 'shock': (-4, -16, -3), 'joy': (1, -8, 1), 'worry': (4, 2, -8)}
    start, control, end = offsets[mood]
    left, right = bx - bw + 4, bx + bw - 3
    poly(curve(((left, by + start), (bx, by + control - 3), (right, by + end))) +
         curve(((right, by + end + 1), (bx, by + control + 8), (left, by + start + 2))), brow)
    lip = '#87392a'
    if mood == 'focus':
        stroke(curve(((mx - 9, my + 1), (mx + 1, my + 4), (mx + 10, my))), lip, 3.6)
    elif mood == 'worry':
        stroke(curve(((mx - 9, my + 3), (mx, my - 7), (mx + 9, my + 2))), lip, 3.6)
    elif mood == 'shock':
        ellipse(mx, my, 8, 10, lip); ellipse(mx, my, 6.3, 8.2, '#491c18'); ellipse(mx + .6, my + 4, 3.9, 2.6, '#dc6d60')
    else:
        w = 14
        top = curve(((mx - w, my - 5), (mx, my - 1), (mx + w, my - 6)))
        poly(top + curve(((mx + w, my - 6), (mx - 1, my + 22), (mx - w, my - 5))), '#57221a')
        ellipse(mx - 1, my + 4.5, 6.7, 3.1, '#dc6d60')
        poly(top + curve(((mx + w, my - 6), (mx, my + 7), (mx - w, my - 5))), '#fff4df')
    layer.alpha_composite(hi.resize(layer.size, Image.Resampling.LANCZOS))
    return layer, (x0, y0)


def build():
    atlas = Image.new('RGBA', (CELL_W * len(MOODS), CELL_H * sum(map(len, MARKS.values()))))
    layout, row = {}, 0
    for team, poses in MARKS.items():
        layout[team] = {}
        for pose, marks in poses.items():
            base = Image.open(PUBLIC / 'assets' / team / f'{pose}.png').convert('RGBA')
            for col, mood in enumerate(MOODS):
                patch, (x, y) = expression(base, marks, mood, team)
                atlas.alpha_composite(patch, (col * CELL_W, row * CELL_H))
            layout[team][pose] = [row, x, y]
            row += 1
    atlas.save(PUBLIC / 'assets' / 'expressions.png', optimize=True)
    (PUBLIC / 'js' / 'face-atlas.js').write_text(
        '// Generated by tools/faces.py; each pose maps to [atlas row, sprite x, sprite y].\n'
        f'export const FACE_W = {CELL_W}, FACE_H = {CELL_H};\n'
        f'export const FACE_MOODS = {json.dumps(MOODS)};\n'
        f'export const FACE_ATLAS = {json.dumps(layout, indent=2)};\n')


if __name__ == '__main__':
    build()
