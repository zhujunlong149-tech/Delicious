"""菜谱分享网站的 API 入口。"""
from fastapi import FastAPI
from forum import router as forum_router
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="菜谱分享网站", version="0.1.0")

# 开发期间，前端和后端使用不同端口。
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://127.0.0.1:5173", "http://localhost:5173"],
    allow_methods=["GET","POST","PUT","DELETE"],
    allow_headers=["Content-Type","X-Forum-Member"],
)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


app.include_router(forum_router)
