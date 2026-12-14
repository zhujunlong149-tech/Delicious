"""本机饭友圈。浏览器持有随机身份，数据库只记录其摘要。"""
from contextlib import contextmanager
import hashlib
import os
from pathlib import Path
import sqlite3
import time
from typing import Annotated, Literal

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field

router = APIRouter(prefix="/api/forum", tags=["饭友圈"])
DB = Path(os.getenv("MEAL_FORUM_DB", Path(__file__).with_name("forum.sqlite3")))
Member = Annotated[str, Header(alias="X-Forum-Member", pattern="^[0-9a-f]{64}$")]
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
    recipe: str = Field(default="", max_length=4500)


SCHEMA = """
CREATE TABLE IF NOT EXISTS topic (
 id INTEGER PRIMARY KEY AUTOINCREMENT, owner TEXT, author TEXT, avatar TEXT, title TEXT,
 board TEXT, body TEXT, photo TEXT, recipe TEXT, created INTEGER, dish TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS reply (
 id INTEGER PRIMARY KEY AUTOINCREMENT, tid INTEGER REFERENCES topic(id) ON DELETE CASCADE,
 owner TEXT, author TEXT, avatar TEXT, body TEXT, parent INTEGER, created INTEGER
);
CREATE TABLE IF NOT EXISTS mark (
 tid INTEGER REFERENCES topic(id) ON DELETE CASCADE, owner TEXT, kind TEXT,
 PRIMARY KEY(tid,owner,kind)
);
CREATE TABLE IF NOT EXISTS initialized (version INTEGER PRIMARY KEY);
"""


def initialize(db):
    db.executescript(SCHEMA)
    if not db.execute("INSERT OR IGNORE INTO initialized VALUES(1)").rowcount:
        return
    examples = [
        ("小葱拌饭","🍙","晒饭日常","两个人的晚饭，糖醋排骨配什么素菜？",
         "排骨刚收好汁，留了一点汤汁拌饭。冰箱里还有西兰花和黄瓜，大家更喜欢哪种搭配？","糖醋排骨",["拍黄瓜！加一点蒜和米醋，正好解腻。","我会选白灼西兰花，省一个炒锅。"]),
        ("南瓜同学","🎃","厨房求助","番茄炒蛋，你们先炒蛋还是先炒番茄？",
         "想做出蛋嫩、汤汁又浓的效果。我的番茄还没出汁，鸡蛋就已经老了，求个详细顺序。","",["先把蛋炒到刚凝固盛出来，番茄炒出汁再把蛋倒回去。","番茄切小丁，锅里撒一点盐。","我会留一半切块，口感更丰富。"]),
        ("阿禾的厨房","🥬","菜谱分享","下班十二分钟，做一盘脆嫩的蒜蓉西兰花",
         "今天分享我常做的快手菜。蒜末分两次放，最后一半在出锅前加，蒜香会更明显。","蒜蓉西兰花",["试了这个方法，配米饭很好吃！"]),
        ("晚风吹饭香","🍜","闲聊茶馆","有没有一道菜，一吃就想起小时候？",
         "我家的是葱烧豆腐。每次听到锅里滋啦一声，就知道该摆碗筷了。","",["我妈做的红烧肉，第二天热了更好吃。"]),
        ("小满","🍅","晒饭日常","周末给家人做了一锅可乐鸡翅",
         "煎到两面微黄再焖，最后几分钟守着锅收汁。大家都说这次比上回好吃。","可乐鸡翅",[]),
    ]
    now = int(time.time())
    for i,(name,avatar,board,title,body,dish,answers) in enumerate(examples):
        created = now - (30+i*95)*60
        tid = db.execute("INSERT INTO topic VALUES(NULL,'',?,?,?,?,?,'','',?,?)",
                         (name,avatar,title,board,body,created,dish)).lastrowid
        for j,answer in enumerate(answers):
            db.execute("INSERT INTO reply VALUES(NULL,?,'',?,?,?,0,?)",
                       (tid,examples[(i+j+1)%5][0],examples[(i+j+1)%5][1],answer,created+300*(j+1)))


