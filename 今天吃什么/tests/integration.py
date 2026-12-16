"""在独立测试库运行。使用临时账号并清理。"""
from pathlib import Path
import sys
import secrets
from fastapi.testclient import TestClient
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"backend"))
from main import app
from database import connection, initialize
import review


def test():
    initialize()
    first="t"+secrets.token_hex(7)
    second=first+"2"
    def register(name):
        c=TestClient(app,base_url="https://testserver",headers={"X-Meal-Session":"start"})
        res=c.post("/api/auth/register",json={"username":name,"password":secrets.token_urlsafe(16)})
        assert res.status_code==201,res.text
        c.headers["X-Meal-Session"]=c.get("/api/auth/session").json()["tag"]
        return c
    def save(client,**data):
        revision=client.get("/api/me").json()["revision"]
        res=client.put("/api/me",json={"revision":revision,"data":data})
        assert res.status_code==200,res.text
    try:
        a,b=register(first),register(second)
        assert a.get("/").status_code==200
        assert a.get("/.env").status_code==404
        assert a.get("/backend/catalog.json").status_code==404
        assert a.get("/api/health").json()["status"]=="ok"
        assert len(a.get("/api/recipes").json())>=37
        baseline=a.get("/api/favorites/counts").json().get("d0",0)
        save(b,stars=["d0"])
        assert a.get("/api/favorites/counts").json()["d0"]==baseline+1
        draft=dict(id="r1",name=first,minutes=20,ingredients="番茄",steps="洗净切块",visibility="forum")
        save(a,recipes=[draft])
        admin=TestClient(review.app)
        assert admin.get("/queue").status_code==422
        admin.headers["X-Review"]=review.key
        row=next(x for x in admin.get("/queue").json() if x["snapshot"]["name"]==first)
        endpoint="/api/publications"
        assert not any(x["id"]==row["id"] for x in b.get(endpoint).json())
        decision=dict(id=row["id"],stamp=row["stamp"],approve=True)
        assert admin.post("/queue",json=decision).status_code==200
        assert admin.post("/queue",json=decision).status_code==409
        public=next(x for x in b.get(endpoint).json() if x["id"]==row["id"])
        topic="/api/forum/topics/"+str(public["tid"])
        assert b.delete(topic).status_code==403
        assert b.put(topic+"/like?active=true").status_code==200
        comment=b.post(topic+"/replies",json=dict(author="饭友",avatar="饭",body="真不错"))
        assert comment.status_code==201
        assert admin.delete("/moderation/reply/"+str(comment.json())).status_code==200
        assert b.get(topic).json()["answers"]==[]
        save(a,recipes=[dict(draft,visibility="private")])
        assert b.get(topic).status_code==404
        print("Integration PASS")
    finally:
        with connection() as c:
            c.execute("SELECT owner FROM accounts WHERE username IN (%s,%s)",(first,second))
            for user in c.fetchall():
                c.execute("DELETE FROM topic WHERE owner=%s",(user["owner"],))
                c.execute("DELETE FROM members WHERE owner=%s",(user["owner"],))


if __name__=="__main__":
    test()
