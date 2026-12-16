"""同源提供网页和 API。生产模式在反向代理后运行。"""
import os
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from database import ROOT, connection
from auth import router as auth_router
from forum import router as forum_router
from library import router as library_router
from publications import router as publications_router

production = os.getenv("MEAL_ENV") == "production"
app = FastAPI(title="今天吃什么", version="1.0", redoc_url=None,
              docs_url=None if production else "/docs",
              openapi_url=None if production else "/openapi.json")


@app.exception_handler(RequestValidationError)
async def invalid(request, exc):
    return JSONResponse({"detail":"输入格式不符合要求，请检查必填项和长度"},status_code=422)


@app.middleware("http")
async def headers(request: Request, call_next):
    length=request.headers.get("content-length","0")
    if not length.isdigit() or int(length)>16*1024*1024:
        return JSONResponse({"detail":"单次上传超过 16 MB"},status_code=413)
    response=await call_next(request)
    response.headers["Cache-Control"]="no-store" if request.url.path.startswith("/api/") else "no-cache"
    response.headers["X-Content-Type-Options"]="nosniff"
    response.headers["Referrer-Policy"]="no-referrer"
    response.headers["Content-Security-Policy"]=(
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data: blob: https://*.douguo.com; object-src 'none'; "
        "frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
    ) if production or request.url.path!="/docs" else "frame-ancestors 'none'"
    return response


@app.get("/api/health")
def health():
    with connection() as c:
        c.execute("SELECT 1 FROM recipes LIMIT 1")
    return {"status":"ok","database":"mysql"}


for router in (auth_router,forum_router,library_router,publications_router):
    app.include_router(router)
app.mount("/",StaticFiles(directory=ROOT.parent/"frontend",html=True),name="frontend")