@contextmanager
def connection():
    db = sqlite3.connect(DB,timeout=8)
    db.row_factory = sqlite3.Row
    try:
        db.execute("PRAGMA foreign_keys=ON")
        with db:
            initialize(db)
            yield db
    finally:
        db.close()


def uid(member):
    return hashlib.sha256(member.encode()).hexdigest()


def ensure(db, tid):
    row = db.execute("SELECT owner FROM topic WHERE id=?", (tid,)).fetchone()
    if not row:
        raise HTTPException(404, "帖子已不存在")
    return row[0]


@router.get("/topics")
def topics(member: Member):
    with connection() as db:
        rows = db.execute("""
            SELECT id,author,avatar,title,board,body,created,dish,
              owner=:me AS mine, owner='' AS demo, photo!='' AS has_photo, recipe!='' AS has_recipe,
              (SELECT count(*) FROM reply WHERE tid=t.id) AS replies,
              (SELECT count(*) FROM mark WHERE tid=t.id AND kind='like') AS likes,
              EXISTS(SELECT 1 FROM mark WHERE tid=t.id AND owner=:me AND kind='like') AS liked,
              EXISTS(SELECT 1 FROM mark WHERE tid=t.id AND owner=:me AND kind='save') AS saved,
              EXISTS(SELECT 1 FROM reply WHERE tid=t.id AND owner=:me) AS joined
            FROM topic t ORDER BY created DESC,id DESC""", {"me":uid(member)})
        return [dict(row) for row in rows]


@router.post("/topics", status_code=201)
def publish(post: Topic, member: Member):
    with connection() as db:
        return db.execute("""INSERT INTO topic(owner,author,avatar,title,board,body,photo,recipe,created)
            VALUES(?,?,?,?,?,?,?,?,?)""",(uid(member),post.author,post.avatar,post.title,post.board,
            post.body,post.photo,post.recipe,int(time.time()))).lastrowid


@router.get("/topics/{tid}")
def detail(tid:int, member: Member):
    with connection() as db:
        owner=ensure(db,tid)
        recipe=db.execute("SELECT recipe FROM topic WHERE id=?",(tid,)).fetchone()[0]
        rows=db.execute("""SELECT id,author,avatar,body,parent,created,owner=? AS mine, owner='' AS demo,
           owner=? AND owner!='' AS original FROM reply WHERE tid=? ORDER BY id""",(uid(member),owner,tid))
        return {"recipe":recipe,"answers":[dict(row) for row in rows]}


@router.get("/topics/{tid}/photo")
def image(tid:int):
    import base64
    from fastapi.responses import Response
    with connection() as db:
        row=db.execute("SELECT photo FROM topic WHERE id=?",(tid,)).fetchone()
        if not row or not row[0]:
            raise HTTPException(404)
        return Response(base64.b64decode(row[0].split(",")[1]),media_type="image/jpeg")


@router.post("/topics/{tid}/replies",status_code=201)
def reply(tid:int, comment:Comment, member:Member):
    with connection() as db:
        ensure(db,tid)
        if comment.parent and not db.execute("SELECT 1 FROM reply WHERE tid=? AND id=?",
                                             (tid,comment.parent)).fetchone():
            raise HTTPException(409,"被回复的楼层已不存在")
        return db.execute("INSERT INTO reply VALUES(NULL,?,?,?,?,?,?,?)",
            (tid,uid(member),comment.author,comment.avatar,comment.body,comment.parent,int(time.time()))).lastrowid


@router.put("/topics/{tid}/{kind}")
def mark(tid:int, kind:Literal["like","save"], active:bool, member:Member):
    with connection() as db:
        ensure(db,tid)
        sql="INSERT OR IGNORE INTO mark VALUES(?,?,?)" if active else "DELETE FROM mark WHERE tid=? AND owner=? AND kind=?"
        db.execute(sql,(tid,uid(member),kind))
    return True


@router.delete("/topics/{tid}")
def remove(tid:int,member:Member):
    with connection() as db:
        if ensure(db,tid)!=uid(member):
            raise HTTPException(403,"只能删除自己发布的帖子")
        db.execute("DELETE FROM topic WHERE id=?",(tid,))
    return True

