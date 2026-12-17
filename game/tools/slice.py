#!/usr/bin/env python3 -I
"""Slice the generated sprite sheets (transparent PNG) into single trimmed sprites.
Usage: python3 -I tools/slice.py   (run from game/)"""
import json, os, sys
import numpy as np
from PIL import Image, ImageFilter, ImageOps
from scipy import ndimage as ndi

RAW = 'art-raw'; OUT = 'public/assets'
os.makedirs(OUT, exist_ok=True)
manifest = {}

def cells(path, cols, rows, names, outdir, scale=1.0, minalpha=24):
    im = Image.open(path).convert('RGBA')
    a = np.array(im)[..., 3]
    mask = a > minalpha
    d = ndi.binary_dilation(mask, iterations=max(6, im.width // 160))
    lab, n = ndi.label(d)
    W, H = im.size
    groups = {}
    for i in range(1, n + 1):
        ys, xs = np.where(lab == i)
        if len(ys) < (W * H) * 0.0008:  # ignore tiny specks
            continue
        cx, cy = xs.mean(), ys.mean()
        c = int(cx / (W / cols)); r = int(cy / (H / rows))
        idx = min(r, rows - 1) * cols + min(c, cols - 1)
        groups.setdefault(idx, []).append(i)
    os.makedirs(os.path.join(OUT, outdir), exist_ok=True)
    arr = np.array(im)
    for idx, name in enumerate(names):
        if idx not in groups:
            print('MISSING', path, idx, name); continue
        sel = np.isin(lab, groups[idx]) & (a > 8)
        ys, xs = np.where(sel)
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        crop = arr[y0:y1, x0:x1].copy()
        m = sel[y0:y1, x0:x1]
        crop[..., 3] = np.where(m, crop[..., 3], 0)
        img = Image.fromarray(crop)
        if scale != 1.0:
            img = img.resize((max(1, int(img.width * scale)), max(1, int(img.height * scale))), Image.LANCZOS)
        p = os.path.join(OUT, outdir, name + '.png')
        img.save(p, optimize=True)
        manifest[f'{outdir}/{name}'] = [img.width, img.height]
    return

POSES = ['run1', 'run2', 'carry1', 'carry2', 'idle', 'kick', 'cheer', 'sad', 'crouch']
cells(f'{RAW}/red-sheet.png', 3, 3, POSES, 'red', 0.62)
cells(f'{RAW}/blue-sheet.png', 3, 3, POSES, 'blue', 0.62)
cells(f'{RAW}/stones-sheet.png', 4, 2, ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 'pad'], 'stones', 0.5)
cells(f'{RAW}/props-sheet.png', 3, 3, ['bush1', 'bush2', 'bush3', 'rock1', 'rock2', 'rock3', 'frisbee', 'crystal', 'pine'], 'props', 0.5)
# Recolor the ice disc for readability on blue ice; retain shading and add a dark rim.
def gold_frisbee():
    src = ImageOps.expand(Image.open(f'{OUT}/props/frisbee.png').convert('RGBA'), border=4)
    light = np.asarray(src.convert('L'))
    stops = [0, 45, 90, 145, 200, 247, 255]
    palette = [(32, 19, 11), (91, 40, 11), (195, 89, 13), (249, 155, 23),
               (255, 210, 59), (255, 241, 163), (255, 249, 220)]
    rgb = np.stack([np.interp(light, stops, channel) for channel in zip(*palette)], axis=-1).astype(np.uint8)
    alpha = src.getchannel('A')
    gold = Image.fromarray(rgb); gold.putalpha(alpha)
    rim = Image.new('RGBA', src.size, '#291b24'); rim.putalpha(alpha.filter(ImageFilter.MaxFilter(9)))
    rim.alpha_composite(gold)
    rim.save(f'{OUT}/props/frisbee-gold.png', optimize=True)
    manifest['props/frisbee-gold'] = list(rim.size)

gold_frisbee()
cells(f'{RAW}/ui-sheet.png', 2, 2, ['btn_kick', 'btn_action', 'joy_base', 'joy_knob'], 'ui', 0.4)
cells(f'{RAW}/icons-sheet.png', 4, 3, ['crown', 'trophy', 'lock', 'snail', 'clock', 'pebbles', 'ice', 'swap', 'chip_red', 'chip_blue', 'wind', 'rain'], 'icons', 0.25)
# logo: single sprite
lg = Image.open(f'{RAW}/logo.png').convert('RGBA'); bb = lg.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
lg = lg.crop(bb); lg = lg.resize((int(lg.width * .6), int(lg.height * .6)), Image.LANCZOS); lg.save(f'{OUT}/logo.png', optimize=True); manifest['logo'] = list(lg.size)
# head portraits: top part of idle pose
for t in ('red', 'blue'):
    im = Image.open(f'{OUT}/{t}/idle.png'); h = int(im.height * 0.52)
    hd = im.crop((0, 0, im.width, h)); bb = hd.getchannel('A').getbbox(); hd = hd.crop(bb); hd.save(f'{OUT}/{t}/head.png'); manifest[f'{t}/head'] = list(hd.size)
# arena background -> jpg
bg = Image.open(f'{RAW}/arena-bg.png').convert('RGB').resize((2048, 1152), Image.LANCZOS); bg.save(f'{OUT}/arena-bg.jpg', quality=88)
json.dump(manifest, open(f'{OUT}/manifest.json', 'w'), indent=1)
print(len(manifest), 'sprites')
