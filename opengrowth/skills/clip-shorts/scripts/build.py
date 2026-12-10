#!/usr/bin/env python3
"""Turn an edit plan into HyperFrames compositions.

  python3 build.py edit.json <project-dir>

edit.json:
{
  "source": "talk.mp4",               required
  "transcript": "transcript.json",    word list [{"text","start","end"}], source time
  "format": "portrait",               portrait | landscape | square
  "videos": [{                        one composition per item
    "name": "clip-1",                 letters, digits, - and _
    "keep": [[12.4, 30.1]],           seconds of the source, in playing order
    "focus_x": 50,                    0 left .. 100 right, what the crop keeps
    "zoom": 1.0,                      1.0 to 1.5
    "hook": "Text on screen",         optional
    "hook_seconds": 3,
    "hook_position": "top",           top | middle
    "captions": true,
    "accent": "#FFD60A",
    "titles": [{"text": "Step 1", "start": 4, "end": 7}]   output time
  }]
}
Writes <project-dir>/<name>.html per video. Render one with:
  npx hyperframes render <project-dir> -c <name>.html -o out/<name>.mp4
"""
import html, json, os, re, shutil, subprocess, sys

SIZES = {"portrait": (1080, 1920), "landscape": (1920, 1080), "square": (1080, 1080)}


def die(msg):
    sys.exit("build.py: " + msg)


def duration(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                        "-of", "csv=p=0", path], capture_output=True, text=True)
    if r.returncode:
        die(f"cannot read {path}: {r.stderr.strip()}")
    return float(r.stdout)


def captions(words, keep, size=4):
    """Caption groups in output time, for the words inside the kept parts."""
    out, offset = [], 0.0
    for a, b in keep:
        group = []
        def flush():
            if group:
                out.append([" ".join(w["text"].strip() for w in group),
                            max(group[0]["start"], a) - a + offset,
                            min(group[-1]["end"], b) - a + offset])
                group.clear()
        for w in words:
            if not a <= (w["start"] + w["end"]) / 2 < b:
                continue
            if group and w["start"] - group[-1]["end"] > 0.6:
                flush()
            group.append(w)
            if len(group) == size or re.search(r"[.!?,;:]$", w["text"].strip()):
                flush()
        flush()
        offset += b - a
    # Hold each group until the next one when the gap is short, and never overlap.
    for i, c in enumerate(out):
        nxt = out[i + 1][1] if i + 1 < len(out) else offset
        c[2] = nxt if nxt - c[2] < 0.4 else c[2]
        c[2] = max(min(c[2], nxt), c[1] + 0.05)
    return out


