"""Real Chromium regression tests. CROWDX_CAPTURE=1 saves clean demo screenshots."""

import os
import shutil
import socket
import subprocess
import tempfile
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
TOKEN = "browser-test-token-123456789012345"
with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
BASE = f"http://127.0.0.1:{port}"
CAPTURE = os.getenv("CROWDX_CAPTURE") == "1"
with tempfile.TemporaryDirectory() as d:
    proc = subprocess.Popen(
        ["node", "server.js"],
        cwd=ROOT,
        env={
            **os.environ,
            "PORT": str(port),
            "CROWDX_TOKEN": TOKEN,
            "CROWDX_DB": str(Path(d) / "test.sqlite"),
        },
        stdout=subprocess.DEVNULL,
    )
    try:
        for _ in range(60):
            if proc.poll() is not None:
                raise RuntimeError("Test server exited")
            try:
                urllib.request.urlopen(BASE + "/api/health", timeout=1).close()
                break
            except OSError:
                time.sleep(0.1)
        else:
            raise RuntimeError("Server not ready")
        with sync_playwright() as p:
            path = os.getenv("CROWDX_CHROMIUM")
            browser = p.chromium.launch(executable_path=path) if path else p.chromium.launch()
            page = browser.new_page(
                viewport={"width": 1440, "height": 960},
                accept_downloads=True,
                device_scale_factor=1,
            )
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))

            def nav(name):
                groups = {
                    "cameras": "attendance",
                    "count-history": "attendance",
                    "travel": "sustainability",
                    "factors": "sustainability",
                    "records": "reports",
                }
                parent = groups.get(name, name)
                selector = f"[data-nav='{parent}']"
                for area in [".desktop-nav", ".header-settings", ".mobile-nav"]:
                    target = page.locator(area + " " + selector)
                    if target.count() and target.is_visible():
                        target.click()
                        break
                else:
                    page.locator("#more-btn").click()
                    page.locator("#more-panel " + selector).click()
                if name != parent:
                    page.locator("#section-nav [data-nav='" + name + "']").click()

            def shot(name):
                if CAPTURE:
                    page.screenshot(
                        path=str(ROOT / "docs" / name), full_page=True, animations="disabled"
                    )

            def control_geometry(label):
                page.locator("select:visible").evaluate_all("""selects => {
                  for (const select of selects) {
                    const wrapper=select.closest('.select-control');
                    if (!wrapper) throw Error('Missing shared select wrapper');
                    const arrow=wrapper.querySelector('.select-chevron');
                    const r=select.getBoundingClientRect(), a=arrow.getBoundingClientRect();
                    const cs=getComputedStyle(select);
                    if (r.height < 43.5 || Math.abs((r.right-a.right)-14)>1.5 ||
                        Math.abs((r.top+r.bottom-a.top-a.bottom)/2)>1.5 ||
                        parseFloat(cs.paddingRight)<40 || parseFloat(cs.paddingLeft)<13 ||
                        getComputedStyle(arrow).pointerEvents!=='none' || a.width<17)
                      throw Error('Select geometry: '+select.name+' '+JSON.stringify({rect:r.toJSON(),arrow:a.toJSON(),padding:cs.paddingRight}));
                  }
                }""")
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), label

            page.goto(BASE)
            expect(page.get_by_role("heading", name="Make every event count.")).to_be_visible()
            expect(page.locator("[data-action=toggle-theme]")).to_have_count(0)
            label = page.locator(".sample-label")
            expect(label).to_have_text("Synthetic sample")
            assert label.evaluate("""e => {
              const s=getComputedStyle(e);
              return s.backgroundColor==='rgba(0, 0, 0, 0)' && parseFloat(s.borderTopWidth)===0 && parseFloat(s.paddingLeft)===0;
            }""")
            for width in [360, 390, 820, 1440]:
                page.set_viewport_size({"width": width, "height": 960})
                control_geometry(("welcome", width))
            shot("welcome.png")
            page.get_by_role("button", name="Connect workspace").click()
            for width in [360, 390, 820, 1101, 1280, 1440, 1920]:
                page.set_viewport_size({"width": width, "height": 960})
                control_geometry(("connect", width))
                back = page.locator(".welcome-back:visible")
                expect(back).to_have_count(1)
                box = back.bounding_box()
                panel = page.locator(".login-card").bounding_box()
                if width > 800:
                    assert box["x"] + box["width"] <= panel["x"]
                    assert abs(box["y"] - panel["y"]) <= 2
                else:
                    assert box["x"] >= panel["x"] and box["y"] >= panel["y"]
            page.locator(".welcome-back:visible").click()
            page.set_viewport_size({"width": 1440, "height": 960})

            page.get_by_role("button", name="Explore demo").click()
            expect(page.locator("#event-switch summary")).to_contain_text("Green Expo")
            expect(page.locator(".overview-grid")).to_contain_text("93.75")
            expect(page.locator(".overview-grid")).to_contain_text("150%")
            expect(page.locator("[data-kpi=entries]")).to_have_text("320")
            expect(page.locator("[data-kpi=exits]")).to_have_text("110")
            expect(page.locator("[data-kpi=manual]")).to_have_text("100")
            shot("dashboard-desktop.png")
            page.locator("#event-switch summary").click()
            page.locator("#event-switch .event-option").filter(has_text="Community Market").click()
            expect(page.locator("#event-switch summary")).to_contain_text("Community Market")
            expect(page.locator("[data-kpi=entries]")).to_have_text("—")
            page.locator("#event-switch summary").click()
            page.locator("#event-switch .event-option").filter(has_text="Green Expo").click()
            expect(page.locator("#event-switch summary")).to_contain_text("Green Expo")
            for width, height, name in [
                (820, 1180, "dashboard-tablet.png"),
                (390, 844, "dashboard-mobile.png"),
            ]:
                page.set_viewport_size({"width": width, "height": height})
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (
                    width,
                    "overview",
                )
                shot(name)
            page.locator("#more-btn").click()
            expect(page.locator("#more-panel")).to_be_visible()
            page.locator("h1").click()
            expect(page.locator("#more-panel")).to_be_hidden()
            expect(page.locator("#more-btn")).to_have_attribute("aria-expanded", "false")
            page.set_viewport_size({"width": 1440, "height": 960})
            nav("events")
            expect(page.locator(".event-card")).to_have_count(2)
            page.get_by_role("button", name="Create event").click()
            page.locator("#event-form [name=name]").fill("Test event")
            page.locator("#event-form [name=venue]").fill("Test venue")
            page.locator("#event-form [name=status]").select_option("active")
            page.get_by_role("button", name="Save event").click()
            expect(page.locator("#event-switch summary")).to_contain_text("Test event")
            nav("travel")
            page.locator("[name=people]").fill("2")
            page.locator("[name=km]").fill("10")
            page.locator("[name=trips]").select_option("2")
            page.get_by_role("button", name="Add leg").click()
            page.locator("[name=mode]").nth(1).select_option("bus")
            page.locator("[name=km]").nth(1).fill("5")
            expect(page.locator("#journey-preview")).to_contain_text("2.384")
            nav("attendance")
            expect(page.get_by_role("dialog", name="Discard unsaved changes?")).to_be_visible()
            page.get_by_role("dialog").get_by_role("button", name="Cancel").click()
            expect(page.locator("[name=km]").first).to_have_value("10")
            shot("travel-preview.png")
            page.get_by_role("button", name="Save journey").click()
            expect(page.locator("#notice")).to_contain_text("Saved successfully")
            nav("attendance")
            page.locator("[name=count]").fill("10")
            page.get_by_role("button", name="Record attendance").click()
            expect(page.locator("#notice")).to_contain_text("Saved successfully")
            nav("economics")
            page.locator("[name=revenue]").fill("1000")
            page.locator("[name=cost]").fill("400")
            page.locator("[name=visitors]").fill("10")
            page.locator("[name=surveyComparable]").check()
            page.get_by_role("button", name="Save financial snapshot").click()
            expect(page.locator("#notice")).to_contain_text("Saved successfully")
            nav("reports")
            expect(page.locator("#content")).to_contain_text("฿600")
            expect(page.locator("#content")).to_contain_text("20%")
            with page.expect_download() as dl:
                page.get_by_role("button", name="Export journeys CSV").click()
            csv = Path(dl.value.path()).read_text()
            assert "0.03421" in csv and "0.10151" in csv and "Test event" in csv
            page.evaluate("window.print = () => {}")
            page.get_by_role("button", name="Print / PDF").click()
            expect(page.locator("#print-report")).to_contain_text("Test event")
            page.emulate_media(media="print")
            expect(page.locator("#print-report")).to_be_visible()
            expect(page.locator("#app")).to_be_hidden()
            pdf = Path(d) / "report.pdf"
            page.pdf(path=str(pdf), format="A4")
            assert pdf.stat().st_size > 1000
            if shutil.which("pdftotext"):
                txt = subprocess.check_output(["pdftotext", str(pdf), "-"]).decode()
                assert (
                    "Test event" in txt and "Synthetic demo" in txt and "Operator token" not in txt
                )
            page.emulate_media(media="screen")
            nav("records")
            row = page.locator(".record-table tbody tr").filter(has_text="Manual")
            row.get_by_role("button", name="Void record").click()
            page.get_by_role("dialog").locator("[name=reason]").fill("Test correction")
            page.get_by_role("button", name="Confirm void").click()
            expect(page.locator("#notice")).to_contain_text("Saved successfully")
            expect(page.locator(".record-table")).to_contain_text("Voided")
            nav("overview")
            expect(page.locator("[data-kpi=manual]")).to_contain_text("0")
            nav("settings")
            page.locator("#theme").select_option("dark")
            expect(page.locator("html")).to_have_attribute("data-theme", "dark")
            control_geometry(("settings", "dark"))
            shot("settings-dark.png")
            page.locator("#theme").focus()
            page.keyboard.press("Tab")
            expect(page.locator("#locale")).to_be_focused()
            page.locator("#locale").select_option("th")
            expect(page.locator("html")).to_have_attribute("lang", "th")
            expect(page.locator("#locale")).to_be_focused()
            control_geometry(("settings", "th"))
            page.locator("#locale").select_option("en")
            page.locator("#theme").select_option("light")
            control_geometry(("settings", "light"))
            shot("settings-light.png")
            routes = [
                "overview",
                "events",
                "attendance",
                "economics",
                "sustainability",
                "travel",
                "cameras",
                "count-history",
                "records",
                "reports",
                "factors",
                "settings",
            ]
            for width, height in [(360, 800), (390, 844), (820, 1180), (1101, 900), (1440, 960)]:
                page.set_viewport_size({"width": width, "height": height})
                for name in routes:
                    nav(name)
                    control_geometry((width, name, "en", "light"))
            nav("settings")
            page.locator("#theme").select_option("dark")
            page.locator("#locale").select_option("th")
            for width, height in [(390, 844), (1101, 900), (1440, 960)]:
                page.set_viewport_size({"width": width, "height": height})
                for name in routes:
                    nav(name)
                    control_geometry((width, name, "th", "dark"))
            nav("settings")
            page.locator("#locale").select_option("en")
            page.locator("#theme").select_option("light")
            page.get_by_role("button", name="Lock workspace", exact=True).click()
            page.get_by_role("dialog").get_by_role("button", name="Lock", exact=True).click()
            expect(page.get_by_role("heading", name="Make every event count.")).to_be_visible()
            assert page.locator(".overview-grid").count() == 0
            page.get_by_role("button", name="Connect workspace").click()
            page.locator("#token").fill("wrong-token-1234567890123456")
            page.get_by_role("button", name="Connect", exact=True).click()
            expect(page.locator("#notice")).to_contain_text("invalid")
            page.locator("#token").fill(TOKEN)
            page.get_by_role("button", name="Connect", exact=True).click()
            expect(page.locator("#event-switch summary")).to_contain_text("First event")
            nav("settings")
            expect(page.locator("#dataset")).to_have_value("live")
            base = {"dataset": "live", "eventId": "first-event", "cameraId": "qa-camera"}
            for source, count in [("entry", 2), ("exit", 8)]:
                response = page.request.post(
                    BASE + "/api/update",
                    headers={"Authorization": "Bearer " + TOKEN},
                    data={**base, "id": "browser-" + source, "source": source, "count": count},
                )
                assert response.ok, response.text()
            nav("overview")
            expect(page.locator("[data-kpi=entries]")).to_have_text("2", timeout=10000)
            expect(page.locator("[data-kpi=exits]")).to_have_text("8", timeout=10000)
            expect(page.locator("[data-kpi=manual]")).to_have_text("0")
            assert not errors, errors
            browser.close()
            print("Browser smoke tests passed.")
    finally:
        proc.terminate()
        proc.wait(timeout=5)
