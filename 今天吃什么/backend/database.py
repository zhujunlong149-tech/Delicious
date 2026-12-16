"""本地 MySQL，所有写操作使用事务。"""
from contextlib import contextmanager
from pathlib import Path
import json
import sqlite3
import os
import pymysql

ROOT = Path(__file__).resolve().parent
if os.getenv("DB_HOST"):
    CONFIG=dict(host=os.environ["DB_HOST"],port=int(os.getenv("DB_PORT","3306")),
                user=os.environ["DB_USER"],password=os.environ["DB_PASSWORD"],database=os.environ["DB_NAME"])
elif os.getenv("MEAL_ENV")=="production":
    raise RuntimeError("请配置 DB_HOST 等数据库环境变量")
else:
    CONFIG=json.loads((ROOT/".env").read_text("utf8"))


@contextmanager
def connection():
    db = pymysql.connect(**CONFIG, charset="utf8mb4", connect_timeout=5,
                         cursorclass=pymysql.cursors.DictCursor)
    try:
        with db.cursor() as cur:
            yield cur
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def encode(value):
    return json.dumps(value, ensure_ascii=False, allow_nan=False)


def import_recipe(name, info):
    with connection() as c:
        c.execute("SELECT id FROM recipes WHERE name=%s", (name,))
        if c.fetchone():
            c.execute("UPDATE recipes SET source_data=%s,photo=%s WHERE name=%s",
                      (encode(info),encode(info),name))
        else:
            dish=dict(id=info["id"],name=name,ingredients=" ".join(info["parts"]),
                      category="豆果食谱",taste="家常",minutes=None,likes=0)
            c.execute("INSERT INTO recipes(id,name,dish,source_data,photo) VALUES(%s,%s,%s,%s,%s)",
                      (dish["id"],name,encode(dish),encode(info),encode(info)))


def initialize():
    with connection() as c:
        for statement in (ROOT/"schema.sql").read_text("utf8").split(";"):
            if statement.strip():
                c.execute(statement)
        c.execute("SELECT version FROM migrations WHERE version=1")
        if c.fetchone():
            return
        rows=json.loads((ROOT/"catalog.json").read_text("utf8"))
        for i,r in enumerate(rows):
            dish=r["dish"]
            c.execute("INSERT INTO recipes(id,name,seq,dish,recipe,photo,source_data) VALUES(%s,%s,%s,%s,%s,%s,%s)",
                      (dish["id"],dish["name"],i,encode(dish),encode(r.get("recipe")),encode(r.get("photo")),encode(r.get("source"))))
        old=ROOT/"forum.sqlite3"
        if old.exists() and os.getenv("MEAL_ENV")!="production":
            source=sqlite3.connect(old.as_uri()+"?mode=ro",uri=True)
            try:
                for table,cols in [("topic","id,owner,author,avatar,title,board,body,photo,created"),
                                   ("reply","id,tid,owner,author,avatar,body,parent,created"),
                                   ("mark","tid,owner,kind")]:
                    if not source.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?",(table,)).fetchone():
                        continue
                    for row in source.execute(f"SELECT {cols} FROM {table}"):
                        c.execute(f"INSERT INTO {table} ({cols}) VALUES("+",".join(["%s"]*len(row))+")", row)
            finally:
                source.close()
        c.execute("INSERT INTO migrations VALUES(1)")


if __name__=="__main__":
    initialize()
    with connection() as c:
        for table in ("recipes","topic","reply","mark","member_data"):
            c.execute(f"SELECT count(*) AS total FROM {table}")
            print(table,c.fetchone()["total"])
