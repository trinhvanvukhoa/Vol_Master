import asyncio
import json
import os
import socket
import subprocess
import sys
import time
from pathlib import Path

from playwright.async_api import async_playwright

SCRIPT_DIR = Path(__file__).parent
CONFIG_PATH = SCRIPT_DIR / "config.json"
CDP_PORT = 9222


def load_config() -> dict:
    with open(CONFIG_PATH, encoding="utf-8") as f:
        return json.load(f)


def save_config(cfg: dict):
    with open(CONFIG_PATH, "w", encoding="utf-8") as f:
        json.dump(cfg, f, indent=2, ensure_ascii=False)
        f.write("\n")


def _port_open(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        return s.connect_ex(("127.0.0.1", port)) == 0


def _chrome_is_running() -> bool:
    r = subprocess.run(["pgrep", "-x", "Google Chrome"],
                       capture_output=True)
    return r.returncode == 0


def _chrome_has_debug_flag() -> bool:
    r = subprocess.run(
        ["ps", "ax", "-o", "args="],
        capture_output=True, text=True,
    )
    return "Google Chrome" in r.stdout and "--remote-debugging-port" in r.stdout


# ─── Connect to existing Chrome ────────────────────────────────────────────

async def connect_via_cdp():
    p = await async_playwright().start()
    browser = await p.chromium.connect_over_cdp(f"http://localhost:{CDP_PORT}")
    pages = browser.contexts[0].pages if browser.contexts else []
    if not pages:
        print("  Không tìm thấy tab nào.")
        sys.exit(1)
    return p, browser, pages


# ─── Launch fresh browser ──────────────────────────────────────────────────

async def launch_fresh():
    p = await async_playwright().start()
    browser = await p.chromium.launch(headless=False)
    page = await browser.new_page()
    return p, browser, [page]


# ─── Select page from list ─────────────────────────────────────────────────

def pick_page(pages):
    print(f"\n Đã tìm thấy {len(pages)} tab:")
    for i, pg in enumerate(pages):
        title = pg.url.split("/")[2] if pg.url else "(no url)"
        print(f"  [{i}] {title} — {pg.url[:90]}")
    if len(pages) == 1:
        return pages[0]
    idx = input("Chọn tab (số): ").strip()
    return pages[int(idx)]


# ─── Main ──────────────────────────────────────────────────────────────────

async def main():
    print("=" * 55)
    print("  CAO THANG QUIZ AUTOMATION TOOL")
    print("=" * 55)

    # --- Chế độ kết nối ---
    if _chrome_is_running() and _chrome_has_debug_flag():
        print("\n Tìm thấy Chrome với cổng debug. Đang kết nối …")
        p, browser, pages = await connect_via_cdp()
    elif _port_open(CDP_PORT):
        print("\n Cổng 9222 đang mở. Đang kết nối …")
        p, browser, pages = await connect_via_cdp()
    else:
        print("\n" + "─" * 55)
        print("  Chrome chưa có cổng debug.")
        print("  Bạn muốn dùng cách nào?")
        print()
        print("  [1] Mở TRÌNH DUYỆT MỚI (đăng nhập lại, đơn giản nhất)")
        print("  [2] DÙNG CHROME HIỆN TẠI (tự chạy 1 lệnh, giữ tab cũ)")
        print()
        choice = input("Chọn (1 hoặc 2): ").strip()

        if choice == "1":
            print("\n Đang mở trình duyệt mới …")
            p, browser, pages = await launch_fresh()
            print("\n  Đăng nhập vào tài khoản trong cửa sổ mới rồi quay lại đây.")
            input("  Nhấn Enter khi đã vào trang bài tập …")

        elif choice == "2":
            print("\n" + "─" * 55)
            print("  Tôi sẽ đóng Chrome và mở lại với cờ debug.")
            print("  Chrome sẽ khởi động lại — mọi tab cũ sẽ được phục hồi.")
            print()
            ans = input("  Tiếp tục? (y/N): ").strip().lower()
            if ans != "y":
                print("  Huỷ.")
                sys.exit(1)

            # Tắt Chrome
            print("  Đang đóng Chrome …")
            subprocess.run(["osascript", "-e",
                            'tell app "Google Chrome" to quit'],
                           capture_output=True)
            for _ in range(30):
                if not _chrome_is_running():
                    break
                time.sleep(0.5)
            if _chrome_is_running():
                subprocess.run(["pkill", "-9", "-x", "Google Chrome"],
                               capture_output=True)
                time.sleep(1)

            # Mở lại với debug
            chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
            subprocess.Popen(
                [chrome, f"--remote-debugging-port={CDP_PORT}"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            print("  Đang đợi Chrome khởi động …")
            for _ in range(60):
                if _port_open(CDP_PORT):
                    break
                time.sleep(0.5)

            if not _port_open(CDP_PORT):
                print("  Không thể mở Chrome với cổng debug.")
                print("  Hãy chạy thủ công lệnh này trong Terminal:")
                print(f'  {chrome} --remote-debugging-port={CDP_PORT} &')
                sys.exit(1)

            print("  Đã kết nối. Đăng nhập vào trang học tập rồi quay lại.")
            input("  Nhấn Enter khi đã vào trang bài tập …")
            p, browser, pages = await connect_via_cdp()

        else:
            sys.exit(1)

    page = pick_page(pages)
    config = load_config()
    selectors = config["selectors"]

    # --- Menu ---
    while True:
        print("\n" + "─" * 55)
        print("  1  Đọc câu hỏi")
        print("  2  Chọn đáp án (nhập số)")
        print("  3  Chuyển câu")
        print("  4  Tự động (từng câu một)")
        print("  5  Inspect selector trên trang")
        print("  6  Cấu hình selector")
        print("  0  Thoát")
        print("─" * 55)

        cmd = input("Chọn: ").strip()

        if cmd == "1":
            sel = selectors["question"]
            el = page.locator(sel).first
            txt = await el.text_content()
            print(f"\nCâu hỏi: {(txt or '').strip()}")
            print(f"\nĐáp án:")
            els = page.locator(selectors["choices"])
            for i in range(await els.count()):
                print(f"  [{i+1}] {(await els.nth(i).text_content() or '').strip()}")

        elif cmd == "2":
            els = page.locator(selectors["choices"])
            for i in range(await els.count()):
                print(f"  [{i+1}] {(await els.nth(i).text_content() or '').strip()}")
            ans = input("Chọn số: ").strip()
            if ans.isdigit():
                idx = int(ans) - 1
                await page.locator(selectors["choices"]).nth(idx).click()
                print(f" Đã chọn #{idx+1}")

        elif cmd == "3":
            try:
                await page.locator(selectors["next_button"]).first.click()
                print(" Đã chuyển câu.")
                await asyncio.sleep(0.5)
            except Exception as e:
                print(f" Lỗi: {e}")

        elif cmd == "4":
            print(" Nhập số đáp án đúng cho mỗi câu. Enter = bỏ qua, q = thoát.\n")
            try:
                while True:
                    sel = selectors["question"]
                    q = await page.locator(sel).first.text_content()
                    print("\n" + "─" * 45)
                    print(f" {q.strip() if q else '(trống)'}")
                    els = page.locator(selectors["choices"])
                    for i in range(await els.count()):
                        print(f"  [{i+1}] {(await els.nth(i).text_content() or '').strip()}")
                    ans = input("\nĐáp án đúng số: ").strip()
                    if ans == "q":
                        break
                    if ans.isdigit():
                        idx = int(ans) - 1
                        await page.locator(selectors["choices"]).nth(idx).click()
                    try:
                        await page.locator(selectors["next_button"]).first.click()
                        await asyncio.sleep(0.5)
                    except Exception:
                        print(" Hết bài!")
                        break
            except KeyboardInterrupt:
                pass

        elif cmd == "5":
            print()
            for key, sel in selectors.items():
                count = await page.locator(sel).count()
                print(f"  {key:20s} → {count} kết quả (selector: {sel})")

        elif cmd == "6":
            for key, sel in selectors.items():
                print(f"  {key}: {sel}")
            k = input("Tên selector muốn sửa: ").strip()
            if k in selectors:
                v = input(f"  {k} mới: ").strip()
                if v:
                    config["selectors"][k] = v
                    save_config(config)
                    selectors[k] = v
                    print(" Đã lưu.")

        elif cmd == "0":
            break

    await browser.close()
    await p.stop()
    print(" Đã kết thúc.")


if __name__ == "__main__":
    asyncio.run(main())
