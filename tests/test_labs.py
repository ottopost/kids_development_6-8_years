"""Automated verification for standalone beta lab (Fair Test Lab).

Spatial Lab has been promoted into the main Logic Lab app (see test_home_app.py).
"""

from __future__ import annotations

import functools
import http.server
import json
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import unittest
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HOME_APP = ROOT / "home_app"
SPATIAL_DIR = HOME_APP / "labs" / "spatial"
FAIRTEST_DIR = HOME_APP / "labs" / "fairtest"

if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import play_home  # noqa: E402
from tests.test_home_app import _check_balanced_js  # noqa: E402


class TestStandaloneLabs(unittest.TestCase):
    def test_fairtest_files_offline_and_hygienic(self) -> None:
        self.assertFalse(SPATIAL_DIR.exists(), "Promoted Spatial Lab prototype should be removed")
        fairtest_files = ["index.html", "fairtest.css", "fairtest_engine.js", "fairtest_gen.js", "fairtest_app.js"]

        for name in fairtest_files:
            p = FAIRTEST_DIR / name
            self.assertTrue(p.is_file(), f"Missing lab file: {p}")
            text = p.read_text(encoding="utf-8")
            self.assertGreater(len(text), 100, f"Suspiciously small file: {p}")

            cyr = re.findall(r"[А-Яа-яЁё]+", text)
            self.assertEqual(cyr, [], f"Unexpected Cyrillic in {p}: {cyr[:5]}")

            sanitized = text.replace("http://www.w3.org/2000/svg", "")
            urls = re.findall(r"https?://[A-Za-z0-9._:-]+", sanitized)
            self.assertEqual(urls, [], f"Unexpected external URLs in {p}: {urls}")

            if name.endswith(".js"):
                ok, msg = _check_balanced_js(text)
                self.assertTrue(ok, f"{p}: {msg}")

            if name == "index.html":
                self.assertNotIn('type="module"', text)
                self.assertIn('lang="en"', text)
                self.assertIn("../../style.css", text)

        ft_app = (FAIRTEST_DIR / "fairtest_app.js").read_text(encoding="utf-8")
        self.assertIn("lab_fairtest_v1_", ft_app)
        self.assertNotIn("logic_lab_done_v3", ft_app)
        self.assertNotIn("logic_lab_rewards", ft_app)
        self.assertNotIn("../spatial/index.html", ft_app)

    def test_fairtest_http_serving_no_store(self) -> None:
        class QuietNoCacheHandler(play_home.NoCacheHTTPRequestHandler):
            tts_service = None

            def log_message(self, format: str, *args) -> None:  # noqa: A002
                pass

        handler = functools.partial(QuietNoCacheHandler, directory=str(HOME_APP))
        httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        port = httpd.server_address[1]
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()
        try:
            for path in (
                "/labs/fairtest/",
                "/labs/fairtest/fairtest.css?v=2",
                "/labs/fairtest/fairtest_engine.js?v=2",
                "/labs/fairtest/fairtest_gen.js?v=2",
                "/labs/fairtest/fairtest_app.js?v=2",
            ):
                with urllib.request.urlopen(f"http://127.0.0.1:{port}{path}", timeout=5) as resp:
                    self.assertEqual(resp.status, 200, path)
                    cc = resp.headers.get("Cache-Control", "")
                    self.assertIn("no-store", cc, f"Expected no-store on {path}, got {cc!r}")
                    self.assertGreater(len(resp.read()), 100, path)
        finally:
            httpd.shutdown()
            httpd.server_close()
            thread.join(timeout=2)

    @unittest.skipUnless(shutil.which("gjs"), "gjs runtime not available")
    def test_fairtest_engine_and_generator_stress(self) -> None:
        ft_eng = (FAIRTEST_DIR / "fairtest_engine.js").read_text(encoding="utf-8")
        ft_gen = (FAIRTEST_DIR / "fairtest_gen.js").read_text(encoding="utf-8")

        driver = r"""
        const FE = globalThis.FairTestEngine;
        const FG = globalThis.FairTestGen;
        const errors = [];

        const cvs1 = FE.checkFairTest({a:0,b:0,c:0}, {a:1,b:0,c:0}, "a", ["a","b","c"]);
        if (!cvs1.isFair || cvs1.confounds.length !== 0) errors.push("cvs1 failed");
        const cvs2 = FE.checkFairTest({a:0,b:0,c:0}, {a:1,b:1,c:0}, "a", ["a","b","c"]);
        if (cvs2.isFair || cvs2.confounds.length !== 1 || cvs2.confounds[0] !== "b") errors.push("cvs2 failed");
        const cvs3 = FE.checkFairTest({a:0,b:0,c:0}, {a:0,b:1,c:1}, "a", ["a","b","c"]);
        if (cvs3.isFair || cvs3.targetDiffers || cvs3.confounds.length !== 2) errors.push("cvs3 failed");

        const samplePs = [0, 0.25, 0.5, 0.75, 1.0];
        ["ramp", "boat", "garden", "rocket"].forEach(function (tid) {
          samplePs.forEach(function (p) {
            const f = FE.samplePhysics(tid, { slope: 1, surface: 0, weight: 1, sail: 1, wind: 1, sun: 1, fuel: 1 }, 8, p);
            Object.keys(f).forEach(function (k) {
              if (typeof f[k] === "number" && !Number.isFinite(f[k])) {
                errors.push("non-finite physics output " + tid + "." + k + " at p=" + p);
              }
            });
          });
        });

        if (!(FE.samplePhysics("ramp", {slope:1,surface:1}, 9, 1).x > FE.samplePhysics("ramp", {slope:1,surface:1}, 3, 1).x)) {
          errors.push("ramp x(9) must exceed x(3)");
        }
        if (!(FE.samplePhysics("boat", {sail:1,wind:1}, 9, 1).x > FE.samplePhysics("boat", {sail:1,wind:1}, 3, 1).x)) {
          errors.push("boat x(9) must exceed x(3)");
        }
        if (!(FE.samplePhysics("garden", {sun:1,water:1}, 9, 1).stemH > FE.samplePhysics("garden", {sun:1,water:1}, 3, 1).stemH)) {
          errors.push("garden stemH(9) must exceed stemH(3)");
        }
        if (!(FE.samplePhysics("rocket", {fuel:1,nose:1}, 9, 1).y < FE.samplePhysics("rocket", {fuel:1,nose:1}, 3, 1).y)) {
          errors.push("rocket y(9) must be higher (smaller SVG y) than y(3)");
        }

        const steepStart = FE.samplePhysics("ramp", {slope:1,surface:1}, 8, 0);
        const flatStart = FE.samplePhysics("ramp", {slope:0,surface:1}, 8, 0);
        const steepEnd = FE.samplePhysics("ramp", {slope:1,surface:1}, 8, 1);
        if (!(steepStart.angleDeg > flatStart.angleDeg)) errors.push("steep ramp must have larger angleDeg than flat");
        if (steepEnd.angleDeg !== 0) errors.push("ramp car must level out to angleDeg === 0 at p=1");

        const rBurn = FE.samplePhysics("rocket", {fuel:0,nose:1}, 8, 0.3);
        const rCoast = FE.samplePhysics("rocket", {fuel:0,nose:1}, 8, 0.85);
        if (!(rBurn.flameScale > 0)) errors.push("rocket flameScale must be > 0 during burn");
        if (rCoast.flameScale !== 0) errors.push("rocket flameScale must be 0 during coast");

        const modes = ["fix_bot", "build_fair", "mystery"];
        const themes = ["ramp", "boat", "garden", "rocket"];
        let count = 0;

        for (let m = 0; m < modes.length; m++) {
          const mode = modes[m];
          for (let tier = 1; tier <= 5; tier++) {
            for (let t = 0; t < themes.length; t++) {
              for (let r = 0; r < 2; r++) {
                count++;
                const lvl = FG.generate({ mode: mode, tier: tier, theme: themes[t] });
                const init = FE.createInitialData(lvl);
                if (FE.analyze(lvl, init).solved) errors.push(lvl.id + ": initially solved!");

                const solData = FE.createInitialData(lvl);
                if (mode === "mystery") {
                  lvl.active_vars.forEach(function (vid) {
                    const a = {};
                    const b = {};
                    lvl.active_vars.forEach(function (v) { a[v] = 0; b[v] = 0; });
                    b[vid] = 1;
                    const res = FE.runExperiment(lvl, a, b);
                    const isCause = lvl.hidden_causes.indexOf(vid) >= 0;
                    if (isCause && res.winner === "tie") errors.push(lvl.id + ": true cause " + vid + " produced tie");
                    if (!isCause && res.winner !== "tie") errors.push(lvl.id + ": decoy " + vid + " changed score");
                    solData.trials.push(res);
                  });
                  solData.selectedCauses = lvl.hidden_causes.slice();
                  solData.submitted = true;
                } else {
                  solData.configA = JSON.parse(JSON.stringify(lvl.solution.configA));
                  solData.configB = JSON.parse(JSON.stringify(lvl.solution.configB));
                  solData.lastRun = FE.runExperiment(lvl, solData.configA, solData.configB);
                  if (!solData.lastRun.isFair) errors.push(lvl.id + ": solution not fair");
                }

                const solFacts = FE.analyze(lvl, solData);
                if (!solFacts.solved) errors.push(lvl.id + ": solution failed verify: " + JSON.stringify(solFacts));
              }
            }
          }
        }
        print(JSON.stringify({ count: count, errors: errors }));
        """
        with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as tmp:
            tmp.write(ft_eng + "\n" + ft_gen + "\n" + driver)
            tmp_path = Path(tmp.name)
        try:
            proc = subprocess.run(["gjs", str(tmp_path)], capture_output=True, text=True, timeout=20, check=False)
            self.assertEqual(proc.returncode, 0, proc.stderr + proc.stdout)
            result = json.loads(proc.stdout.strip().splitlines()[-1])
            self.assertGreaterEqual(result["count"], 100)
            self.assertEqual(result["errors"], [], "\n".join(result["errors"][:10]))
        finally:
            tmp_path.unlink(missing_ok=True)


if __name__ == "__main__":
    unittest.main()
