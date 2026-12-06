import re
import tempfile
import unittest
from pathlib import Path

from PIL import Image

import assemble

ROOT = Path(__file__).resolve().parents[3]


def make_img(d: Path, name: str, color=(120, 90, 160)) -> str:
    Image.new("RGB", (1080, 1920), color).save(d / name)
    return name


def still(img: str, dur=2.0, captions=None):
    return {"type": "still", "image": img, "dur": dur, "motion": "zoom-in", "captions": captions or []}


def cap(text, f=0.0, t=1.0):
    return {"text": text, "from": f, "to": t, "pos": "bottom", "size": 64}


class ValidateTest(unittest.TestCase):
    def setUp(self):
        self.d = Path(tempfile.mkdtemp())
        self.img = make_img(self.d, "a.png")

    def errs(self, scenes):
        return assemble.validate({"format": "F1", "fps": 30, "scenes": scenes, "sfx": []}, self.d)

    def test_ok(self):
        self.assertEqual(self.errs([still(self.img, captions=[cap("셋 중 하나만 골라")])]), [])

    def test_cafe24_missing_glyph(self):
        e = self.errs([still(self.img, captions=[cap("멈추고—골라")])])
        self.assertTrue(any("Cafe24" in x for x in e), e)

    def test_banned_phrase(self):
        e = self.errs([still(self.img, captions=[cap("100% 맞아")])])
        self.assertTrue(any("금지 표현" in x for x in e), e)

    def test_caption_time_order(self):
        e = self.errs([still(self.img, captions=[cap("골라", 3, 2)])])
        self.assertTrue(e)

    def test_missing_file(self):
        self.assertTrue(self.errs([still("nope.png")]))


class BannedListTest(unittest.TestCase):
    def test_same_as_ts(self):
        ts = (ROOT / "lib/content/banned-phrases.ts").read_text(encoding="utf-8")
        block = re.search(r"BANNED_PHRASES[^=]*=\s*\[(.*?)\]", ts, re.S).group(1)
        self.assertEqual(assemble.banned_phrases(), re.findall(r'"([^"]+)"', block))
        self.assertIn("100%", assemble.banned_phrases())


class CmdTest(unittest.TestCase):
    def test_size_and_output_last(self):
        d = Path(tempfile.mkdtemp())
        a, b = make_img(d, "a.png"), make_img(d, "b.png")
        script = {"format": "F1", "fps": 30, "sfx": [], "scenes": [
            still(a, 2.0, [cap("하나", 0, 1)]),
            {"type": "flip", "back": a, "front": b, "dur": 1.0, "captions": []},
        ]}
        out = d / "out.mp4"
        cmd = assemble.build_ffmpeg_cmd(script, d, d / "work", out)
        joined = " ".join(cmd)
        self.assertIn("1080", joined)
        self.assertIn("1920", joined)
        self.assertEqual(cmd[-1], str(out))


class FlipFramesTest(unittest.TestCase):
    def test_back_narrows_then_front_widens(self):
        d = Path(tempfile.mkdtemp())
        make_img(d, "back.png", (40, 30, 70))
        make_img(d, "front.png", (230, 200, 120))
        paths = assemble.render_flip_frames(d / "back.png", d / "front.png", 30, d / "work", 1)
        self.assertEqual(len(paths), 30)

        def width_and_color(p):
            im = Image.open(p).convert("RGB")
            row = [im.getpixel((x, 960)) for x in range(im.width)]
            bg = (247, 243, 238)
            n = sum(1 for c in row if sum(abs(a - b) for a, b in zip(c, bg)) > 30)
            return n, row[540]

        w0, c0 = width_and_color(paths[0])
        wm, _ = width_and_color(paths[14])
        wl, cl = width_and_color(paths[-1])
        self.assertEqual((w0, c0), (1080, (40, 30, 70)))
        self.assertLess(wm, 200)
        self.assertEqual((wl, cl), (1080, (230, 200, 120)))


if __name__ == "__main__":
    unittest.main()
