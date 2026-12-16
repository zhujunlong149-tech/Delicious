"""本机饭友圈。使用登录账号确定帖子归属。"""
from database import connection
from auth import Member, author, session
import time
import base64
from pydantic import field_validator
from typing import Literal

from fastapi import APIRouter, Request, HTTPException
from pydantic import BaseModel, ConfigDict, Field

router = APIRouter(prefix="/api/forum", tags=["饭友圈"])
Board = Literal["晒饭日常", "菜谱分享", "厨房求助", "闲聊茶馆"]


class Comment(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    author: str = Field(min_length=1, max_length=24)
    avatar: str = Field(max_length=12)
    body: str = Field(min_length=1, max_length=3000)
    parent: int = Field(default=0, ge=0)


class Topic(Comment):
    title: str = Field(min_length=1, max_length=80)
    board: Board
    photo: str = Field(default="", max_length=850000, pattern=r"^(?:data:image/jpeg;base64,[A-Za-z0-9+/]+=*)?$")


    @field_validator("photo")
    @classmethod
    def valid_jpeg(cls,value):
        if value:
            raw=base64.b64decode(value.split(",")[1],validate=True)
            if not raw.startswith(bytes.fromhex("ffd8ff")) or not raw.endswith(bytes.fromhex("ffd9")):
                raise ValueError("图片格式错误")
        return value


def ensure(db, tid):
    db.execute("SELECT owner FROM topic WHERE id=%s", (tid,))
    row=db.fetchone()
    if not row:
        raise HTTPException(404, "帖子已不存在")
    return row["owner"]


@router.get("/topics")
def topics(member: Member):
    with connection() as db:
        db.execute("""
            SELECT id,author,avatar,title,board,body,created,
              owner=%(me)s AS mine, photo!='' AS has_photo,
              (SELECT count(*) FROM reply WHERE tid=t.id) AS replies,
              (SELECT count(*) FROM mark WHERE tid=t.id AND kind='like') AS likes,
              EXISTS(SELECT 1 FROM mark WHERE tid=t.id AND owner=%(me)s AND kind='like') AS liked,
              EXISTS(SELECT 1 FROM mark WHERE tid=t.id AND owner=%(me)s AND kind='save') AS saved,
              EXISTS(SELECT 1 FROM reply WHERE tid=t.id AND owner=%(me)s) AS joined
            FROM topic t ORDER BY created DESC,id DESC""", {"me":member})
        return [dict(row) for row in db.fetchall()]


@router.post("/topics", status_code=201)
def publish(post: Topic, member: Member):
    with connection() as db:
        db.execute("""INSERT INTO topic(owner,author,avatar,title,board,body,photo,created)
            VALUES(%s,%s,%s,%s,%s,%s,%s,%s)""",(member,*author(db,member),post.title,post.board,
            post.body,post.photo,int(time.time())))
        return db.lastrowid


@router.get("/topics/{tid}")
def detail(tid:int, member: Member):
    with connection() as db:
        owner=ensure(db,tid)
        db.execute("""SELECT id,author,avatar,body,parent,created,owner=%s AS mine,
           owner=%s AND owner!='' AS original FROM reply WHERE tid=%s ORDER BY id""",(member,owner,tid))
        return {"answers":[dict(row) for row in db.fetchall()]}


@router.get("/topics/{tid}/photo")
def image(tid:int,request:Request):
    if not session(request):
        raise HTTPException(401,"请先登录")
    from fastapi.responses import Response
    with connection() as db:
        db.execute("SELECT photo FROM topic WHERE id=%s",(tid,))
        row=db.fetchone()
        if not row or not row["photo"]:
            raise HTTPException(404)
        return Response(base64.b64decode(row["photo"].split(",")[1]),media_type="image/jpeg",headers={"Cache-Control":"private,no-store"})


@router.post("/topics/{tid}/replies",status_code=201)
def reply(tid:int, comment:Comment, member:Member):
    with connection() as db:
        ensure(db,tid)
        if comment.parent and not db.execute("SELECT 1 FROM reply WHERE tid=%s AND id=%s",
                                             (tid,comment.parent)):
            raise HTTPException(409,"被回复的楼层已不存在")
        db.execute("INSERT INTO reply VALUES(NULL,%s,%s,%s,%s,%s,%s,%s)",
            (tid,member,*author(db,member),comment.body,comment.parent,int(time.time())))
        return db.lastrowid


@router.put("/topics/{tid}/{kind}")
def mark(tid:int, kind:Literal["like","save"], active:bool, member:Member):
    with connection() as db:
        ensure(db,tid)
        sql="INSERT IGNORE INTO mark VALUES(%s,%s,%s)" if active else "DELETE FROM mark WHERE tid=%s AND owner=%s AND kind=%s"
        db.execute(sql,(tid,member,kind))
    return True


@router.delete("/topics/{tid}")
def remove(tid:int,member:Member):
    with connection() as db:
        if ensure(db,tid)!=member:
            raise HTTPException(403,"只能删除自己发布的帖子")
        db.execute("DELETE FROM topic WHERE id=%s",(tid,))
    return True



