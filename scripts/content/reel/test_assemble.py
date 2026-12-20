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

    def test_caption_fade_only_on_mid_scene_changes(self):
        d = Path(tempfile.mkdtemp())
        a = make_img(d, "a.png")
        caps = [cap("질문", 0, 2.0), cap("첫 줄", 0.2, 1.0), cap("둘째 줄", 1.05, 2.0)]
        script = {"format": "F1", "fps": 30, "sfx": [], "scenes": [still(a, 2.0, caps)]}
        fc = assemble.build_ffmpeg_cmd({**script, "caption_fade": 0.2}, d, d / "w", d / "o.mp4")
        fc = fc[fc.index("-filter_complex") + 1]
        self.assertNotIn("[f0_0]", fc)  # 장면 내내 있는 자막(첫 화면)은 손대지 않는다
        self.assertIn("fade=t=in:st=0.200:d=0.2:alpha=1,fade=t=out:st=0.800:d=0.2:alpha=1[f0_1]", fc)
        self.assertIn("format=rgba,fade=t=in:st=1.050:d=0.2:alpha=1[f0_2]", fc)  # 장면 끝까지 가는 자막은 나가는 페이드 없음
        old = assemble.build_ffmpeg_cmd(script, d, d / "w", d / "o.mp4")
        self.assertNotIn("fade=t=", old[old.index("-filter_complex") + 1])  # 기본값은 예전 그대로
        sl = assemble.build_ffmpeg_cmd({**script, "caption_fade": 0.2, "caption_transition": "slide"}, d, d / "w", d / "o.mp4")
        sl = sl[sl.index("-filter_complex") + 1]
        self.assertIn("fade=t=in:st=0.850:d=0.2", sl)  # 앞 자막(0.8~1.0)이 지는 동안 미리 떠오른다
        self.assertIn("enable='between(t,0.850,2.0)'", sl)
        self.assertIn("clip((t-0.850)/0.2,0,1)", sl)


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

    def test_bg_stays_and_only_card_flips(self):
        d = Path(tempfile.mkdtemp())
        make_img(d, "room.png", (20, 120, 60))
        Image.new("RGB", (600, 900), (40, 30, 70)).save(d / "back.png")
        Image.new("RGB", (600, 900), (230, 200, 120)).save(d / "front.png")
        paths = assemble.render_flip_frames(d / "back.png", d / "front.png", 30, d / "work", 1, d / "room.png")
        first, last = Image.open(paths[0]).convert("RGB"), Image.open(paths[-1]).convert("RGB")
        # 가장자리는 배경 그대로, 가운데는 뒷면 → 앞면
        self.assertEqual(first.getpixel((10, 10)), (20, 120, 60))
        self.assertEqual(last.getpixel((10, 10)), (20, 120, 60))
        self.assertEqual(first.getpixel((540, assemble.CARD_CY)), (40, 30, 70))
        self.assertEqual(last.getpixel((540, assemble.CARD_CY)), (230, 200, 120))


class XfadeTest(unittest.TestCase):
    def test_scenes_overlap_and_total_shrinks(self):
        d = Path(tempfile.mkdtemp())
        a = make_img(d, "a.png")
        script = {"format": "F1", "fps": 30, "sfx": [], "xfade": 0.5,
                  "scenes": [still(a, 2.0), still(a, 3.0), still(a, 2.0)]}
        cmd = assemble.build_ffmpeg_cmd(script, d, d / "work", d / "out.mp4")
        graph = cmd[cmd.index("-filter_complex") + 1]
        self.assertIn("xfade=transition=fade:duration=0.5:offset=1.500", graph)
        self.assertIn("offset=4.000", graph)
        self.assertNotIn("concat=", graph)
        self.assertEqual(cmd[cmd.index("-t", cmd.index("-filter_complex")) + 1], "6.0")


class MusicTest(unittest.TestCase):
    def test_music_loops_trims_and_fades_to_video_length(self):
        d = Path(tempfile.mkdtemp())
        a = make_img(d, "a.png")
        (d / "bgm.mp3").write_bytes(b"x")
        script = {"format": "F1", "fps": 30, "sfx": [], "music": {"file": "bgm.mp3", "volume": 0.3, "fade_out": 2},
                  "scenes": [still(a, 4.0), still(a, 4.0)]}
        self.assertEqual(assemble.validate(script, d), [])
        cmd = assemble.build_ffmpeg_cmd(script, d, d / "work", d / "out.mp4")
        i = cmd.index(str(d / "bgm.mp3"))
        self.assertEqual(cmd[i - 3:i - 1], ["-stream_loop", "-1"])
        graph = cmd[cmd.index("-filter_complex") + 1]
        self.assertIn("atrim=start=0.0:duration=8.0", graph)
        self.assertIn("volume=0.3", graph)
        self.assertIn("afade=t=out:st=6.000:d=2.0", graph)
        self.assertIn("[bgm]", graph)

    def test_missing_music_file(self):
        d = Path(tempfile.mkdtemp())
        a = make_img(d, "a.png")
        e = assemble.validate({"scenes": [still(a)], "music": {"file": "nope.mp3"}}, d)
        self.assertTrue(any("music" in x for x in e), e)


if __name__ == "__main__":
    unittest.main()
