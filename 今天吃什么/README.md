# 今天吃什么 · 第 1 步

用 VS Code 打开 今天吃什么 整个目录，按 Ctrl+Shift+B 启动。也可以在项目目录运行 python start.py。用 Ctrl+C 停止。修改 Python 后重新启动，修改网页后刷新。

前端 http://127.0.0.1:5173/ 使用独立的静态服务。后端 http://127.0.0.1:8000/docs 提供接口文档。浏览器通过 frontend/app.js 调用 backend/main.py 的 GET /api/health。只检查 API，不访问 MySQL。

当前电脑可复用工作区已有的 Python 3.12 环境。移动目录或更换电脑时，在项目根目录用 Windows PowerShell 建立自己的环境（优先使用 .venv）。

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
python start.py
```

页面结构和样式分别放在 frontend/index.html 和 frontend/style.css。当前未引入 Vue，也没有菜谱、用户或数据库业务逻辑。

