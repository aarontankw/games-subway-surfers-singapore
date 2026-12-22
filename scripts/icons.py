"""Draws the Siam Ah! app icon and renders every size.
Needs Python with Playwright and Chromium:  python3 scripts/icons.py
The flag is kept in its true form: 3:2, official red (Pantone 032) over white, nothing on top of it."""
import math, pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "icons"
INK = "#1b1233"

FLAG = '''<svg x="{x}" y="{y}" width="{w}" height="{h}" viewBox="0 0 900 600"><path fill="#fff" d="M0 0h900v600H0z"/><path fill="#ef3340" d="M0 0h900v300H0z"/><g fill="#fff"><path d="M129.7 150c0-48.8 29-90.9 70.6-109.9-3.4-.3-6.8-.5-10.2-.5-61 0-110.4 49.4-110.4 110.4s49.4 110.4 110.4 110.4c3.4 0 6.9-.2 10.2-.5-41.7-19-70.6-61.1-70.6-109.9zM260.9 90.1l16.9-12.3H257l-6.5-19.9-6.5 19.9h-20.8l16.9 12.3-6.5 19.8 16.9-12.3 16.9 12.3zM298.2 204.6l16.9-12.2h-20.9l-6.5-19.9-6.4 19.9h-20.9l16.9 12.2-6.5 19.9 16.9-12.3 16.9 12.3z"/><path d="m200.7 133.8 16.9-12.3h-20.9l-6.4-19.8-6.5 19.8h-20.9l16.9 12.3-6.4 19.9 16.9-12.3 16.9 12.3zM338.1 121.5h-20.9l-6.5-19.8-6.4 19.8h-20.9l16.9 12.3-6.5 19.9 16.9-12.3 16.9 12.3-6.4-19.9zM223.7 204.6l16.9-12.2h-20.9l-6.4-19.9-6.5 19.9h-20.9l16.9 12.2-6.4 19.9 16.9-12.3 16.9 12.3z"/></g></svg>'''


def icon(scale=1.0, radius=0):
    rays = "".join(
        '<path d="M256 300 {:.0f} {:.0f} {:.0f} {:.0f}z"/>'.format(*[v for a in (i, i + .5) for v in (256 + 620 * math.cos(a / 9 * math.tau / 1), 300 + 620 * math.sin(a / 9 * math.tau)) ])
        for i in range(9))
    dots = "".join(f'<circle cx="{x * 18 + (r % 2) * 9}" cy="{512 - r * 15}" r="{max(0, 7.4 - r * .72):.1f}"/>' for r in range(10) for x in range(30))
    x, y, w, h = 146, 50, 282, 188
    scene = f'''
  <g stroke="{INK}" stroke-linejoin="round" stroke-linecap="round">
    <path d="M136 38V500" stroke-width="27"/><path d="M136 38V500" stroke="#ffd98a" stroke-width="11"/>
    <circle cx="136" cy="36" r="14" fill="#ffc928" stroke-width="8"/>
    <rect x="{x}" y="{y}" width="{w}" height="{h}" fill="none" stroke-width="18"/>
  </g>
  {FLAG.format(x=x, y=y, w=w, h=h)}
  <g stroke="{INK}" stroke-width="11" stroke-linejoin="round" stroke-linecap="round">
    <path d="M190 800V560C190 480 236 440 300 440s118 44 118 120V800z" fill="#7a5645"/>
    <circle cx="197" cy="300" r="25" fill="#7a5645"/><circle cx="403" cy="300" r="25" fill="#7a5645"/>
    <path d="M300 258c78 0 130 44 134 106 4 66-58 106-134 106s-138-40-134-106c4-62 56-106 134-106z" fill="#8a6350"/>
  </g>
  <path d="M428 344c14 72-46 120-128 120-46 0-88-15-110-44 30 16 62 21 96 19 72-4 128-37 142-95z" fill="#694838"/>
  <path d="M300 356c30-26 100-16 104 32 3 44-50 69-104 69s-107-25-104-69c4-48 74-58 104-32z" fill="#f4e3c8"/>
  <g stroke="{INK}" stroke-width="10" stroke-linejoin="round" stroke-linecap="round">
    <path d="M252 408c14 14 34 14 48-1 14 15 34 15 48 1-4 32-22 47-48 47s-44-15-48-47z" fill="#ef3b2f"/>
    <path d="M286 413h28v14h-28z" fill="#fff" stroke-width="5"/>
    <path d="M300 385v20" fill="none"/>
    <path d="M206 392l-52-12M206 414l-50 8M394 392l52-12M394 414l50 8" fill="none" stroke-width="6"/>
  </g>
  <path d="M270 352c0-14 60-14 60 0 0 18-18 33-30 33s-30-15-30-33z" fill="{INK}"/><ellipse cx="289" cy="353" rx="9" ry="4.5" fill="#fff"/>
  <g fill="{INK}"><ellipse cx="241" cy="333" rx="20" ry="25"/><ellipse cx="359" cy="333" rx="20" ry="25"/></g>
  <g fill="#fff"><circle cx="248" cy="323" r="8"/><circle cx="366" cy="323" r="8"/></g>
  <g stroke="{INK}" stroke-width="10" stroke-linejoin="round" stroke-linecap="round">
    <path d="M210 520c-46-4-78-24-94-56" fill="none" stroke-width="62"/><path d="M210 520c-46-4-78-24-94-56" fill="none" stroke="#7a5645" stroke-width="42"/>
    <path d="M100 440c0-24 18-34 38-34s36 12 36 32-16 34-38 34-36-10-36-32z" fill="#8a6350"/><path d="M122 426l24-3M121 443l26-1M125 459l22 0" fill="none" stroke-width="6"/>
  </g>'''
    # keep everything inside a circle of 40% radius when the launcher crops the icon (maskable)
    t = f'translate(256 {256 + (1 - scale) * 10:.1f}) scale({scale}) translate(-264 -252)' if scale != 1 else ''
    clip = f'<clipPath id="c"><rect width="512" height="512" rx="{radius}"/></clipPath>'
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><title>Siam Ah!</title><defs>{clip}<linearGradient id="g" x2="0" y2="1"><stop stop-color="#12a9d6"/><stop offset="1" stop-color="#5fd0e0"/></linearGradient></defs>
<g clip-path="url(#c)"><rect width="512" height="512" fill="url(#g)"/><g fill="#fff" opacity=".2">{rays}</g><g fill="#ffc928">{dots}</g>
<g transform="{t}">{scene}</g></g></svg>'''


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    full, mask = icon(radius=112), icon(scale=.76)
    (OUT / "icon.svg").write_text(full)
    (ROOT / "design" / "icon-maskable.svg").write_text(mask)
    jobs = [("icon-192.png", full, 192), ("icon-512.png", full, 512), ("maskable-192.png", mask, 192), ("maskable-512.png", mask, 512), ("apple-touch-icon.png", icon(scale=.93), 180), ("favicon-48.png", full, 48)]
    with sync_playwright() as p:
        b = p.chromium.launch()
        for name, svg, size in jobs:
            g = b.new_page(viewport={"width": size, "height": size})
            g.set_content(f'<style>body{{margin:0}}svg{{display:block;width:{size}px;height:{size}px}}</style>{svg}')
            g.screenshot(path=str(OUT / name), omit_background=True)
            g.close()
        b.close()
