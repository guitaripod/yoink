#!/usr/bin/env python3
"""Regenerate the README screenshots from the real extension UI.

Each image is a headless-Chromium render of the actual `content.css`,
`popup.css` and `setup.css` (icons are pulled straight from `content.js`), so
the visuals always match what ships. Requires a Chromium/Chrome binary and
ImageMagick; `optipng` is used if present.

    python3 assets/render.py
"""

import glob
import html
import os
import re
import shutil
import subprocess

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(REPO, "assets")
WORK = "/tmp/yoink-gallery"
FONT = ('font-family:"Roboto","Segoe UI",system-ui,-apple-system,sans-serif;'
        "-webkit-font-smoothing:antialiased;")
TOAST_RESET = (".yoink-toast{position:static!important;transform:none!important;"
               "opacity:1!important;}")


def find_chrome():
    """Locate a usable Chromium/Chrome binary, preferring the Playwright cache."""
    for name in ("chromium", "chromium-browser", "google-chrome", "google-chrome-stable"):
        found = shutil.which(name)
        if found:
            return found
    cache = os.path.expanduser("~/.cache/ms-playwright")
    hits = sorted(glob.glob(f"{cache}/chromium-*/chrome-linux*/chrome"))
    if hits:
        return hits[-1]
    raise SystemExit("No Chromium/Chrome binary found; install one to render screenshots.")


def load_icons():
    """Return the toolbar icon SVGs parsed from content.js."""
    src = open(os.path.join(REPO, "content.js")).read()
    block = src[src.index("const ICONS"):src.index("const ACTIONS")]
    return dict(re.findall(r"(\w+):\s*'(<svg.*?</svg>)'", block, re.DOTALL))


ICONS = load_icons()
CONTENT_CSS = f"file://{REPO}/content.css"


def page(body, css=CONTENT_CSS, extra_style=""):
    """Wrap markup in an html shell that force-enables the toolbar classes."""
    return (f'<!doctype html><html class="yoink-enabled yoink-ytdlp-on">'
            f'<head><meta charset="utf-8"><link rel="stylesheet" href="{css}">'
            f"<style>html,body{{margin:0;{FONT}}}{extra_style}</style></head>"
            f"<body>{body}</body></html>")


def button(icon, opt=False, extra=""):
    cls = "yoink-act yoink-act--opt" if opt else "yoink-act"
    return (f'<button class="{cls}{extra}" data-icon="{icon}">'
            f'<span class="yoink-ic">{ICONS[icon]}</span></button>')


TOOLBAR_BUTTONS = "".join([
    button("download"), button("copy"), button("link"), button("open"),
    button("ytdlp", opt=True),
])


def write_toolbar():
    style = """
.thumb{width:520px;height:293px;position:relative;overflow:hidden;border-radius:14px;
 background:linear-gradient(135deg,#20134e,#7b2d8e 45%,#f0653f 100%);}
.thumb::after{content:"";position:absolute;inset:0;
 background:radial-gradient(120% 120% at 80% 90%,transparent 40%,rgba(0,0,0,.45));}
.thumb .yoink-bar{top:8px;left:8px;transform:none!important;}
.badge{position:absolute;right:10px;bottom:8px;z-index:5;color:#fff;
 background:rgba(0,0,0,.75);border-radius:4px;padding:2px 5px;font:600 12px system-ui;}
body{background:#0f0f0f;padding:26px;}
"""
    body = (f'<div class="thumb"><div class="yoink-bar" role="group" data-show="1">{TOOLBAR_BUTTONS}</div>'
            f'<span class="badge">12:34</span></div>')
    return page(body, extra_style=style)


