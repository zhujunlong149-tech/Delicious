import sys, os, subprocess, time, threading, secrets
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
import uvicorn
r=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(r/'backend'))
from main import app
from database import initialize
initialize()
from database import connection
from auth import digest
from fastapi.testclient import TestClient
old=secrets.token_hex(32)
name='test'+secrets.token_hex(5)
pw=secrets.token_hex(12)
os.environ.update(OLD=old,LOGIN=name,PASSWD=pw)
with connection() as c:
 c.execute("INSERT INTO members(owner,revision) VALUES(%s,1)",(digest(old),))
 c.execute("INSERT INTO member_data VALUES(%s,'avoid','\"香菜\"')",(digest(old),))
try:
 threading.Thread(target=uvicorn.run,args=(app,),kwargs=dict(port=18000,log_level="error"),daemon=True).start()
 time.sleep(.7)
 assert subprocess.call(['node',str(r/'tests'/'browser.cjs')])==0
 a=TestClient(app,headers={'X-Meal-Session':'start'})
 assert a.get('/api/me',headers={'X-Forum-Member':old}).status_code==401
 cred=dict(username=name,password=pw+'9')
 assert a.post('/api/auth/register',json=cred).status_code==409
 assert a.post('/api/auth/register',json=dict(username=name+'z',password=pw,legacy=old)).status_code==409
 assert a.post('/api/auth/login',json=cred).status_code==200
 a.headers['X-Meal-Session']=a.get('/api/auth/session').json()['tag']
 assert a.get('/api/me').json()['data']['avoid']=='香菜'
 res=a.post('/api/forum/topics',json=dict(author='fake',avatar='饭',board='晒饭日常',title=name,body='test'))
 assert res.status_code==201,res.text
 assert any(t["author"]==name for t in a.get("/api/forum/topics").json())
 assert a.get('/api/favorites/counts').status_code==200
 assert a.get('/api/me').json()['data']['days']
 assert a.post('/api/auth/logout' ,json={}).status_code==200
 assert a.get('/api/me').status_code==401
 print('API PASS')
finally:
 with connection() as c:
  c.execute("SELECT owner FROM accounts WHERE username IN (%s,%s,%s)",(name,name+'b',name+'z'))
  for owner in {digest(old),*(row['owner'] for row in c.fetchall())}:
   c.execute("DELETE FROM topic WHERE owner=%s",(owner,))
   c.execute("DELETE FROM members WHERE owner=%s",(owner,))
