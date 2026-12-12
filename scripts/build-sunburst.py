#!/usr/bin/env python3
"""Builds screens/sunburst.html: a sunburst map (centre = game, ring 1 = flow branch, ring 2 = screen) + gallery."""
import json, math, os, html
root=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')
S=json.load(open(os.path.join(root,'scripts/screens.json')))
COL={'Join':'#29B6F6','Round Start':'#AB47BC','Core Gameplay (Striker)':'#EF5350','Core Gameplay (Defender)':'#1E88E5','Weather':'#26C6DA','Finish':'#FFB300'}
branches=[]
for s in S:
    if not branches or branches[-1][0]!=s['branch']: branches.append((s['branch'],[]))
    branches[-1][1].append(s)
CX=CY=450; R0,R1,R2=95,215,400
def pt(r,a): return CX+r*math.cos(a), CY+r*math.sin(a)
def arc(r_in,r_out,a0,a1,fill,href,tip):
    x0,y0=pt(r_out,a0);x1,y1=pt(r_out,a1);x2,y2=pt(r_in,a1);x3,y3=pt(r_in,a0)
    lg=1 if a1-a0>math.pi else 0
    return (f'<a href="#{href}"><path d="M{x0:.1f},{y0:.1f} A{r_out},{r_out} 0 {lg} 1 {x1:.1f},{y1:.1f} L{x2:.1f},{y2:.1f} '
            f'A{r_in},{r_in} 0 {lg} 0 {x3:.1f},{y3:.1f}Z" fill="{fill}" stroke="#0b1f3a" stroke-width="3"><title>{html.escape(tip)}</title></path></a>')
n=len(S); step=2*math.pi/n; a=-math.pi/2; svg=[]
for name,items in branches:
    a0=a; a1=a+step*len(items); c=COL[name]
    svg.append(arc(R0,R1,a0+.004,a1-.004,c,items[0]['id'],name))
    am=(a0+a1)/2; tx,ty=pt((R0+R1)/2,am); rot=math.degrees(am)+(90 if math.sin(am)>0 else -90) if False else 0
    lines=name.replace(' (',' |(').split('|')
    for i,l in enumerate(lines):
        svg.append(f'<text x="{tx:.0f}" y="{ty+(i-(len(lines)-1)/2)*16+5:.0f}" text-anchor="middle" font-size="14" font-weight="800" fill="#fff" stroke="#0b1f3a" stroke-width="3" paint-order="stroke">{html.escape(l.strip())}</text>')
    for s in items:
        b0=a; b1=a+step
        svg.append(arc(R1+4,R2,b0+.004,b1-.004,c+'cc',s['id'],s['title']))
        bm=(b0+b1)/2; x,y=pt((R1+R2)/2+10,bm)
        svg.append(f'<text x="{x:.0f}" y="{y-4:.0f}" text-anchor="middle" font-size="19" font-weight="900" fill="#fff" stroke="#0b1f3a" stroke-width="4" paint-order="stroke">{s["id"][:2]}</text>')
        words=s['title'].split(); mid=(len(words)+1)//2; ls=[' '.join(words[:mid]),' '.join(words[mid:])] if len(words)>2 else [s['title']]
        for i,l in enumerate(ls):
            if l: svg.append(f'<text x="{x:.0f}" y="{y+14+i*12:.0f}" text-anchor="middle" font-size="10" font-weight="700" fill="#fff" stroke="#0b1f3a" stroke-width="3" paint-order="stroke">{html.escape(l)}</text>')
        a=b1
svg.append(f'<circle cx="{CX}" cy="{CY}" r="{R0-4}" fill="#12315c" stroke="#ffd54f" stroke-width="5"/>')
svg.append(f'<text x="{CX}" y="{CY-6}" text-anchor="middle" font-size="24" font-weight="900" fill="#fff">Seven</text><text x="{CX}" y="{CY+20}" text-anchor="middle" font-size="24" font-weight="900" fill="#fff">Stone</text>')
cards=[]
for name,items in branches:
    cards.append(f'<h2 style="border-color:{COL[name]}">{html.escape(name)}</h2><div class="grid">')
    for s in items:
        f=f'landscape/{s["id"]}.jpeg'; ok=os.path.exists(os.path.join(root,'screens',f))
        img=f'<a href="{f}"><img src="{f}" loading="lazy"></a>' if ok else '<div class="pending">pending: regenerate</div>'
        cards.append(f'<figure id="{s["id"]}">{img}<figcaption><b>{s["id"][:2]} · {html.escape(s["title"])}</b><br>{html.escape(s["desc"])}</figcaption></figure>')
    cards.append('</div>')
page=f'''<!doctype html><meta charset="utf-8"><title>Seven Stone: screen sunburst</title>
<style>body{{margin:0;background:#0b1f3a;color:#fff;font-family:system-ui,sans-serif}}main{{max-width:1500px;margin:auto;padding:24px}}
h1{{text-align:center}}svg{{display:block;margin:auto;max-width:900px;width:100%}}h2{{border-left:10px solid;padding-left:12px;margin-top:40px}}
.grid{{display:grid;grid-template-columns:repeat(auto-fill,minmax(420px,1fr));gap:18px}}figure{{margin:0;background:#12315c;border-radius:12px;overflow:hidden}}
figure img{{width:100%;display:block}}figcaption{{padding:10px 14px;font-size:14px}}.pending{{aspect-ratio:16/9;display:grid;place-items:center;background:#223;color:#f90;font-weight:700}}
path:hover{{filter:brightness(1.25)}}</style><main><h1>Seven Stone: Screen Sunburst</h1>
<p style="text-align:center">Centre = the game · inner ring = flow branch · outer ring = each screen (click to jump)</p>
<svg viewBox="0 0 900 900">{''.join(svg)}</svg>{''.join(cards)}</main>'''
open(os.path.join(root,'screens/sunburst.html'),'w').write(page); print('ok')