def write_states():
    style = """
body{background:#0f0f0f;padding:26px;}
.row{display:flex;gap:18px;}
.fig{margin:0;text-align:center;}
.tile{width:96px;height:70px;border-radius:12px;position:relative;overflow:hidden;
 background:linear-gradient(135deg,#20134e,#7b2d8e 60%,#f0653f);}
.tile .yoink-bar{top:50%;left:50%;transform:translate(-50%,-50%)!important;}
figcaption{margin-top:12px;color:#f1f1f1;font:500 13px/1.2 system-ui;}
.demo-load .yoink-ic{opacity:.45;animation:none!important;}
"""

    def tile(icon, extra, label):
        return (f'<figure class="fig"><div class="tile"><div class="yoink-bar" role="group" data-show="1">'
                f'{button(icon, extra=extra)}</div></div><figcaption>{label}</figcaption></figure>')

    body = ('<div class="row">'
            + tile("download", "", "Ready")
            + tile("download", " demo-load", "Working")
            + tile("check", '" data-flash="saved', "Saved")
            + tile("error", '" data-flash="error', "Failed")
            + "</div>")
    return page(body, extra_style=style)


def write_progress():
    style = (f"body{{background:#0f0f0f;padding:30px;}}"
             ".stack{display:flex;flex-direction:column;gap:18px;align-items:flex-start;}"
             f"{TOAST_RESET}")

    def bar(sub, percent):
        return (
            '<div class="yoink-toast" role="status" data-kind="info" data-mode="progress" data-show="1">'
            f'<span class="yoink-toast__ic">{ICONS["ytdlp"]}</span>'
            '<span class="yoink-toast__col">'
            '<span class="yoink-toast__title">Rick Astley - Never Gonna Give You Up (Official Video) (4K Remaster)</span>'
            f'<span class="yoink-toast__sub">{sub}</span></span>'
            f'<button class="yoink-toast__close">{ICONS["error"]}</button>'
            f'<span class="yoink-toast__bar"><span class="yoink-toast__fill" style="width:{percent}%"></span></span>'
            "</div>")

    body = ('<div class="stack">'
            + bar("62% · of 96.4MiB · 8.1MiB/s · ETA 00:07", 62)
            + bar("Making it X-ready — 74%", 74)
            + "</div>")
    return page(body, extra_style=style)


def write_toasts():
    style = (f"body{{background:#0f0f0f;padding:30px;}}"
             ".stack{display:flex;flex-direction:column;gap:16px;align-items:flex-start;}"
             f"{TOAST_RESET}")

    def notice(kind, icon, msg, action):
        return (f'<div class="yoink-toast" data-kind="{kind}" data-mode="notice" data-show="1">'
                f'<span class="yoink-toast__ic">{ICONS[icon]}</span>'
                f'<span class="yoink-toast__msg">{html.escape(msg)}</span>'
                f'<button class="yoink-toast__act">{action}</button>'
                f'<button class="yoink-toast__close">{ICONS["error"]}</button></div>')

    body = ('<div class="stack">'
            + notice("success", "check", "Saved 1080p · X-ready — Rick Astley - Never Gonna Give You Up [dQw4w9WgXcQ].mp4", "Show in folder")
            + notice("warn", "info", "The yt-dlp helper isn't set up yet.", "Set it up")
            + "</div>")
    return page(body, extra_style=style)