def main():
    if len(sys.argv) != 3:
        die("usage: build.py edit.json <project-dir>")
    plan_path, proj = sys.argv[1:]
    plan = json.load(open(plan_path))
    base = os.path.dirname(os.path.abspath(plan_path))
    src = os.path.join(base, plan["source"])
    total = duration(src)
    fmt = plan.get("format", "portrait")
    if fmt not in SIZES:
        die(f"format must be one of {', '.join(SIZES)}")
    W, H = SIZES[fmt]
    words = []
    if plan.get("transcript"):
        words = json.load(open(os.path.join(base, plan["transcript"])))
    os.makedirs(proj, exist_ok=True)
    media = "source" + os.path.splitext(src)[1].lower()
    dst = os.path.join(proj, media)
    if os.path.lexists(dst):
        os.remove(dst)
    try:
        os.link(src, dst)
    except OSError:
        shutil.copy2(src, dst)

    seen = set()
    for v in plan["videos"]:
        name = v["name"]
        if not re.fullmatch(r"[A-Za-z0-9_-]+", name) or name in seen:
            die(f"bad or repeated name: {name!r}")
        seen.add(name)
        keep = [(float(a), float(b)) for a, b in v["keep"]]
        for a, b in keep:
            if not 0 <= a < b <= total + 0.05:
                die(f"{name}: part {a}-{b} is outside the source (0-{total:.2f})")
        length = sum(b - a for a, b in keep)
        accent = v.get("accent", "#FFD60A")
        if not re.fullmatch(r"#[0-9A-Fa-f]{6}", accent):
            die(f"{name}: accent must look like #FFD60A")
        fx, zoom = float(v.get("focus_x", 50)), float(v.get("zoom", 1))
        if not (0 <= fx <= 100 and 1 <= zoom <= 1.5):
            die(f"{name}: focus_x is 0-100 and zoom is 1-1.5")
        body, t = [], 0.0
        for i, (a, b) in enumerate(keep):
            body.append(
                f'<video id="part-{i}" class="clip" src="{media}" playsinline data-has-audio="true" '
                f'data-start="{t:.3f}" data-duration="{b - a:.3f}" data-media-start="{a:.3f}" '
                f'data-track-index="0"></video>')
            t += b - a

        def text(id_, cls, s, start, end, track):
            end = min(end, length)
            if not s or end - start < 0.04:
                return
            body.append(f'<div id="{id_}" class="clip {cls}" data-start="{start:.3f}" '
                        f'data-duration="{end - start:.3f}" data-track-index="{track}">'
                        f'<span>{html.escape(s)}</span></div>')

        text("hook", "hook " + ("middle" if v.get("hook_position") == "middle" else "top"),
             v.get("hook", ""), 0, float(v.get("hook_seconds", 3)), 2)
        for i, x in enumerate(v.get("titles", [])):
            text(f"title-{i}", "hook top", x["text"], float(x["start"]), float(x["end"]), 3)
        if v.get("captions", True) and words:
            for i, (s, a, b) in enumerate(captions(words, keep)):
                text(f"cap-{i}", "cap", s, a, b, 1)

        # Portrait keeps text out of the areas the Instagram and TikTok buttons cover.
        pad = "0 130px 0 70px" if fmt == "portrait" else "0 8%"
        hook_top = 270 if fmt == "portrait" else round(H * 0.08)
        cap_bottom = 420 if fmt == "portrait" else round(H * 0.08)
        page = f"""<!doctype html>
<html lang="en" data-resolution="{fmt}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width={W}, height={H}" />
<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
<style>
* {{ margin: 0; padding: 0; box-sizing: border-box; }}
html, body {{ width: {W}px; height: {H}px; overflow: hidden; background: #000; font-family: "Inter", sans-serif; }}
#root {{ position: relative; width: {W}px; height: {H}px; overflow: hidden; }}
video {{ position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: {fx}% 50%; transform: scale({zoom}); transform-origin: {fx}% 40%; }}
.hook, .cap {{ position: absolute; left: 0; width: 100%; padding: {pad}; text-align: center; z-index: 2; }}
.hook span {{ display: inline; padding: 6px 22px; font-size: 68px; line-height: 1.45; font-weight: 800; color: #111; background: {accent}; border-radius: 14px; -webkit-box-decoration-break: clone; box-decoration-break: clone; }}
.hook.top {{ top: {hook_top}px; }}
.hook.middle {{ top: 42%; }}
.cap {{ bottom: {cap_bottom}px; }}
.cap span {{ font-size: 64px; line-height: 1.2; font-weight: 800; color: #fff; text-shadow: 0 0 10px rgba(0,0,0,.9), 0 4px 14px rgba(0,0,0,.8); }}
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="{length:.3f}" data-width="{W}" data-height="{H}">
{chr(10).join(body)}
</div>
<script>
window.__timelines = window.__timelines || {{}};
window.__timelines["main"] = gsap.timeline({{ paused: true }});
</script>
</body>
</html>
"""
        with open(os.path.join(proj, name + ".html"), "w") as f:
            f.write(page)
        print(f"{name}.html  {length:.1f}s  {len(keep)} part(s)")


main()
