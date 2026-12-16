"""按登录账号隔离个人数据，按模块更新，使用版本号防止覆盖。"""
import json
from datetime import date
from publications import Recipe
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from database import connection, encode
from auth import Member
from publications import reconcile

router=APIRouter(prefix="/api", tags=["菜谱和个人数据"])


@router.get("/recipes")
def recipes():
    with connection() as c:
        c.execute("SELECT dish,recipe,photo,source_data FROM recipes ORDER BY seq,id")
        return [{k:json.loads(v) if v else None for k,v in row.items()} for row in c.fetchall()]


@router.get("/me")
def get_member(member: Member):
    owner=member
    with connection() as c:
        c.execute("SELECT revision FROM members WHERE owner=%s",(owner,))
        record=c.fetchone()
        c.execute("SELECT section,payload FROM member_data WHERE owner=%s",(owner,))
        return {"revision":record["revision"] if record else 0,
                "data":{r["section"]:json.loads(r["payload"]) for r in c.fetchall()}}


def validate_section(key,value):
    """检查前端可持久化字段，避免异常记录破坏整个账号的页面。"""
    try:
        if key in ("stars","fridge"):
            if len(value)>5000 or any(not isinstance(t,str) or len(t)>128 for t in value):
                raise ValueError
        elif key=="profile":
            if not isinstance(value.get("name"),str) or not value["name"].strip() or len(value["name"])>16:
                raise ValueError
            if any(not isinstance(v,str) or len(v)>128 for v in value.values()):
                raise ValueError
        elif key=="recipes":
            ids=set()
            for item in value:
                Recipe.model_validate(item)
                ident=item["id"]
                if not isinstance(ident,str) or not ident.startswith("r") or len(ident)>64 or ident in ids:
                    raise ValueError
                ids.add(ident)
                if item.get("visibility","private") not in ("private","public","forum"):
                    raise ValueError
        elif key=="days":
            for day,slots in value.items():
                if date.fromisoformat(day).isoformat()!=day:
                    raise ValueError
                for slot,item in slots.items():
                    if slot not in ("早餐","午餐","晚餐","夜宵") or not isinstance(item.get("note",""),str):
                        raise ValueError
                    photo=item.get("photo","")
                    if not isinstance(photo,str) or (photo and not photo.startswith("data:image/jpeg;base64,")):
                        raise ValueError
        elif key=="preferences":
            if not 1<=int(value.get("人数",2))<=12 or not 0<=int(value.get("口味",1))<=5:
                raise ValueError
        elif key=="plan" and value is not None:
            if not 1<=int(value["n"])<=12 or not isinstance(value["notes"],dict):
                raise ValueError
            for field in ("names","checked","done","removed","gaps"):
                if not isinstance(value[field],list) or not all(isinstance(i,str) for i in value[field]):
                    raise ValueError
    except (ValueError,KeyError,TypeError,AttributeError,OverflowError):
        raise HTTPException(422,"请检查"+key+"的数据格式")


class Changes(BaseModel):
    revision: int = Field(ge=0)
    data: dict = Field(min_length=1)


@router.put("/me")
def update_member(member:Member, changes:Changes):
    types={"stars":list,"recipes":list,"days":dict,"profile":dict,"avoid":str,
           "fridge":list,"plan":(dict,type(None)),"preferences":dict}
    owner=member
    with connection() as c:
        c.execute("INSERT IGNORE INTO members(owner) VALUES(%s)",(owner,))
        c.execute("UPDATE members SET revision=revision+1 WHERE owner=%s AND revision=%s",
                  (owner,changes.revision))
        if not c.rowcount:
            raise HTTPException(409,"其他页面已更新，请刷新")
        for key,value in changes.data.items():
            if key not in types or not isinstance(value,types[key]):
                raise HTTPException(422,"数据格式有误")
            validate_section(key,value)
            text=encode(value)
            c.execute("""INSERT INTO member_data(owner,section,payload) VALUES(%s,%s,%s)
                         ON DUPLICATE KEY UPDATE payload=%s""",(owner,key,text,text))
        if "recipes" in changes.data:
            reconcile(c,owner,changes.data["recipes"])
    return {"revision":changes.revision+1}



@router.get("/favorites/counts")
def counts(member:Member):
    """聚合其他用户的收藏数，当前账号由前端即时计算。"""
    with connection() as c:
        c.execute("""SELECT j.dish_id, COUNT(DISTINCT m.owner) AS total
                     FROM member_data m
                     JOIN JSON_TABLE(m.payload,'$[*]' COLUMNS(dish_id VARCHAR(64) PATH '$' NULL ON ERROR)) j
                     LEFT JOIN recipes r ON j.dish_id=r.id
                     LEFT JOIN publications p ON j.dish_id=p.id AND p.status='approved'
                     WHERE m.section='stars' AND m.owner<>%s AND (r.id IS NOT NULL OR p.id IS NOT NULL)
                     GROUP BY j.dish_id""",(member,))
        return {row["dish_id"]:row["total"] for row in c.fetchall()}