def write_grid():
    grads = [
        "linear-gradient(135deg,#20134e,#7b2d8e 60%,#f0653f)",
        "linear-gradient(135deg,#0b486b,#3b8686 60%,#79bd9a)",
        "linear-gradient(135deg,#2c3e50,#4ca1af)",
        "linear-gradient(135deg,#42275a,#734b6d)",
        "linear-gradient(160deg,#8e0e00,#1f1c18 75%)",
        "linear-gradient(135deg,#1a2980,#26d0ce)",
    ]
    metas = [
        ("Lo-fi beats to relax and study to", "LoFi Girl · 2.4M views", "10:24"),
        ("Building a Rust CLI from scratch", "Devlog · 184K views", "23:07"),
        ("Italian Deep House Mix 2026", "Sunset Sessions · 903K views", "1:02:11"),
        ("How native messaging actually works", "Byte Sized · 57K views", "8:45"),
        ("4K Drone — Norwegian Fjords", "Aerial · 1.1M views", "4:19"),
        ("The best keyboard you can buy", "Keebs · 421K views", "15:52"),
    ]
    style = """
body{background:#0f0f0f;padding:30px;}
.grid{display:grid;grid-template-columns:repeat(3,300px);gap:26px 20px;}
.card .thumb{width:300px;height:169px;border-radius:12px;position:relative;overflow:hidden;}
.card .thumb::after{content:"";position:absolute;inset:0;background:radial-gradient(120% 120% at 80% 95%,transparent 45%,rgba(0,0,0,.4));}
.badge{position:absolute;right:8px;bottom:6px;z-index:5;color:#fff;background:rgba(0,0,0,.78);border-radius:4px;padding:1px 5px;font:600 12px system-ui;}
.card .yoink-bar{top:8px;left:8px;transform:none!important;}
.meta{margin-top:10px;}
.title{color:#f1f1f1;font:500 15px/1.3 system-ui;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;width:300px;}
.sub{color:#aaa;font:400 13px/1.4 system-ui;margin-top:3px;}
"""
    cards = ""
    for grad, (title, sub, dur) in zip(grads, metas):
        cards += (f'<div class="card"><div class="thumb" style="background:{grad}">'
                  f'<div class="yoink-bar" role="group" data-show="1">{TOOLBAR_BUTTONS}</div>'
                  f'<span class="badge">{dur}</span></div>'
                  f'<div class="meta"><div class="title">{html.escape(title)}</div>'
                  f'<div class="sub">{html.escape(sub)}</div></div></div>')
    return page(f'<div class="grid">{cards}</div>', extra_style=style)


def write_demo(source, css_href, script):
    """Return a page's real markup with its script swapped for a demo-state one."""
    doc = open(os.path.join(REPO, source)).read()
    doc = doc.replace(f'href="{css_href}"', f'href="file://{REPO}/{css_href}"')
    return re.sub(r"<script src=\"[^\"]+\"></script>", script, doc)


POPUP_DEMO = """<script>
document.getElementById('enabled').checked=true;
document.getElementById('askLocation').checked=true;
document.getElementById('ytdlp').checked=true;
document.getElementById('resolution').value='auto';
document.getElementById('quality').value='1080';
document.querySelector('.panel').removeAttribute('data-off');
document.querySelectorAll('.segmented__opt').forEach(o=>{o.setAttribute('role','radio');o.setAttribute('aria-checked',String(o.dataset.value==='hover'));});
var c=document.getElementById('ytdlpCard');c.hidden=false;c.dataset.state='ready';
document.getElementById('ytdlpStatus').textContent='yt-dlp 2026.07.14 ready';
document.getElementById('ytdlpSetup').textContent='Re-check';
document.getElementById('ytdlpQualityRow').hidden=false;
document.getElementById('xReady').checked=true;
document.getElementById('xReadyRow').hidden=false;
document.getElementById('clipDirRow').hidden=false;
document.getElementById('clipDir').value='~/Clips';
document.querySelector('.foot').innerHTML="You'll choose the location for each save";
</script>"""

SETUP_DEMO = """<script>
function sel(os){document.querySelectorAll('.os__tab').forEach(t=>t.setAttribute('aria-selected',String(t.dataset.os===os)));document.querySelectorAll('.cmd[data-os]').forEach(c=>c.hidden=c.dataset.os!==os);}
sel('linux');
var st=document.getElementById('status');st.dataset.state='ready';
document.getElementById('statusLabel').textContent='Ready to go';
document.getElementById('statusDetail').textContent='yt-dlp 2026.07.14 detected. The Download video button is live.';
function badge(id,state,label){var li=document.getElementById(id);li.dataset.state=state;var b=li.querySelector('[data-badge]');b.dataset.state=state;b.textContent=label;}
badge('step-ytdlp','done','Installed');
document.getElementById('ytdlpNote').innerHTML='Detected on your system (yt-dlp 2026.07.14) — <strong>skip this step</strong>.';
badge('step-register','done','Registered');
badge('step-restart','done','Done');
badge('step-done','done','Ready');
document.getElementById('recheck').textContent='Re-check';
</script>"""

