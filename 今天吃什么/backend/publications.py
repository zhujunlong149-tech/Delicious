"""个人草稿和公开副本分离。状态仅由服务端维护。"""
import json
import time
import uuid
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from database import encode, connection
from auth import Member

router=APIRouter(prefix="/api", tags=["公开菜谱"])


class Recipe(BaseModel):
    name: str = Field(min_length=1,max_length=48)
    ingredients: str = Field(min_length=1,max_length=2000)
    steps: str = Field(min_length=1,max_length=2000)
    minutes: int = Field(ge=1,le=1440)
    photo: str = Field(default="",max_length=850000,pattern=r"^(?:data:image/jpeg;base64,[A-Za-z0-9+/]+=*)?$")


def share(c,row):
    d=json.loads(row["snapshot"])
    body=f"用时 {d['minutes']} 分钟\n\n食材与用量\n{d['ingredients']}\n\n制作步骤\n{d['steps']}"
    c.execute("""INSERT INTO topic(owner,author,avatar,title,board,body,photo,created)
                 VALUES(%s,%s,%s,%s,'菜谱分享',%s,%s,%s)""",
              (row["owner"],row["author"],row["avatar"],d["name"],body,d["photo"],int(time.time())))
    c.execute("UPDATE publications SET tid=%s WHERE id=%s",(c.lastrowid,row["id"]))


def reconcile(c,owner,recipes):
    c.execute("SELECT * FROM publications WHERE owner=%s FOR UPDATE",(owner,))
    existing={r["local_id"]:r for r in c.fetchall()}
    c.execute("SELECT payload FROM member_data WHERE owner=%s AND section='profile'",(owner,))
    profile=json.loads((c.fetchone() or {}).get("payload","{}"))
    author=str(profile.get("name") or "饭友")[:24]
    avatar=str(profile.get("avatar") or "饭")[:12]
    for d in recipes:
        if not isinstance(d,dict):
            raise HTTPException(422,"菜谱格式错误")
        mode=d.get("visibility","private")
        if mode=="private":
            continue
        local=d.get("id")
        if mode not in ("public","forum") or not isinstance(local,str) or not 1<=len(local)<=64:
            raise HTTPException(422,"发布设置无效")
        try:
            snapshot=Recipe.model_validate(d).model_dump()
        except ValueError:
            raise HTTPException(422,"请检查菜谱内容和照片")
        old=existing.pop(local,None)
        to_forum=mode=="forum"
        if old and json.loads(old["snapshot"])==snapshot and old["attempt"]==d.get("attempt",""):
            if bool(old["to_forum"])!=to_forum:
                c.execute("UPDATE publications SET to_forum=%s WHERE id=%s",(to_forum,old["id"]))
                if not to_forum and old["tid"]:
                    c.execute("DELETE FROM topic WHERE id=%s",(old["tid"],))
                elif to_forum and old["status"]=="approved":
                    share(c,old)
            continue
        if old and old["tid"]:
            c.execute("DELETE FROM topic WHERE id=%s",(old["tid"],))
        ident=old["id"] if old else "pub"+uuid.uuid4().hex
        c.execute("""INSERT INTO publications
            (id,owner,local_id,author,avatar,snapshot,to_forum,attempt,stamp)
            VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s)
            ON DUPLICATE KEY UPDATE author=%s,avatar=%s,snapshot=%s,to_forum=%s,attempt=%s,
            stamp=%s,status='pending',reason='',published=NULL,tid=NULL""",
            (ident,owner,local)+2*(author,avatar,encode(snapshot),to_forum,str(d.get("attempt",""))[:64],uuid.uuid4().hex))
    for row in existing.values():
        if row["tid"]:
            c.execute("DELETE FROM topic WHERE id=%s",(row["tid"],))
        c.execute("DELETE FROM publications WHERE id=%s",(row["id"],))


@router.get("/publications")
def listing(member:Member):
    owner=member
    with connection() as c:
        c.execute("""SELECT * FROM publications WHERE status='approved' OR owner=%s
                     ORDER BY published DESC,id""",(owner,))
        result=[]
        for row in c.fetchall():
            mine=row["owner"]==owner
            item={k:row[k] for k in ("id","author","status","published","tid")}
            if mine:
                item.update(local=row["local_id"],reason=row["reason"])
            else:
                item.update(json.loads(row["snapshot"]),category="饭友菜谱",taste="家常",likes=0)
            result.append(item)
        return result


def review(ident,stamp,approve,reason):
    with connection() as c:
        c.execute("SELECT * FROM publications WHERE id=%s AND stamp=%s AND status='pending' FOR UPDATE",
                  (ident,stamp))
        row=c.fetchone()
        if not row:
            raise HTTPException(409,"内容已变更，请刷新")
        c.execute("UPDATE publications SET status=%s,published=%s,reason=%s WHERE id=%s",
                  ("approved" if approve else "rejected",int(time.time()) if approve else None,reason[:200],ident))
        if approve and row["to_forum"]:
            share(c,row)
