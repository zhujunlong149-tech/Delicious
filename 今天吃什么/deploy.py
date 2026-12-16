"""生成独立的 Compose 配置，不读取开发数据库。"""
import os
from pathlib import Path
import re
import secrets
import sys
import subprocess
import datetime

ROOT=Path(__file__).resolve().parent
os.chdir(ROOT)
env=ROOT/".env"
cmd=["docker","compose"]


def setup(domain):
    if domain and not re.fullmatch(r"(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}",domain):
        raise SystemExit("只填域名，如 food.example.com")
    public=bool(domain)
    values={
        "MEAL_ENV":"production" if public else "local",
        "SITE_ADDRESS":domain or "http://:80",
        "HTTP_BIND":"0.0.0.0:80" if public else "127.0.0.1:8080",
        "HTTPS_BIND":"0.0.0.0:443" if public else "127.0.0.1:8443",
    }
    if env.exists():
        previous=dict(x.split("=",1) for x in env.read_text().splitlines() if "=" in x)
        if not all(previous.get(k) for k in ("DB_PASSWORD","DB_ROOT_PASSWORD","REVIEW_KEY")):
            raise SystemExit("已有其他 .env，停止以避免覆盖。")
        if previous.get("SITE_ADDRESS")!=values["SITE_ADDRESS"]:
            raise SystemExit("站点地址不同，保留原配置。请按部署说明切换。")
        return
    for key in ("DB_PASSWORD","DB_ROOT_PASSWORD","REVIEW_KEY"):
        values[key]=secrets.token_hex(32)
    with os.fdopen(os.open(env,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),"w") as f:
        for k,v in values.items():
            f.write(f"{k}={v}\n")
    print("配置已生成，请保护 .env 并单独备份。")


if __name__=="__main__":
    action=sys.argv[1] if len(sys.argv)>1 else "help"
    if action in ("init","up"):
        domain=sys.argv[2].lower() if len(sys.argv)>2 else ""
        setup(domain)
        if action=="up":
            subprocess.run(cmd+["up","-d","--build","--wait"],check=True)
            print("https://"+domain if domain else "http://127.0.0.1:8080")
    elif action=="review":
        key=next(x.split("=",1)[1] for x in env.read_text().splitlines() if x.startswith("REVIEW_KEY="))
        print("http://127.0.0.1:8800/#"+key)
    elif action=="backup":
        directory=ROOT/"backups"
        directory.mkdir(exist_ok=True,mode=0o700)
        target=directory/(datetime.datetime.now().strftime("%Y%m%d-%H%M%S")+".sql")
        tmp=target.with_suffix(".part")
        with os.fdopen(os.open(tmp,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),"wb") as f:
            subprocess.run(cmd+["exec","-T","db","sh","-c",
                'MYSQL_PWD="$MYSQL_PASSWORD" exec mysqldump -u"$MYSQL_USER" --single-transaction --no-tablespaces --set-gtid-purged=OFF meal_share'],stdout=f,check=True)
        tmp.rename(target)
        print(target)
    else:
        print("python deploy.py init|up [域名] 或 python deploy.py backup|review")
