"""运行 python backend/collect_photos.py 更新公开菜谱缩略图索引。依赖 httpx。"""
import sys
import html
import json
import re
import time
from pathlib import Path
from urllib.parse import quote, urlparse
from urllib.robotparser import RobotFileParser

import httpx

ROOT = Path(__file__).resolve().parents[1] / "frontend"
INDEX = ROOT / "dish-photos.js"
BASE = "https://m.douguo.com"
AGENT = "RecipeStudentProject/1.0"
rules = {}
last = {}


def fetch(client, url):
    host = urlparse(url).netloc
    if host not in rules:
        robots = client.get("https://" + host + "/robots.txt")
        robots.raise_for_status()
        rule = RobotFileParser()
        rule.parse(robots.text.splitlines())
        rules[host] = rule
    rule = rules[host]
    if not rule.can_fetch(AGENT, url):
        return None
    time.sleep(max(0, last.get(host, 0) + max(1, rule.crawl_delay(AGENT) or 1) - time.monotonic()))
    last[host] = time.monotonic()
    return client.get(url)


def find_photo(client, name):
    page = fetch(client, BASE + "/caipu/" + quote(name))
    if page is None or page.status_code != 200:
        return
    matches = []
    for block in re.findall(r'<li class="menu-content">(.*?)</li>', page.text, re.S):
        source = re.search(r'href="(/cookbook/\d+\.html)"', block)
        image = re.search(r'src="(https://cp\d+\.douguo\.com/upload/caiku/[^"<> ]+\.jpg)"', block)
        title = re.search(r'<h2[^>]*>([^<>]+)</h2>', block)
        author = re.search(r'class="recipe-auth[^"]*">([^<>]+)<', block)
        if not all([source, image, title, author]):
            continue
        label = html.unescape(title[1]).strip()
        if name not in label or len(label)>len(name)+14:
            continue
        preferred = {"可乐鸡翅":"/cookbook/1181198.html", "红烧肉":"/cookbook/2465772.html"}
        score = -1 if source[1] == preferred.get(name) else len(label) + (20 if "烧蛋" in label or "红肠" in label else 0)
        matches.append((score, dict(src=image[1], url=BASE+source[1],
                                        title=label, author=html.unescape(author[1]).strip())))
    for _, photo in sorted(matches, key=lambda pair: pair[0])[:3]:
        result = fetch(client, photo["src"])
        if result is not None and result.status_code == 200 and result.headers.get("content-type","").startswith("image/") and len(result.content)>1500:
            return photo


def main():
    names = re.findall(r"^([^|\n]+)\|(?:热菜|凉菜|汤)\|", (ROOT/"kitchen.js").read_text("utf-8"), re.M)
    photos = json.loads(INDEX.read_text("utf-8").split("=",1)[1].strip().rstrip(";")) if INDEX.exists() else {}
    with httpx.Client(headers={"User-Agent":AGENT},timeout=8) as client:
        for name in names:
            if sys.argv[1:] and name not in sys.argv[1:]:
                continue
            try:
                photo = find_photo(client,name)
                if not photo and name == "醋拌藕片":
                    photo = find_photo(client,"凉拌藕片")
                if photo:
                    photos[name] = photo
                    tmp = INDEX.with_suffix(".tmp")
                    tmp.write_text("window.dishPhotos = "+json.dumps(photos,ensure_ascii=False,indent=2)+";\n","utf-8")
                    tmp.replace(INDEX)
                print(name, "OK" if photo else "skipped",flush=True)
            except httpx.HTTPError as e:
                print(name, type(e).__name__,flush=True)
    print(len(photos), "/", len(names))


if __name__ == "__main__":
    main()


