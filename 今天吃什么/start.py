"""仅供 Windows 本地开发。在两个独立进程中运行网页和 API。"""
import subprocess
import sys
import time
import webbrowser
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parent
python = ROOT / ".venv/Scripts/python.exe"
if not python.exists():
    python = Path.home() / "Documents/Codex/2026-12-13/co/work/env/Scripts/python.exe"
if not python.exists():
    python = Path(sys.executable)


def start():
    children = []
    try:
        for folder, args in [
            ("backend", ["uvicorn", "main:app", "--host", "127.0.0.1", "--port", "8000"]),
            ("frontend", ["http.server", "5173", "--bind", "127.0.0.1"]),
        ]:
            children.append(subprocess.Popen([str(python), "-m", *args], cwd=ROOT / folder))
        ready = False
        while all(p.poll() is None for p in children):
            if not ready:
                try:
                    for url in ["http://127.0.0.1:8000/api/health", "http://127.0.0.1:5173/"]:
                        with urlopen(url, timeout=1) as response:
                            response.read()
                    ready = True
                    webbrowser.open("http://127.0.0.1:5173/")
                except OSError:
                    pass
            time.sleep(0.5)
        raise SystemExit("服务退出，请查看上方的错误信息。")
    except KeyboardInterrupt:
        pass
    finally:
        for child in children:
            if child.poll() is None:
                child.terminate()
            child.wait()


if __name__ == "__main__":
    start()

