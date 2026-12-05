"""별콩이 릴스 조립 — 대본 JSON 하나 → 1080×1920 30fps mp4.

실행: python scripts/content/reel/assemble.py <대본.json> <출력.mp4>
대본 안 경로는 대본 파일 기준 상대 경로. 형식은 docs/superpowers/plans/2026-12-05-콘텐츠-마케팅.md Task 10.
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[3]
FONT_PATH = ROOT / "public" / "fonts" / "Cafe24Ssurround.otf"
BANNED_TS = ROOT / "lib" / "content" / "banned-phrases.ts"
W, H = 1080, 1920
BG = "0xF7F3EE"
PURPLE = (90, 62, 140, 255)
CREAM = (255, 248, 238, 238)
# 릴스·쇼츠 화면 위아래 버튼에 가리지 않는 자리
CAPTION_Y = {"top": "220", "middle": "(H-h)/2", "bottom": "H-h-380"}
MOTIONS = {"zoom-in", "zoom-out", "pan-left", "pan-right", "none"}


@lru_cache(maxsize=1)
def banned_phrases() -> list[str]:
    """금지 표현은 lib/content/banned-phrases.ts 한 곳에서만 관리한다."""
    ts = BANNED_TS.read_text(encoding="utf-8")
    block = re.search(r"BANNED_PHRASES[^=]*=\s*\[(.*?)\]", ts, re.S)
    if not block:
        raise RuntimeError("banned-phrases.ts 에서 BANNED_PHRASES 를 못 찾았어")
    return re.findall(r'"([^"]+)"', block.group(1))


@lru_cache(maxsize=8)
def _font(size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(FONT_PATH), size)


@lru_cache(maxsize=1)
def _notdef_mask() -> bytes:
    return bytes(_font(64).getmask(""))


def unsupported_chars(text: str) -> list[str]:
    """Cafe24 글꼴에 없는 글자(빈 글리프 또는 .notdef 네모로 그려지는 글자)."""
    bad = []
    for ch in dict.fromkeys(text):
        if ch.isspace():
            continue
        mask = _font(64).getmask(ch)
        if mask.getbbox() is None or bytes(mask) == _notdef_mask():
            bad.append(ch)
    return bad


def _scene_files(s: dict) -> list[str]:
    return [s[k] for k in ("image", "video", "back", "front") if k in s]


def validate(script: dict, base_dir: Path) -> list[str]:
    errs: list[str] = []
    scenes = script.get("scenes") or []
    if not scenes:
        errs.append("scenes 가 비었어")
    for i, s in enumerate(scenes):
        where = f"scenes[{i}]"
        if s.get("type") not in ("still", "clip", "flip"):
            errs.append(f"{where}: type 은 still·clip·flip 중 하나")
            continue
        dur = s.get("dur", 0)
        if not dur or dur <= 0:
            errs.append(f"{where}: dur 는 0보다 커야 해")
        if s["type"] == "still" and s.get("motion", "none") not in MOTIONS:
            errs.append(f"{where}: motion 은 {sorted(MOTIONS)} 중 하나")
        for f in _scene_files(s):
            if not (base_dir / f).is_file():
                errs.append(f"{where}: 파일 없음 {f}")
        for j, c in enumerate(s.get("captions") or []):
            cw = f"{where}.captions[{j}]"
            if not (0 <= c.get("from", -1) < c.get("to", -1) <= dur):
                errs.append(f"{cw}: 0 ≤ from < to ≤ dur 여야 해")
            if c.get("pos") not in CAPTION_Y:
                errs.append(f"{cw}: pos 는 top·middle·bottom 중 하나")
            text = c.get("text", "")
            bad = unsupported_chars(text)
            if bad:
                errs.append(f"{cw}: Cafe24 글꼴에 없는 글자 {''.join(bad)}")
            hit = [p for p in banned_phrases() if p in text]
            if hit:
                errs.append(f"{cw}: 금지 표현 {', '.join(hit)}")
    for k, sfx in enumerate(script.get("sfx") or []):
        if not (base_dir / sfx["file"]).is_file():
            errs.append(f"sfx[{k}]: 파일 없음 {sfx['file']}")
    return errs


def render_caption_png(text: str, size: int, out: Path) -> Path:
    """크림 바탕 둥근 상자 + 보라 글자, 투명 PNG."""
    font = _font(size)
    lines = text.split("\n")
    pad_x, pad_y, gap = int(size * 0.7), int(size * 0.45), int(size * 0.25)
    boxes = [font.getbbox(line) for line in lines]
    tw = max(b[2] - b[0] for b in boxes)
    lh = max(b[3] - b[1] for b in boxes)
    w = min(W - 80, tw + pad_x * 2)
    h = lh * len(lines) + gap * (len(lines) - 1) + pad_y * 2
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((0, 0, w - 1, h - 1), radius=int(size * 0.55), fill=CREAM)
    y = pad_y
    for line, b in zip(lines, boxes):
        d.text(((w - (b[2] - b[0])) / 2 - b[0], y - b[1]), line, font=font, fill=PURPLE)
        y += lh + gap
    out.parent.mkdir(parents=True, exist_ok=True)
    img.save(out)
    return out


def caption_path(workdir: Path, i: int, j: int) -> Path:
    return workdir / f"cap_{i}_{j}.png"


def flip_pattern(workdir: Path, i: int) -> Path:
    return workdir / f"flip_{i}_%03d.png"


def _cover_img(path: Path) -> Image.Image:
    im = Image.open(path).convert("RGB")
    s = max(W / im.width, H / im.height)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x, y = (im.width - W) // 2, (im.height - H) // 2
    return im.crop((x, y, x + W, y + H))


def render_flip_frames(back: Path, front: Path, frames: int, workdir: Path, i: int) -> list[Path]:
    """카드 뒤집기 — 앞 절반은 뒷면이 cos 로 좁아지고, 뒤 절반은 앞면이 넓어진다."""
    import math

    b, f = _cover_img(back), _cover_img(front)
    workdir.mkdir(parents=True, exist_ok=True)
    bg = tuple(int(BG[2:][k:k + 2], 16) for k in (0, 2, 4))
    paths = []
    for k in range(frames):
        p = k / max(1, frames - 1)
        face, scale = (b, math.cos(math.pi * p)) if p < 0.5 else (f, -math.cos(math.pi * p))
        w = max(2, round(W * scale))
        canvas = Image.new("RGB", (W, H), bg)
        canvas.paste(face.resize((w, H), Image.LANCZOS), ((W - w) // 2, 0))
        out = workdir / f"flip_{i}_{k + 1:03d}.png"
        canvas.save(out)
        paths.append(out)
    return paths


def _cover() -> str:
    return f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},setsar=1"


def _zoompan(motion: str, frames: int, fps: int) -> str:
    zx, cy = "iw/2-(iw/zoom/2)", "ih/2-(ih/zoom/2)"
    z, x = {
        "zoom-in": (f"1+0.10*on/{frames}", zx),
        "zoom-out": (f"1.10-0.10*on/{frames}", zx),
        "pan-left": ("1.10", f"(iw-iw/zoom)*(1-on/{frames})"),
        "pan-right": ("1.10", f"(iw-iw/zoom)*on/{frames}"),
        "none": ("1", zx),
    }[motion]
    # 2배로 키운 뒤 zoompan — 작은 배율 움직임의 떨림을 줄인다
    return (f"scale={W*2}:{H*2}:force_original_aspect_ratio=increase,crop={W*2}:{H*2},"
            f"zoompan=z='{z}':x='{x}':y='{cy}':d={frames}:s={W}x{H}:fps={fps},setsar=1")


def build_ffmpeg_cmd(script: dict, base_dir: Path, workdir: Path, out: Path) -> list[str]:
    """순수 함수 — 자막 PNG 경로는 caption_path 규칙을 따른다(만드는 건 main)."""
    fps = int(script.get("fps", 30))
    args: list[str] = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error"]
    filters: list[str] = []
    n_in = 0

    def add_input(*a: str) -> int:
        nonlocal n_in
        args.extend(a)
        n_in += 1
        return n_in - 1

    labels = []
    for i, s in enumerate(script["scenes"]):
        dur = float(s["dur"])
        frames = max(1, round(dur * fps))
        if s["type"] == "still":
            k = add_input("-i", str(base_dir / s["image"]))
            filters.append(f"[{k}:v]{_zoompan(s.get('motion', 'none'), frames, fps)}[b{i}]")
        elif s["type"] == "clip":
            k = add_input("-ss", str(s.get("trim", 0)), "-t", f"{dur}", "-i", str(base_dir / s["video"]))
            filters.append(f"[{k}:v]{_cover()},fps={fps},trim=duration={dur},setpts=PTS-STARTPTS[b{i}]")
        else:  # flip — 프레임은 main 이 render_flip_frames 로 미리 그린다(ffmpeg scale 의 프레임별 크기 변경이 먹지 않음)
            k = add_input("-framerate", str(fps), "-i", str(flip_pattern(workdir, i)))
            filters.append(f"[{k}:v]{_cover()},fps={fps},trim=duration={dur},setpts=PTS-STARTPTS[b{i}]")
        cur = f"b{i}"
        for j, c in enumerate(s.get("captions") or []):
            k = add_input("-i", str(caption_path(workdir, i, j)))
            nxt = f"c{i}_{j}"
            filters.append(
                f"[{cur}][{k}:v]overlay=x=(W-w)/2:y={CAPTION_Y[c['pos']]}:"
                f"enable='between(t,{c['from']},{c['to']})'[{nxt}]"
            )
            cur = nxt
        labels.append(f"[{cur}]")

    total = sum(float(s["dur"]) for s in script["scenes"])
    filters.append(f"{''.join(labels)}concat=n={len(labels)}:v=1:a=0,format=yuv420p[vout]")

    k_sil = add_input("-f", "lavfi", "-t", f"{total}", "-i", "anullsrc=r=44100:cl=stereo")
    amix_in = [f"[{k_sil}:a]"]
    for m, sfx in enumerate(script.get("sfx") or []):
        k = add_input("-i", str(base_dir / sfx["file"]))
        ms = int(float(sfx["at"]) * 1000)
        filters.append(f"[{k}:a]adelay={ms}|{ms}[s{m}]")
        amix_in.append(f"[s{m}]")
    filters.append(f"{''.join(amix_in)}amix=inputs={len(amix_in)}:normalize=0,atrim=duration={total}[aout]")

    args += [
        "-filter_complex", ";".join(filters),
        "-map", "[vout]", "-map", "[aout]",
        "-r", str(fps), "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart",
        "-t", f"{total}",
        str(out),
    ]
    return args


def main(script_path: str, out_path: str) -> int:
    sp = Path(script_path).resolve()
    base = sp.parent
    script = json.loads(sp.read_text(encoding="utf-8"))
    errs = validate(script, base)
    if errs:
        print("대본 오류:\n- " + "\n- ".join(errs), file=sys.stderr)
        return 2
    out = Path(out_path).resolve()
    workdir = out.parent / f".{out.stem}-work"
    fps = int(script.get("fps", 30))
    for i, s in enumerate(script["scenes"]):
        if s["type"] == "flip":
            render_flip_frames(base / s["back"], base / s["front"], max(1, round(float(s["dur"]) * fps)), workdir, i)
        for j, c in enumerate(s.get("captions") or []):
            render_caption_png(c["text"], int(c.get("size", 64)), caption_path(workdir, i, j))
    subprocess.run(build_ffmpeg_cmd(script, base, workdir, out), check=True)
    print(f"완성: {out}")
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 3:
        print("사용: python assemble.py <대본.json> <출력.mp4>", file=sys.stderr)
        sys.exit(1)
    sys.exit(main(sys.argv[1], sys.argv[2]))
