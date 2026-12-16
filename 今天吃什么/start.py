"""本机启动入口。前后端使用同一端口，保留原站点的浏览器数据。"""
from pathlib import Path
import os
import subprocess
import sys
import threading
import time
import webbrowser
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parent
python=ROOT/(".venv/Scripts/python.exe" if os.name=="nt" else ".venv/bin/python")
if not python.exists():
    python=Path(sys.executable)
port=int(os.getenv("PORT","5173"))
url=f"http://127.0.0.1:{port}/"


def open_ready():
    for _ in range(40):
        try:
            with urlopen(url+"api/health",timeout=1):
                webbrowser.open(url)
                return
        except OSError:
            time.sleep(.4)


if __name__=="__main__":
    subprocess.run([str(python),"database.py"],cwd=ROOT/"backend",check=True)
    if not os.getenv("MEAL_NO_BROWSER"):
        threading.Thread(target=open_ready,daemon=True).start()
    os.chdir(ROOT/"backend")
    subprocess.run([str(python),"-m","uvicorn","main:app","--host","127.0.0.1","--port",str(port),"--no-proxy-headers"],check=True)

