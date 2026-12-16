"""独立的本机审核页面，不挂载到用户端 API。"""
import json
import os
import secrets
import socket
import threading
import webbrowser
import uvicorn
from fastapi import FastAPI, Header, HTTPException, Depends
from fastapi.responses import HTMLResponse
from pydantic import BaseModel
from database import connection, ROOT
from publications import review

key=os.getenv("REVIEW_KEY") or secrets.token_urlsafe(32)
app=FastAPI(docs_url=None,redoc_url=None,openapi_url=None)


def admin(x_review:str=Header()):
    if not secrets.compare_digest(x_review,key):
        raise HTTPException(403)


@app.get("/",response_class=HTMLResponse)
def page():
    return (ROOT/"review.html").read_text("utf8")


@app.get("/queue",dependencies=[Depends(admin)])
def queue():
    with connection() as c:
        c.execute("SELECT id,stamp,author,snapshot,to_forum FROM publications WHERE status='pending'")
        return [{**row,"snapshot":json.loads(row["snapshot"])} for row in c.fetchall()]


@app.get("/moderation",dependencies=[Depends(admin)])
def moderation():
    with connection() as c:
        c.execute("SELECT id,title,body,author FROM topic ORDER BY id DESC LIMIT 100")
        posts=list(c.fetchall())
        c.execute("SELECT id,tid,body,author FROM reply ORDER BY id DESC LIMIT 100")
        return {"topic":posts,"reply":list(c.fetchall())}


@app.delete("/moderation/{kind}/{ident}",dependencies=[Depends(admin)])
def moderate(kind:str,ident:int):
    if kind not in ("topic","reply"):
        raise HTTPException(404)
    with connection() as c:
        if kind=="reply":
            c.execute("UPDATE reply SET parent=0 WHERE parent=%s",(ident,))
        c.execute(f"DELETE FROM {kind} WHERE id=%s",(ident,))
        if not c.rowcount:
            raise HTTPException(404,"内容不存在")
    return True


class Decision(BaseModel):
    id:str
    stamp:str
    approve:bool
    reason:str=""


@app.post("/queue",dependencies=[Depends(admin)])
def decide(d:Decision):
    review(d.id,d.stamp,d.approve,d.reason.strip())
    return True


if __name__=="__main__":
    with socket.socket() as sock:
        sock.bind(("127.0.0.1",0))
        port=sock.getsockname()[1]
        threading.Timer(1,webbrowser.open,args=[f"http://127.0.0.1:{port}/#{key}"]).start()
        uvicorn.Server(uvicorn.Config(app,log_level="warning")).run(sockets=[sock])

