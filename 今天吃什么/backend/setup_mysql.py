"""本机首次配置，管理员密码只传给本机 mysql 客户端。"""
import json, os, secrets, subprocess
from pathlib import Path
import tkinter as tk
from tkinter import simpledialog, messagebox

target = Path(__file__).with_name(".env")
client = Path(os.environ["ProgramFiles"])/"MySQL/MySQL Server 8.0/bin/mysql.exe"
if target.exists():
    raise SystemExit("数据库配置已存在")
root = tk.Tk()
root.withdraw()
root.attributes("-topmost",True)
while True:
    password = simpledialog.askstring("今天吃什么 · 本机 MySQL 初始化",
        "请输入本机 MySQL 的 root 密码（127.0.0.1:3306）\n仅用于创建 meal_share 库和专用账号，不保存管理员密码。",show="*",parent=root)
    if password is None: raise SystemExit(1)
    secret = secrets.token_urlsafe(32)+"a9A!"
    user = "meal_"+secrets.token_hex(4)
    sql = f"""CREATE DATABASE meal_share CHARACTER SET utf8mb4;
CREATE USER '{user}'@'localhost' IDENTIFIED BY '{secret}';
GRANT SELECT,INSERT,UPDATE,DELETE,CREATE,REFERENCES ON meal_share.* TO '{user}'@'localhost';"""
    result = subprocess.run([client,"-h127.0.0.1","-uroot","--connect-timeout=5"],input=sql.encode(),
        env=dict(os.environ,MYSQL_PWD=password),capture_output=True,creationflags=subprocess.CREATE_NO_WINDOW)
    del password
    if result.returncode==0:
        target.write_text(json.dumps(dict(host="127.0.0.1",port=3306,user=user,password=secret,database="meal_share")),"utf8")
        break
    if b"1045" not in result.stderr:
        print(result.stderr[:40])
        raise SystemExit(2)
    messagebox.showerror("登录失败","请核对 MySQL root 密码。",parent=root)
