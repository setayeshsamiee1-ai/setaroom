"""Run with npm test or python tests/planner_browser.py.

Requires Playwright for Python and Chrome. Set PLANNER_TEST_URL to test a running site.
"""

import base64
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import unittest
from urllib.parse import quote
import xml.etree.ElementTree as ET

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
PHOTO = ROOT / "public" / "planner" / "assets" / "original.webp"
BASE = os.environ.get("PLANNER_TEST_URL")


class PlannerBrowser(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        global BASE
        if not BASE:
            temporary = tempfile.TemporaryDirectory()
            cls.addClassCleanup(temporary.cleanup)
            public = Path(temporary.name) / "planner"
            shutil.copytree(PHOTO.parent.parent, public, ignore=shutil.ignore_patterns("local-connection.js"))
            env = {**os.environ, "KEEP_SHIFT_ROOT": str(public), "PORT": "0", "OPENAI_API_KEY": ""}
            server = subprocess.Popen(["node", "server.js"], cwd=ROOT, env=env,
                                      stdout=subprocess.PIPE, text=True)
            def stop_server():
                server.terminate()
                server.wait(timeout=10)
                server.stdout.close()
            cls.addClassCleanup(stop_server)
            line = server.stdout.readline().strip()
            if not re.fullmatch(r"setaroom: http://127\.0\.0\.1:\d+", line):
                raise RuntimeError(f"Planner did not start: {line}")
            BASE = line.split()[-1] + "/"
        cls.playwright = sync_playwright().start()
        cls.browser = cls.playwright.chromium.launch(channel="chrome")

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()

    def setUp(self):
        self.context = self.browser.new_context(locale="fa-IR", accept_downloads=True)
        self.addCleanup(self.context.close)
        self.page = self.context.new_page()
        self.page.emulate_media(reduced_motion="reduce")
        self.errors = []
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.addCleanup(lambda: self.assertEqual(self.errors, []))

    def load(self, url=None):
        self.page.goto(url or BASE)
        expect(self.page.locator("#sample-button")).to_be_enabled()

    def edit_piece(self, kind, name, width, depth):
        self.page.locator("#add-item").click()
        form = self.page.locator("#editor")
        form.locator('[name="name"]').fill(name)
        form.locator('[name="type"]').select_option(kind)
        form.locator('[name="w"]').fill(str(width))
        form.locator('[name="d"]').fill(str(depth))
        form.locator('[type="submit"]').click()

    def generate(self):
        self.page.locator("#generate").click()
        expect(self.page.locator(".option").first).to_be_visible(timeout=10000)

    def upload(self, index):
        self.page.locator(f"#photo-{index}").set_input_files(PHOTO)
        expect(self.page.locator(f'[data-upload="{index}"] img')).to_have_attribute("src", re.compile("^blob:"))

    def test_mobile_app_launches_and_plans_a_room_offline(self):
        self.load()
        page = self.page
        page.wait_for_function("navigator.serviceWorker.controller !== null")
        manifest_url = page.locator('link[rel="manifest"]').evaluate("link => link.href")
        response = self.context.request.get(manifest_url)
        self.assertTrue(response.ok)
        manifest = response.json()
        self.assertEqual(manifest["name"], "setaroom")
        self.assertEqual(manifest["short_name"], "setaroom")
        self.assertEqual(manifest["display"], "standalone")
        self.assertEqual({icon["sizes"] for icon in manifest["icons"]}, {"192x192", "512x512"})
        self.assertTrue(page.evaluate("fetch('/api/status').then(response => response.ok)"))

        self.context.set_offline(True)
        self.load(BASE + "index.html?lang=fa")
        expect(page.locator("html")).to_have_attribute("lang", "fa")
        page.locator("#sample-button").click()
        self.generate()
        self.assertTrue(page.evaluate("fetch('/api/status').then(() => false, () => true)"))
        page.goto(BASE + "fa/")
        expect(page.get_by_role("heading", level=1)).to_have_text("چیدمان تازه برای اتاق‌خواب")

    def test_iphone_install_instructions_and_standalone_mode(self):
        context = self.browser.new_context(**self.playwright.devices["iPhone 13"])
        self.addCleanup(context.close)
        context.add_init_script("addEventListener('beforeinstallprompt', event => event.stopImmediatePropagation())")
        page = context.new_page()
        page.goto(BASE + "fa/")
        button = page.get_by_role("button", name="نصب اپلیکیشن")
        button.click()
        dialog = page.get_by_role("dialog", name="نصب اپلیکیشن")
        expect(dialog).to_contain_text("Add to Home Screen")
        dialog.get_by_role("button", name="بستن").click()
        expect(dialog).to_be_hidden()

        context.add_init_script("Object.defineProperty(navigator, 'standalone', { value: true })")
        page.reload()
        expect(page.locator("[data-install-app]")).to_be_hidden()

    def test_new_room_guides_from_measurements_to_layout(self):
        self.page.set_viewport_size({"width": 390, "height": 844})
        self.load()
        p = self.page
        p.locator("#start-planning").click()
        width = p.locator("#room-width")
        expect(width).to_be_focused()
        expect(p.locator("#generate")).to_be_hidden()
        expect(p.locator("#goal-light")).to_be_hidden()
        width.fill("۵۰۰")
        expect(p.locator(".room-preview .floor-plan")).to_contain_text("۵۰۰ سانتی‌متر")

        add = p.locator("#add-item")
        expect(add).to_have_text("افزودن اولین وسیله")
        add.click()
        editor = p.locator("#editor")
        expect(editor.locator('[name="type"]')).to_be_focused()
        expect(editor.locator('[name="w"]')).to_have_value("")
        expect(editor.locator('[name="x"]')).to_be_hidden()
        editor.locator('[name="fixed"]').check()
        expect(editor.locator('[name="x"]')).to_be_visible()
        editor.locator('[name="fixed"]').uncheck()
        editor.locator('[name="type"]').select_option("bed")
        editor.locator('[name="w"]').fill("۱۵۰")
        editor.locator('[name="d"]').fill("۲۰۰")
        editor.locator('[type="submit"]').click()
        expect(p.locator(".item-name")).to_have_text("تخت")

        width.fill("۱۰۰")
        p.locator("#generate").click()
        expect(width).to_be_focused()
        expect(width).to_have_attribute("aria-invalid", "true")
        expect(p.locator("#dimensions-message")).to_contain_text("۱۵۰")
        width.fill("۵۰۰")
        self.generate()
        expect(p.locator("#results-heading")).to_be_focused()
        expect(p.locator("#result-summary")).to_contain_text("۵۰۰")

    def test_project_overlay_and_export(self):
        self.load()
        p = self.page
        expect(p.locator("html")).to_have_attribute("dir", "rtl")
        p.locator("#personal-button").press("Enter")
        p.locator("#room-width").fill("۵۰۰")
        p.locator("#room-depth").fill("۳6۰")
        self.edit_piece("bed", "تخت اتاق", 150, 200)
        self.edit_piece("desk", "میز مطالعه", 115, 55)
        self.generate()
        plans = p.locator(".floor-plan").evaluate_all("(plans) => plans.map(plan => plan.outerHTML)")
        p.locator('[data-select-plan="1"]').click()
        p.locator("#photo-tab").click()
        expect(p.locator("[data-pick-angle]")).to_be_visible()
        self.upload(0)
        p.locator("[data-align]").click()
        marker = p.locator(".photo-aim")
        for arrows in [("Left", "Up"), ("Right",), ("Down",), ("Left",)]:
            for direction in arrows:
                for _ in range(6 if len(arrows) == 2 else 12):
                    marker.press("Shift+Arrow" + direction)
            marker.press("Enter")
        p.locator("#save-alignment").click()
        expect(p.locator(".photo-result .projection").first).to_be_visible()
        p.locator("#plan-tab").click()
        self.generate()
        self.assertEqual(plans, p.locator(".floor-plan").evaluate_all("(plans) => plans.map(plan => plan.outerHTML)"))
        self.upload(1)
        self.generate()
        self.assertEqual(plans, p.locator(".floor-plan").evaluate_all("(plans) => plans.map(plan => plan.outerHTML)"))
        expect(p.locator('[data-select-plan="1"]')).to_have_attribute("aria-pressed", "true")
        expect(p.locator("#project-status")).to_have_text("روی این دستگاه ذخیره شد")

        with p.expect_download() as downloaded:
            p.locator("[data-export]").click()
        file = downloaded.value
        self.assertEqual(file.suggested_filename, "setaroom-plan-2.svg")
        root = ET.parse(file.path()).getroot()
        values = [node.text for node in root.findall("{*}text")]
        self.assertIn("۵۰۰ × ۳۶۰ سانتی‌متر", values)
        plan = p.evaluate("""() => {
            const room = {...RoomLayout.sample, width: 500, window: null, furniture: [
                {...RoomLayout.sample.furniture[0], x: 0, y: 0},
                {...RoomLayout.sample.furniture[1], x: 0, y: 0}
            ]};
            return RoomLayout.plan(room, {light: false, space: true}).layouts[1];
        }""")
        p.locator("#language").click()
        p.locator('[data-language="en"]').click()
        p.evaluate("window.print = () => {}")
        p.locator("[data-print]").click()
        for piece in plan["pieces"]:
            expect(p.locator("#print-plan tbody")).to_contain_text(f'{piece["w"]} × {piece["d"]} cm')
            expect(p.locator("#print-plan tbody")).to_contain_text(f'{piece["x"]} cm from left · {piece["y"]} cm from top')
        with tempfile.TemporaryDirectory() as output:
            path = Path(output) / "plan.pdf"
            p.pdf(path=path, format="A4")
            self.assertGreater(path.stat().st_size, 5000)
        p.evaluate("window.dispatchEvent(new Event('afterprint'))")
        expect(p.locator("#print-plan")).to_be_hidden()

        p.locator("#sample-button").click()
        expect(p.locator("#room-width")).to_have_value("420")
        p.locator("#room-width").fill("430")
        p.locator("#personal-button").click()
        expect(p.locator("#room-width")).to_have_value("500")
        p.reload()
        expect(p.locator("#room-width")).to_have_value("500")
        expect(p.locator('[data-select-plan="1"]')).to_have_attribute("aria-pressed", "true")
        expect(p.locator("html")).to_have_attribute("dir", "ltr")
        expect(p.locator('[data-upload="1"] img')).to_have_attribute("src", re.compile("^blob:"))
        p.locator("#photo-tab").click()
        p.locator('button[data-angle="0"]').click()
        expect(p.locator(".photo-result .projection").first).to_be_visible()
        piece = p.locator("[data-edit]").first
        piece_id = piece.get_attribute("data-edit")
        p.locator(f'[data-lock="{piece_id}"]').click()
        piece.click()
        p.locator("#remove-furniture").click()
        expect(p.locator(f'[data-edit="{piece_id}"]')).to_have_count(0)
        p.locator("#undo").click()
        expect(p.locator(f'[data-lock="{piece_id}"]')).to_have_attribute("aria-pressed", "true")
        expect(p.locator("[data-edit]")).to_have_count(2)
        for width in ("510", "520", "530"):
            p.locator("#room-width").fill(width)
        p.locator("#room-depth").focus()
        expect(p.locator("#project-status")).to_have_text("Saved on this device")
        p.reload()
        expect(p.locator("#room-width")).to_have_value("530")

    def test_superseded_worker_and_breakpoints(self):
        self.page.add_init_script("""{
            const NativeWorker = Worker;
            window.Worker = class extends NativeWorker {
                set onmessage(handler) {
                    super.onmessage = event => {
                        document.documentElement.dataset.worker = 'responded';
                        setTimeout(() => handler(event), 600);
                    };
                }
            };
        }""")
        self.load()
        p = self.page
        expect(p.locator("html")).to_have_attribute("data-worker", "responded")
        p.locator("#room-width").fill("500")
        self.generate()
        expect(p.locator("#result-summary")).to_contain_text("۵۰۰")
        for language in ("fa", "en"):
            p.locator("#language").click()
            p.locator(f'[data-language="{language}"]').click()
            for width in (360, 390, 1280):
                p.set_viewport_size({"width": width, "height": 844})
                self.assertEqual(p.evaluate("document.documentElement.scrollWidth"), width)
                if width < 400:
                    self.assertGreaterEqual(p.locator("[data-lock]").first.bounding_box()["width"], 44)
                    p.locator("#add-item").scroll_into_view_if_needed()
                    action_y = p.locator("#generate").bounding_box()["y"]
                    self.assertGreaterEqual(action_y, 0)
                    self.assertLess(action_y, 844)

    def test_comparison_and_worker_failure(self):
        self.page.add_init_script("window.Worker = class { constructor() { throw new Error('Blocked for test'); } };")
        self.load()
        p = self.page
        expect(p.locator(".plan-comparison")).to_contain_text("۱٫۳ مترمربع")
        expect(p.locator(".option")).to_have_count(2)
        p.locator("#personal-button").click()
        self.edit_piece("bed", "Fixed bed", 150, 200)
        p.locator("[data-lock]").click()
        self.generate()
        expect(p.locator(".option")).to_have_count(1)
        expect(p.locator(".plan-comparison")).to_have_count(0)
        expect(p.locator(".metric")).to_have_count(1)

    def test_design_retry_and_restore(self):
        requests = []
        photos_sent = []

        def fake_design(route):
            style = route.request.url.split("=")[-1]
            requests.append(style)
            self.assertNotIn("x-room-settings", route.request.headers)
            photos_sent.append(route.request.post_data_buffer)
            if style == "gather" and requests.count("gather") == 1:
                route.fulfill(status=502, json={"error": "Test failure"})
            else:
                route.fulfill(status=200, content_type="image/webp", path=PHOTO)

        self.page.route("**/api/status", lambda route: route.fulfill(json={"ready": True}))
        self.page.route("**/api/design?layout=*", fake_design)
        self.load()
        p = self.page
        with p.expect_file_chooser() as picker:
            p.get_by_role("button", name="طراحی با عکس اتاق من").click()
        picker.value.set_files(PHOTO)
        expect(p.locator(".design-original")).to_be_visible()
        expect(p.locator("[data-choice]:checked")).to_have_count(1)
        expect(p.locator('[data-choice="open"]')).to_be_checked()
        self.assertEqual(requests, [])
        p.locator('[data-choice="gather"]').check()
        p.locator('[data-choice="quiet"]').check()
        p.locator("[data-start]").click()
        expect(p.locator("#design-content [role=status]")).to_contain_text("بعضی طرح‌ها")
        expect(p.locator(".design-outputs [download]")).to_be_visible()
        p.locator("[data-start]").click()
        expect(p.locator("[data-result]")).to_have_count(3)
        self.assertEqual(requests, ["open", "gather", "quiet", "gather"])
        self.assertTrue(photos_sent[0].startswith(b"\xff\xd8\xff"))
        self.assertEqual(len(set(photos_sent)), 1)
        p.locator('[data-result="quiet"] img').click()
        expect(p.locator(".design-outputs [download]")).to_have_attribute("download", "setaroom-quiet.webp")
        expect(p.locator("#design-content .design-compare .before")).to_have_attribute("src", re.compile("^blob:"))
        expect(p.locator("#project-status")).to_have_text("روی این دستگاه ذخیره شد")
        p.reload()
        p.locator("#design-tab").click()
        expect(p.locator("[data-result]")).to_have_count(3)
        self.assertEqual(len(requests), 4)

    def test_public_image_size_format_and_quota(self):
        sent = []
        photo = PHOTO.parent / "sample-bedroom.jpg"
        ideas = {
            "fa": {"layout": ["صندلی را کنار پنجره بگذار.", "میز را از مسیر در کنار بکش."], "decor": "یک کوسن زیتونی روی صندلی بگذار."},
            "en": {"layout": ["Move the chair beside the window.", "Move the table away from the door."], "decor": "Add an olive cushion to the chair."},
        }

        def design(route):
            sent.append(route.request.post_data_buffer)
            if len(sent) in (1, 4):
                route.fulfill(content_type="image/jpeg", path=photo, headers={"X-Room-Ideas": quote(json.dumps(ideas, ensure_ascii=False))})
            elif len(sent) == 3:
                route.fulfill(status=429, json={"code": "daily_quota_exhausted", "ideas": ideas})
            else:
                route.fulfill(status=429, json={"code": "daily_quota_exhausted"})

        p = self.page
        p.route("**/api/status", lambda route: route.fulfill(json={"ready": True, "maxImageDimension": 511}))
        p.route("**/api/design?layout=*", design)
        self.load()
        with p.expect_file_chooser() as picker:
            p.locator("#start-photo-design").click()
        picker.value.set_files(photo)
        expect(p.locator(".design-original")).to_be_visible()
        p.locator('[data-choice="gather"]').check()
        p.locator("[data-start]").click()
        expect(p.locator("#design-content [role=status]")).to_contain_text("سهمیهٔ رایگان")
        expect(p.locator(".design-outputs [download]")).to_have_attribute("download", "setaroom-open.jpg")
        expect(p.locator(".design-ideas li")).to_have_count(2)
        expect(p.locator(".design-ideas")).to_contain_text(ideas["fa"]["decor"])
        self.assertEqual(len(sent), 2)
        receive_size = p.evaluate("""async encoded => {
            const photo = new Image();
            photo.src = 'data:image/jpeg;base64,' + encoded;
            await photo.decode();
            return Math.max(photo.naturalWidth, photo.naturalHeight);
        }""", base64.b64encode(sent[0]).decode("ascii"))
        self.assertEqual(receive_size, 511)
        p.locator("[data-start]").click()
        expect(p.locator('[data-result="gather"]')).to_be_visible()
        expect(p.locator(".design-outputs [download]")).to_have_attribute("download", "setaroom-open.jpg")
        p.locator('[data-result="gather"]').click()
        expect(p.locator("#design-content [role=status]")).to_contain_text("سهمیهٔ رایگان")
        self.assertEqual(len(sent), 3)
        expect(p.locator(".design-ideas")).to_contain_text(ideas["fa"]["decor"])
        expect(p.locator(".design-outputs [download]")).to_have_count(0)
        expect(p.locator("#design-content")).to_contain_text("پیش‌نمایش تصویری قابل‌اعتماد آماده نشد")
        p.locator("[data-regenerate]").click()
        expect(p.locator(".design-outputs [download]")).to_have_attribute("download", "setaroom-gather.jpg")
        self.assertEqual(len(sent), 4)
        expect(p.locator("#project-status")).to_have_text("روی این دستگاه ذخیره شد")
        p.reload()
        p.locator("#design-tab").click()
        expect(p.locator(".design-ideas")).to_contain_text(ideas["fa"]["decor"])

    def test_photographic_tour_and_cached_panorama(self):
        edited = (PHOTO.parent / "rearranged.webp").read_bytes()
        scenes_requested = []
        def tour_reply(route):
            scenes_requested.append(route.request.post_data_buffer)
            if len(scenes_requested) == 1:
                route.fulfill(status=502, json={"error": "temporary"})
            else:
                route.fulfill(content_type="image/webp", body=edited)
        p = self.page
        p.route("**/api/status", lambda r: r.fulfill(json={"ready": True}))
        p.route("**/api/design?layout=*", lambda r: r.fulfill(content_type="image/webp",
                body=edited if r.request.url.endswith("quiet") else PHOTO.read_bytes()))
        p.route("**/api/panorama", tour_reply)
        self.load()
        with p.expect_file_chooser() as picker:
            p.locator("#start-photo-design").click()
        picker.value.set_files(PHOTO)
        expect(p.locator("[data-tour]")).to_have_count(0)
        p.locator('[data-choice="quiet"]').check()
        p.locator("[data-start]").click()
        expect(p.locator("[data-result]")).to_have_count(2)
        p.locator('[data-result="quiet"]').click()
        p.locator("[data-tour]").click()
        stage = p.locator(".tour-stage")
        expect(stage).to_be_focused()
        expect(p.locator(".tour-status")).to_contain_text("دوباره")
        photo = p.locator(".tour-photo")
        design_url = p.locator(".design-outputs [download]").get_attribute("href")
        expect(photo).to_have_attribute("src", design_url)
        p.locator('button[data-view="original"]').click()
        expect(photo).to_have_attribute("src", p.locator("#design-content img.before").get_attribute("src"))
        p.locator('button[data-view="design"]').click()
        expect(photo).to_have_attribute("src", design_url)
        self.assertEqual(scenes_requested, [edited])
        pano = p.locator('button[data-view="panorama"]')
        pano.click()
        expect(stage).to_have_attribute("data-view", "panorama")
        world = p.locator(".tour-world")
        pose = lambda: world.evaluate("w => w.style.transform")
        home = pose()
        stage.press("w", delay=180)
        self.assertNotEqual(pose(), home)
        p.locator("[data-home]").click()
        self.assertEqual(pose(), home)
        before = pose()
        p.locator("[data-zoom-in]").click()
        self.assertNotEqual(pose(), before)
        p.keyboard.press("Escape")
        expect(p.locator("[data-tour]")).to_be_focused()
        self.assertEqual(scenes_requested, [edited, edited])
        expect(p.locator("#project-status")).to_have_text("روی این دستگاه ذخیره شد")
        p.reload()
        p.locator("#design-tab").click()
        p.locator('[data-result="quiet"]').click()
        p.locator("[data-tour]").click()
        expect(stage).to_have_attribute("data-view", "panorama")
        self.assertEqual(len(scenes_requested), 2)
        p.locator("[data-close]").click()
        p.locator('[data-result="open"]').click()
        p.locator("[data-tour]").click()
        expect(stage).to_have_attribute("data-view", "panorama")
        self.assertEqual(scenes_requested[-1], PHOTO.read_bytes())

    def test_sample_tour_touch_and_keyboard(self):
        p = self.page
        p.set_viewport_size({"width": 360, "height": 740})
        self.load(BASE + "#sample-tour")
        stage = p.locator(".tour-stage")
        expect(stage).to_be_focused()
        dialog = p.locator(".room-tour")
        expect(stage).to_have_attribute("data-view", "panorama")
        p.locator('button[data-view="design"]').click()
        self.assertLessEqual(dialog.evaluate("d => d.scrollWidth - d.clientWidth"), 1)
        expect(p.locator(".tour-photo")).to_have_attribute("src", "assets/rearranged.webp")
        expect(p.locator("[data-move], .tour-piece")).to_have_count(0)
        pose = lambda: p.locator(".tour-photo").evaluate("w => w.style.transform")
        home = pose()
        rect = stage.bounding_box()
        x, y = rect["x"] + 50, rect["y"] + 55
        p.mouse.move(x, y)
        self.assertNotEqual(pose(), home)
        home = pose()
        session = self.context.new_cdp_session(p)
        def touch(event, points):
            session.send("Input.dispatchTouchEvent", {"type": event, "touchPoints": [
                {"x": px, "y": py, "id": i} for i, (px, py) in enumerate(points)
            ]})
        touch("touchStart", [(x,y)])
        touch("touchMove", [(x+75,y+10)])
        touch("touchEnd", [])
        self.assertNotEqual(pose(), home)
        start = pose()
        touch("touchStart", [(x,y), (x+45,y)])
        touch("touchMove", [(x,y), (x+105,y)])
        touch("touchEnd", [])
        self.assertNotEqual(pose(), start)
        p.locator('button[data-view="panorama"]').click()
        expect(stage).to_have_attribute("data-view", "panorama")
        expect(p.locator(".tour-face")).to_have_count(6)
        p.emulate_media(reduced_motion="no-preference")
        world = p.locator(".tour-world")
        origin = world.evaluate("w => w.style.transform")
        rect = stage.bounding_box()
        p.mouse.move(rect["x"]+rect["width"]*.95, rect["y"]+rect["height"]*.5)
        p.wait_for_function("initial => document.querySelector('.tour-world').style.transform !== initial", arg=origin)
        yaw = "() => parseFloat(document.querySelector('.tour-world').style.transform.split('rotateY(')[1])"
        p.wait_for_function(f"() => ({yaw})() > 5.9", timeout=15000)
        p.wait_for_function(f"() => ({yaw})() < .5", timeout=4000)
        p.mouse.move(0, 0)
        p.evaluate("() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
        stopped = world.evaluate("w => w.style.transform")
        p.evaluate("() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
        self.assertEqual(world.evaluate("w => w.style.transform"), stopped)
        p.keyboard.press("Escape")
        expect(p.locator("#sample-tour")).to_be_focused()

    def test_file_fallback(self):
        self.load((ROOT / "public" / "planner" / "index.html").as_uri())
        expect(self.page.locator(".option").first).to_be_visible()

    def test_unchanged_edit_openings_and_browser_print(self):
        self.load()
        p = self.page
        p.locator('[data-select-plan="1"]').click()
        p.locator("[data-edit]").first.click()
        p.locator('#editor [type="submit"]').click()
        expect(p.locator('[data-select-plan="1"]')).to_have_attribute("aria-pressed", "true")
        p.locator(".settings .opening-details summary").click()
        p.locator("#openings-button").click()
        p.locator('[name="windowWall"]').select_option("bottom")
        p.locator('#editor [type="submit"]').click()
        expect(p.locator("#editor-error")).to_be_visible()
        p.locator('[name="windowOffset"]').fill("109")
        p.locator('#editor [type="submit"]').click()
        expect(p.locator("#editor")).to_be_hidden()
        self.generate()
        p.emulate_media(media="print")
        expect(p.locator("main")).to_be_visible()
        expect(p.locator(".floor-plan").first).to_be_visible()

    def test_recover_incomplete_project(self):
        self.load()
        p = self.page
        p.locator("#personal-button").click()
        self.edit_piece("bed", "Saved bed", 150, 200)
        self.upload(0)
        self.generate()
        expect(p.locator("#project-status")).to_have_text("روی این دستگاه ذخیره شد")
        p.evaluate("""async () => {
            const db = await openRoomProject();
            const { project, generation } = await readRoomProject(db);
            project.result = {layouts: [{}]};
            project.designs = [null];
            delete project.photos[0].corners;
            await writeRoomProject(db, project, generation);
            db.close();
        }""")
        p.reload()
        expect(p.locator("[data-edit]")).to_contain_text("Saved bed")
        p.locator("#photo-tab").click()
        expect(p.locator("[data-align]")).to_be_visible()
        self.generate()
        expect(p.locator(".floor-plan").first).to_be_visible()

    def test_cabinet_can_face_opposite_direction(self):
        self.load()
        piece = self.page.evaluate("""() => {
            const room = {width: 150, depth: 200, window: null,
                door: {wall: 'left', offset: 0, size: 50},
                furniture: [{id: 'cabinet', type: 'wardrobe', x: 0, y: 0, w: 150, d: 130,
                             fixed: false, clearance: 70, front: 'bottom'}]};
            return RoomLayout.plan(room, {light: false, space: true}).layouts[0].pieces[0];
        }""")
        self.assertEqual((piece["front"], piece["x"], piece["y"]), ("top", 0, 70))

    def test_design_unavailable_and_invalid_images(self):
        p = self.page
        ready = False
        has_credits = False
        attempts = []
        p.route("**/api/status", lambda route: route.fulfill(json={"ready": ready}))
        def design(route):
            style = route.request.url.split("=")[-1]
            if not has_credits:
                attempts.append("no-credits:" + style)
                route.fulfill(status=502, json={"code": "credit_balance_exhausted"})
                return
            attempts.append(style)
            if style == "open" and attempts.count(style) == 1:
                route.abort()
            elif style == "gather" and attempts.count(style) == 1:
                route.fulfill(content_type="image/webp", body=b"invalid image")
            else:
                route.fulfill(content_type="image/webp", path=PHOTO)
        p.route("**/api/design?layout=*", design)
        self.load()
        p.locator("#personal-button").click()
        self.upload(0)
        p.locator("#design-tab").click()
        p.locator("[data-start]").click()
        expect(p.locator("#design-content [role=status]")).to_contain_text("OPENAI_API_KEY")
        self.assertEqual(attempts, [])
        ready = True
        p.locator("[data-start]").click()
        expect(p.locator("#design-content [role=status]")).to_contain_text("اعتبار API")
        self.assertEqual(attempts, ["no-credits:open"])
        has_credits = True
        attempts.clear()
        p.locator('[data-choice="gather"]').check()
        p.locator('[data-choice="quiet"]').check()
        p.locator("[data-start]").click()
        expect(p.locator("#design-content [role=status]")).to_contain_text("بعضی طرح‌ها")
        expect(p.locator("[data-result]")).to_have_count(1)
        p.locator("[data-start]").click()
        expect(p.locator("[data-result]")).to_have_count(3)
        self.assertEqual(attempts, ["open", "gather", "quiet", "open", "gather"])

    def test_upload_with_unspecified_image_type(self):
        self.load()
        p = self.page
        p.locator("#design-tab").click()
        p.locator("#photo-0").set_input_files({"name": "room.webp", "mimeType": "", "buffer": PHOTO.read_bytes()})
        expect(p.locator(".design-original")).to_be_visible()
        expect(p.locator("#project-status")).to_have_text("روی این دستگاه ذخیره شد")

    def test_removing_local_photos_and_project(self):
        p = self.page
        p.route("**/api/status", lambda route: route.fulfill(json={"ready": True}))
        p.route("**/api/design?layout=*", lambda route: route.fulfill(content_type="image/webp", path=PHOTO))
        self.load()
        p.locator("#personal-button").click()
        self.edit_piece("bed", "Saved bed", 150, 200)
        self.upload(0)
        self.generate()
        p.locator("#design-tab").click()
        p.locator("[data-start]").click()
        expect(p.locator(".design-outputs [download]")).to_be_visible()
        self.upload(1)
        expect(p.locator("#project-status")).to_have_text("روی این دستگاه ذخیره شد")

        stale = self.context.new_page()
        stale.goto(BASE)
        expect(stale.locator("#project-status")).to_have_text("روی این دستگاه ذخیره شد")
        p.locator("#design-content select[data-angle]").select_option("0")
        p.locator("#design-content [data-remove-photo]").click()
        expect(p.locator("#cancel-delete")).to_be_focused()
        p.locator("#cancel-delete").click()
        expect(p.locator(".design-outputs [download]")).to_be_visible()
        p.locator("#design-content [data-remove-photo]").click()
        p.locator("#confirm-delete").click()
        expect(p.locator("#delete-dialog")).to_be_hidden()
        expect(p.locator("#design-content [data-pick]")).to_be_focused()
        expect(p.locator(".design-outputs [download]")).to_have_count(0)
        expect(p.locator("#project-status")).to_have_text("روی این دستگاه ذخیره شد")

        stale.locator("#room-width").fill("520")
        stale.locator("#room-width").press("Tab")
        expect(stale.locator("#project-status")).to_contain_text("در دسترس نیست")
        p.reload()
        expect(p.locator('[data-upload="0"] img')).to_have_count(0)
        expect(p.locator('[data-upload="1"] img')).to_have_attribute("src", re.compile("^blob:"))
        expect(p.locator(".floor-plan").first).to_be_visible()
        expect(p.locator("[data-edit]")).to_contain_text("Saved bed")

        p.locator("#photo-settings summary").click()
        p.locator("#delete-project").click()
        p.locator("#confirm-delete").click()
        expect(p.locator("#project-status")).to_contain_text("پروژه از این مرورگر حذف شد")
        stale.locator("#room-width").fill("530")
        stale.locator("#room-width").press("Tab")
        expect(stale.locator("#project-status")).to_contain_text("در دسترس نیست")
        self.assertTrue(p.evaluate("""async () => {
            const db = await openRoomProject();
            const { project } = await readRoomProject(db);
            db.close();
            return project === undefined;
        }"""))
        stale.close()
        p.reload()
        expect(p.locator("#personal-button")).to_be_visible()
        expect(p.get_by_text("Saved bed")).to_have_count(0)

    def test_persian_landing_uses_iran_sans(self):
        p = self.page
        p.goto(BASE + "fa/")
        expect(p.locator("html")).to_have_attribute("dir", "rtl")
        expect(p).to_have_title(re.compile("چیدمان اتاق"))
        font = p.evaluate("""async () => {
            const rule = getComputedStyle(document.querySelector('h1')).fontFamily;
            const faces = await document.fonts.load('700 34px IRANSansX', 'چیدمان');
            return { rule, loaded: faces.some(face => face.status === 'loaded') };
        }""")
        self.assertIn("IRANSansX", font["rule"])
        self.assertTrue(font["loaded"])
        p.get_by_role("link", name="باز کردن ابزار چیدمان").click()
        expect(p.locator("#personal-button")).to_be_enabled()
        expect(p.locator("html")).to_have_attribute("lang", "fa")


if __name__ == "__main__":
    unittest.main()