def write_watch():
    style = """
body{background:#0f0f0f;padding:24px;}
.player{width:760px;height:428px;border-radius:12px;position:relative;overflow:hidden;
 background:linear-gradient(135deg,#0b1d2a,#1d4b5f 55%,#c47a4a);}
.player::after{content:"";position:absolute;inset:0;
 background:radial-gradient(120% 120% at 70% 80%,transparent 40%,rgba(0,0,0,.5));}
.titleRow{display:flex;align-items:center;gap:12px;margin-top:14px;width:760px;}
.title{color:#f1f1f1;font:600 20px/1.3 system-ui;}
.row{display:flex;align-items:center;justify-content:space-between;margin-top:14px;width:760px;}
.owner{display:flex;align-items:center;gap:12px;}
.avatar{width:40px;height:40px;border-radius:50%;background:linear-gradient(135deg,#7b2d8e,#f0653f);}
.name{color:#f1f1f1;font:600 15px system-ui;}
.sub{color:#aaa;font:400 12.5px system-ui;margin-top:2px;}
.actions{display:flex;align-items:center;gap:8px;}
.chip{height:36px;border-radius:999px;background:rgba(255,255,255,.12);color:#f1f1f1;
      display:flex;align-items:center;padding:0 14px;font:600 13px system-ui;}
.titleRow .yoink-bar{position:static;top:auto;left:auto;transform:none!important;flex:none;}
"""
    chips = "".join(f'<div class="chip">{c}</div>' for c in ("&#128077; 71K", "Share", "Save", "&#8943;"))
    body = ('<div class="player"></div>'
            '<div class="titleRow"><div class="title">Lo-fi beats to relax and study to</div>'
            f'<div class="yoink-bar" role="group" data-show="1">{TOOLBAR_BUTTONS}</div></div>'
            '<div class="row">'
            '<div class="owner"><div class="avatar"></div><div><div class="name">LoFi Girl</div>'
            '<div class="sub">15.8M subscribers</div></div></div>'
            f'<div class="actions">{chips}</div>'
            '</div>')
    return page(body, extra_style=style)


JOBS = [
    ("toolbar", write_toolbar, 572, 345, False),
    ("watch", write_watch, 860, 620, True),
    ("states", write_states, 520, 150, True),
    ("progress", write_progress, 600, 240, True),
    ("toasts", write_toasts, 640, 200, True),
    ("grid", write_grid, 1020, 620, True),
    ("popup", lambda: write_demo("popup.html", "popup.css", POPUP_DEMO), 420, 900, True),
    ("setup", lambda: write_demo("setup.html", "setup.css", SETUP_DEMO), 760, 1400, True),
]


def main():
    chrome = find_chrome()
    os.makedirs(WORK, exist_ok=True)
    for name, builder, width, height, trim in JOBS:
        source = os.path.join(WORK, f"{name}.html")
        raw = os.path.join(WORK, f"{name}.raw.png")
        dst = os.path.join(OUT, f"{name}.png")
        open(source, "w").write(builder())
        bg = "00000000" if trim else "0f0f0fff"
        subprocess.run([chrome, "--headless=new", "--disable-gpu", "--no-sandbox",
                        "--hide-scrollbars", "--force-device-scale-factor=2",
                        f"--window-size={width},{height}", f"--default-background-color={bg}",
                        f"--screenshot={raw}", f"file://{source}"], check=True, capture_output=True)
        if trim:
            subprocess.run(["magick", raw, "-background", "#0f0f0f", "-flatten", "-trim", "+repage",
                            "-bordercolor", "#0f0f0f", "-border", "28x28", dst], check=True, capture_output=True)
        else:
            subprocess.run(["magick", raw, dst], check=True, capture_output=True)
        if shutil.which("optipng"):
            subprocess.run(["optipng", "-quiet", "-o2", dst], capture_output=True)
        print(f"  {name}.png")
    print("done")


if __name__ == "__main__":
    main()
