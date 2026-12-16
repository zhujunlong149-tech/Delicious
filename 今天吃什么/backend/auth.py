"""用户名、密码与服务端会话。旧浏览器凭据仅用于首次注册绑定。"""
import hashlib
import os
import json
import secrets
import time
from collections import deque
from threading import Lock
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from pymysql.err import IntegrityError

from database import connection, encode

COOKIE = "meal_session"
TTL = 7 * 86400
attempts = {}
lock = Lock()


def check_client(request: Request):
    if not request.headers.get("X-Meal-Session"):
        raise HTTPException(403, "请从网站访问")


router = APIRouter(prefix="/api/auth", tags=["账号"], dependencies=[Depends(check_client)])


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def password_hash(password, salt):
    return hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=2**15, r=8, p=1,
                          maxmem=64*1024*1024, dklen=32).hex()


def session(request):
    token = request.cookies.get(COOKIE, "")
    if not token:
        return None
    with connection() as c:
        c.execute("""SELECT s.owner,a.username FROM login_sessions s JOIN accounts a ON s.owner=a.owner
                     WHERE s.token_hash=%s AND s.expires>%s""", (digest(token), int(time.time())))
        row = c.fetchone()
    if row:
        row["tag"] = digest("tab:"+token)
    return row


def identity(request: Request):
    row = session(request)
    if not row or request.headers.get("X-Meal-Session") != row["tag"]:
        raise HTTPException(401, "登录已过期或账号已切换，请重新登录")
    return row["owner"]


Member = Annotated[str, Depends(identity)]


def start(c, owner, response, request):
    now = int(time.time())
    token = secrets.token_urlsafe(32)
    c.execute("DELETE FROM login_sessions WHERE expires<=%s OR token_hash=%s",
              (now, digest(request.cookies.get(COOKIE, ""))))
    c.execute("INSERT INTO login_sessions(token_hash,owner,expires) VALUES(%s,%s,%s)",
              (digest(token),owner,now+TTL))
    response.set_cookie(COOKIE,token,httponly=True,samesite="strict",max_age=TTL,
                        secure=os.getenv("MEAL_ENV")=="production" or request.url.scheme=="https",path="/api")
    return {"ok":True}


class Credentials(BaseModel):
    username: str = Field(min_length=3,max_length=24,pattern=r"^[a-zA-Z0-9_一-龥]+$")
    password: str = Field(min_length=8,max_length=128)


class Register(Credentials):
    legacy: str | None = Field(default=None,pattern="^[0-9a-f]{64}$")


class Change(BaseModel):
    current: str = Field(min_length=8,max_length=128)
    password: str = Field(min_length=8,max_length=128)


def throttle(request):
    now=time.monotonic()
    with lock:
        hits=attempts.setdefault(request.client.host,deque())
        while hits and hits[0]<now-60:
            hits.popleft()
        if len(hits)>=15:
            raise HTTPException(429,"操作过于频繁，请一分钟后重试")
        hits.append(now)


@router.get("/session")
def current(request:Request,response:Response):
    response.headers["Cache-Control"]="no-store"
    row=session(request)
    return {"username":row["username"],"tag":row["tag"]} if row else {}


@router.post("/register",status_code=201)
def register(data:Register,request:Request,response:Response):
    throttle(request)
    if not data.password.strip():
        raise HTTPException(422,"密码不能全为空格")
    if data.legacy and os.getenv("MEAL_ENV")=="production":
        raise HTTPException(403,"线上不支持本机旧数据绑定")
    owner=digest(data.legacy) if data.legacy else secrets.token_hex(32)
    salt=secrets.token_hex(16)
    hashed=password_hash(data.password,salt)
    try:
        with connection() as c:
            if data.legacy:
                c.execute("SELECT owner FROM members WHERE owner=%s FOR UPDATE",(owner,))
                if not c.fetchone():
                    raise HTTPException(409,"找不到旧数据，请取消绑定后注册")
                c.execute("SELECT owner FROM accounts WHERE owner=%s",(owner,))
                if c.fetchone():
                    raise HTTPException(409,"旧数据已绑定，请登录原账号或取消绑定")
            else:
                c.execute("INSERT INTO members(owner,revision) VALUES(%s,1)",(owner,))
            c.execute("INSERT INTO accounts(owner,username,salt,pw_hash) VALUES(%s,%s,%s,%s)",
                      (owner,data.username,salt,hashed))
            c.execute("INSERT IGNORE INTO member_data(owner,section,payload) VALUES(%s,'profile',%s)",
                      (owner,encode({"name":data.username[:16],"avatar":"饭","bio":"一日三餐，记录喜欢的味道。"})))
            return start(c,owner,response,request)
    except IntegrityError:
        raise HTTPException(409,"用户名已被注册，请换一个")


@router.post("/login")
def login(data:Credentials,request:Request,response:Response):
    throttle(request)
    with connection() as c:
        c.execute("SELECT owner,salt,pw_hash FROM accounts WHERE username=%s",(data.username,))
        row=c.fetchone()
        hashed=password_hash(data.password,row["salt"] if row else "00"*16)
        if not row or not secrets.compare_digest(hashed,row["pw_hash"]):
            raise HTTPException(401,"用户名或密码不正确")
        c.execute("SELECT pw_hash FROM accounts WHERE owner=%s FOR UPDATE",(row["owner"],))
        if c.fetchone()["pw_hash"]!=row["pw_hash"]:
            raise HTTPException(401,"密码已更改，请重新登录")
        return start(c,row["owner"],response,request)


@router.post("/logout")
def logout(member:Member,request:Request,response:Response):
    with connection() as c:
        c.execute("DELETE FROM login_sessions WHERE token_hash=%s",(digest(request.cookies[COOKIE]),))
    response.delete_cookie(COOKIE,path="/api")
    return {"ok":True}


@router.post("/password")
def change_password(data:Change,member:Member,request:Request,response:Response):
    throttle(request)
    if data.password==data.current or not data.password.strip():
        raise HTTPException(400,"请输入与原密码不同的新密码")
    with connection() as c:
        c.execute("SELECT salt,pw_hash FROM accounts WHERE owner=%s FOR UPDATE",(member,))
        row=c.fetchone()
        if not secrets.compare_digest(password_hash(data.current,row["salt"]),row["pw_hash"]):
            raise HTTPException(400,"原密码不正确")
        salt=secrets.token_hex(16)
        c.execute("UPDATE accounts SET salt=%s,pw_hash=%s WHERE owner=%s",
                  (salt,password_hash(data.password,salt),member))
        c.execute("DELETE FROM login_sessions WHERE owner=%s",(member,))
        return start(c,member,response,request)


def author(c,owner):
    c.execute("SELECT payload FROM member_data WHERE owner=%s AND section='profile'",(owner,))
    profile=json.loads((c.fetchone() or {}).get("payload","{}"))
    return str(profile.get("name") or "饭友")[:16],str(profile.get("avatar") or "饭")[:12]
