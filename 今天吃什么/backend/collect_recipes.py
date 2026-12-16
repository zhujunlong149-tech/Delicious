"""运行 python backend/collect_recipes.py 增量更新公开菜谱索引。"""
import re, json, html
from urllib.parse import quote
import httpx
from collect_photos import BASE, AGENT, fetch

NAMES = "酸辣土豆丝 蒜蓉生菜 蚝油生菜 干煸四季豆 土豆炖牛肉 葱油拌面 宫保鸡丁 蒸鸡蛋 韭菜炒鸡蛋 可乐排骨 南瓜粥 蒜泥白肉 凉拌豆腐 凉拌西红柿 凉拌金针菇 番茄牛腩汤 玉米排骨汤 鲫鱼豆腐汤 菠菜鸡蛋汤".split()

def clean(text):
    return html.unescape(re.sub('<[^>]*>', '', text)).strip()

def collect(c, name, known=None):
    if known:
        path=known['url'].split('.com')[1]
        return details(c,name,[(known['title'],path,path.split('/')[-1].split('.')[0],known['author'],known['src'])])
    result = fetch(c, BASE+'/caipu/'+quote(name))
    if result is None or result.status_code != 200:
        return
    hits = []
    for li in re.findall(r'<li class="menu-content">(.*?)</li>',result.text,re.S):
        link = re.search(r'href="(/cookbook/(\d+)\.html)"',li)
        title = re.search(r'<h2[^>]*>([^<>]+)</h2>',li)
        author = re.search(r'class="recipe-auth[^"]*">([^<>]+)<',li)
        img = re.search(r'src="(https://cp\d+\.douguo\.com/upload/caiku/[^"<> ]+\.jpg)"',li)
        if all([link,title,author,img]) and name in title[1]:
            hits.append((clean(title[1]),link[1],link[2],clean(author[1]),img[1]))
    return details(c,name,hits)

def details(c,name,hits):
    for title,path,num,author,src in sorted(hits,key=lambda h:len(h[0]))[:2]:
        url='https://www.douguo.com'+path
        page=fetch(c,url)
        if page is None or page.status_code!=200:
            continue
        parts=[clean(a)+' '+clean(b) for a,b in re.findall(r'class="scname">(.*?)</span>\s*<span class=[\'"]right scnum[\'"]>(.*?)</span>',page.text,re.S)]
        if len(parts)>=2 and name in page.text[:4000]:
            return dict(id='dg'+num,title=title,url=url,author=author,src=src,parts=[p.strip() for p in parts])

if __name__=="__main__":
    from database import connection, import_recipe
    with connection() as cur:
        cur.execute("SELECT name,source_data,photo FROM recipes")
        rows=cur.fetchall()
    data={row["name"] for row in rows if json.loads(row["source_data"] or "null")}
    known={row["name"]: json.loads(row["photo"]) for row in rows if json.loads(row["photo"] or "null")}
    with httpx.Client(headers={'User-Agent':AGENT},timeout=10) as c:
        for name in dict.fromkeys([*known,*NAMES]):
            if name in data: continue
            try:
                item=collect(c,name,known.get(name))
                if item:
                    import_recipe(name,item)
                print(name,"OK" if item else "skipped",flush=True)
            except httpx.HTTPError as error:
                print(name,error,flush=True)
