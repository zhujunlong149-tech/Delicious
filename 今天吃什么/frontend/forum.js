// 桌面端与移动端共用的饭友圈。只在用户发布时发送选中的内容。
function createForum({root,dishPlaceholder,esc,icon,star,searchIcon,openForm,photoURL,notify,getData,mealForm}) {
  root.addEventListener("error",e=>{if(e.target.matches?.(".fphoto")) e.target.outerHTML=dishPlaceholder;},true);
  const boards=["晒饭日常","菜谱分享","厨房求助","闲聊茶馆"];
  const tabs=["全部帖子","热门讨论","我的帖子","我的回复","我的收藏"];
  const base="http://127.0.0.1:8000/api/forum/topics";
  const heart=icon("M12 21 3 12C-3 4 7-1 12 6 17-1 27 4 21 12Z");
  const bubble=icon("M5 3h14q3 0 3 3v9q0 3-3 3h-9l-6 4v-4q-2 0-2-3V6q0-3 3-3ZM7 9h10M7 13h6");
  const pen=icon("M15 5l4 4M4 20l5-1L22 6l-4-4L5 15ZM3 22h18");
  let posts=[],board="",tab=0,query="",topic=0,page=0,serial=0,scroll=0;
  const memberKey="meal.forum.member";
  function identity(){
    const {name="饭友",avatar="饭"}=getData().profile||{};
    return {author:name,avatar};
  }
  async function api(path="",method="GET",payload){
    let token=localStorage.getItem(memberKey);
    if(!token){
      token=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
      localStorage.setItem(memberKey,token);
    }
    const res=await fetch(base+path,{method,headers:{"X-Forum-Member":token,...(payload?{"Content-Type":"application/json"}:{})},
      body:payload?JSON.stringify(payload):undefined,signal:AbortSignal.timeout(10000)});
    if(!res.ok)throw new Error(res.status===422?"请检查文字长度和图片大小":res.status===404?"帖子已不存在或服务未更新":"请求未完成，请刷新后重试");
    return res.json();
  }
  const message=e=>e instanceof TypeError?"请启动或重启 FastAPI 服务后重试":e.message;
  const when=t=>new Date(t*1000).toLocaleString("zh-CN",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",hour12:false});
  const score=p=>p.replies*2+p.likes;
  const hot=()=>[...posts].sort((a,b)=>score(b)-score(a));
  const nameplate=p=>'<span class="favatar">'+esc(p.avatar)+'</span><strong>'+esc(p.author)+'</strong>'+(p.demo?'<small>示例</small>':p.mine?'<small>我</small>':'')+'<time>'+when(p.created)+'</time>';
  const tag=p=>'<span class="ftag tag'+boards.indexOf(p.board)+'">'+esc(p.board)+'</span>';
  const photo=p=>p.has_photo?base+"/"+p.id+"/photo":window.dishPhotos?.[p.dish]?.src;
  const image=p=>photo(p)?'<img class="fphoto" loading="lazy" referrerpolicy="no-referrer" alt="菜品照片" src="'+esc(photo(p))+'">':"";
  const buttons=p=>'<button data-like="'+p.id+'" aria-pressed="'+!!p.liked+'">'+heart+(p.likes||"点赞")+'</button><button data-save="'+p.id+'" aria-pressed="'+!!p.saved+'">'+star+(p.saved?"已收藏":"收藏")+'</button>';
  function row(p){
    return '<article class="frow"><button class="fmain" data-open="'+p.id+'"><span class="ftext"><span class="ftitle">'+tag(p)+esc(p.title)+'</span><span class="excerpt">'+esc(p.body)+'</span></span>'+image(p)+'</button>'+
      '<div class="fmeta">'+nameplate(p)+'<div class="factions"><button data-open="'+p.id+'">'+bubble+p.replies+'</button>'+buttons(p)+'</div></div></article>';
  }
  function filtered(){
    const matches=(tab===1?hot():posts).filter(p=>(!board||p.board===board)&&
      (tab<2||p[["","","mine","joined","saved"][tab]])&&
      [p.title,p.body,p.author,p.board].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
    const list=root.querySelector("#threadList");
    if(!list)return;
    page=Math.min(page,Math.max(0,Math.ceil(matches.length/10)-1));
    list.innerHTML=matches.slice(page*10,page*10+10).map(row).join("")||'<div class="blank">暂时没有匹配的帖子。<br><button data-reset>查看全部帖子</button></div>';
    if(matches.length>10)list.insertAdjacentHTML("beforeend",'<div class="fpager"><button data-page="-1" '+(!page?"disabled":"")+'>上一页</button>'+(page+1)+' / '+Math.ceil(matches.length/10)+'<button data-page="1" '+((page+1)*10>=matches.length?"disabled":"")+'>下一页</button></div>');
  }
  function listing(){
    const me=identity();
    root.innerHTML='<section class="fhead"><div><h1>饭友圈</h1><p>晒一桌好菜，聊一点下厨心得。</p></div><button class="fwrite" data-write>'+pen+'发帖子</button></section>'+
      '<div class="fboard">'+["全部分区",...boards].map((b,i)=>'<button data-board="'+i+'" aria-pressed="'+((board||"全部分区")===b)+'">'+b+'</button>').join("")+'</div>'+
      '<div class="flayout"><div class="box ffeed"><div class="fbar"><div class="fviews">'+tabs.map((v,i)=>'<button data-tab="'+i+'" aria-pressed="'+(i===tab)+'">'+v+'</button>').join("")+'</div>'+
      '<label class="fsearch">'+searchIcon+'<input type="search" maxlength="80" placeholder="搜索帖子或饭友" aria-label="搜索帖子或饭友" value="'+esc(query)+'"></label></div><div id="threadList"></div></div>'+
      '<aside><section class="box fself"><div class="fmeta"><span class="favatar">'+esc(me.avatar)+'</span><b>'+esc(me.author)+'</b><button data-reload>刷新 ↻</button></div><div class="fstats">'+["mine","joined","saved"].map((key,i)=>'<button data-tab="'+(i+2)+'"><b>'+posts.filter(p=>p[key]).length+'</b>'+["发帖","参与","收藏"][i]+'</button>').join("")+'</div></section>'+
      '<section class="box frank"><h2>热议榜</h2>'+hot().slice(0,5).map((p,i)=>'<button data-open="'+p.id+'"><b>'+(i+1)+'</b><span>'+esc(p.title)+'</span></button>').join("")+'</section>'+
      '<small class="fnote">本机交流区 · 发布后，同一服务的其他浏览器可以看到。请分享原创内容，不要留下个人联系方式。</small></aside></div>';
    root.querySelector(".fsearch input").oninput=e=>{query=e.target.value;page=0;filtered();};
    filtered();
  }
  function thread(p,detail){
    const ref=window.dishPhotos?.[p.dish];
    const steps=kitchenRecipes.find(d=>d.name===p.dish);
    const recipe=detail.recipe||(p.board==="菜谱分享"&&steps?[p.dish,Object.keys(steps.ingredients).join("、"),...steps.steps].join("\n"):"");
    const items=detail.answers;
    root.innerHTML='<div class="fdetail"><div class="fback"><button data-back>‹ 返回帖子列表</button><button data-reload>刷新 ↻</button></div>'+
      '<section class="box ftopic"><div>'+tag(p)+'</div><h1>'+esc(p.title)+'</h1><div class="fmeta">'+nameplate(p)+'<small>楼主</small></div><p>'+esc(p.body)+'</p>'+
      image(p)+(ref?'<a href="'+esc(ref.url)+'" target="_blank" rel="noopener noreferrer">配图：豆果美食 · '+esc(ref.author)+' ↗</a>':"")+
      (recipe?'<div class="frecipe"><b>附带菜谱</b><p>'+esc(recipe)+'</p><button data-log>＋ 加入食记</button></div>':"")+
      '<div class="factions">'+buttons(p)+(p.mine?'<button data-delete>删除帖子</button>':'')+'<button data-reply="0">'+bubble+'回复楼主</button></div></section>'+
      '<section class="box freplies"><div class="fback"><h2>全部回复 · '+items.length+'</h2><button data-author aria-pressed="false">只看楼主</button></div>'+
      items.map((a,i)=>{
        const index=items.findIndex(r=>r.id===a.parent);
        return '<article class="floor" data-original="'+a.original+'"><div class="fmeta">'+nameplate(a)+(a.original?'<small>楼主</small>':'')+'<small>'+(i+2)+' 楼</small></div>'+
          (index>=0?'<blockquote>回复 '+(index+2)+' 楼 · '+esc(items[index].author)+'：'+esc(items[index].body.slice(0,120))+'</blockquote>':"")+
          '<p>'+esc(a.body)+'</p><button data-reply="'+a.id+'">回复</button></article>';
      }).join("")+'<small class="noReplies">暂无回复，来聊两句吧。</small>'+
      '<form class="freply"><div id="toFloor">回复楼主</div><textarea maxlength="3000" required placeholder="分享你的想法…" aria-label="回复内容"></textarea><button class="fwrite">发表回复</button></form></section></div>';
    const form=root.querySelector(".freply"),field=form.querySelector("textarea");
    let parent=0;
    root.querySelectorAll("[data-reply]").forEach(b=>b.onclick=()=>{
      parent=Number(b.dataset.reply);
      const i=items.findIndex(a=>a.id===parent);
      $("#toFloor").textContent=i<0?"回复楼主":"回复 "+(i+2)+" 楼 · "+items[i].author;
      field.focus();form.scrollIntoView({block:"center"});
    });
    if(recipe)root.querySelector("[data-log]").onclick=()=>mealForm(recipe.split("\n")[0]);
    form.onsubmit=async e=>{
      e.preventDefault();
      if(!field.value.trim())return notify("回复不能为空");
      const btn=form.querySelector("button");btn.disabled=true;
      try{
        await api("/"+p.id+"/replies","POST",{...identity(),body:field.value.trim(),parent});
        if(current()){await load(p.id);root.querySelector(".floor:last-of-type")?.scrollIntoView({block:"center"});notify("回复已发表");}
      }catch(err){notify(message(err));}finally{btn.disabled=false;}
    };
  }
  const current=()=>root.dataset.page==="forum";
  async function load(id=0,restore=false){
    const ticket=++serial;
    topic=id;
    root.innerHTML='<p class="blank">正在加载饭友圈…</p>';
    try{
      const [list,detail]=await Promise.all([api(),id?api("/"+id):null]);
      if(ticket!==serial||!current())return;
      posts=list;
      const p=posts.find(x=>x.id===id);
      if(id&&p)thread(p,detail);else{topic=0;listing();}
      window.scrollTo(0,restore?scroll:0);
    }catch(e){
      if(ticket===serial&&current())root.innerHTML='<section class="box blank"><h2>饭友圈暂时无法打开</h2><p>'+esc(message(e))+'</p><button data-back>重新加载</button></section>';
    }
  }
  function compose(){
    const recipes=getData().recipes;
    openForm("发布新帖",'<small>发布到本机饭友圈 · 署名 '+esc(identity().author)+'</small>'+
      '<label>分区<select name="board">'+boards.map(b=>'<option '+(b===board?"selected":"")+'>'+b+'</option>').join("")+'</select></label>'+
      '<label class="stack">标题<input name="title" required maxlength="80" placeholder="这次想和大家聊什么？"></label>'+
      '<label class="stack">正文<textarea name="body" required maxlength="3000" placeholder="写下做法、心得或疑问…"></textarea></label>'+
      '<label>附上菜谱<select name="dish"><option value="">不附加</option>'+recipes.map((r,i)=>'<option value="'+i+'">'+esc(r.name)+'</option>').join("")+'</select></label>'+
      '<label class="stack">上传配图（选填）<input name="photo" type="file" accept="image/jpeg,image/png,image/webp"></label>'+
      '<small>选择菜谱将一并公开食材、步骤和菜谱照片。另选配图可替换原照片。</small>',async fd=>{
      const r=recipes[fd.get("dish")],file=fd.get("photo");
      if(!fd.get("title").trim()||!fd.get("body").trim()){alert("请填写标题和正文。");return false;}
      if(file.size>10*1024*1024){alert("请使用 10 MB 以内的图片。");return false;}
      const photo=file.size?await photoURL(file):r?.photo||"";
      const recipe=r?[r.name,"食材："+r.ingredients,"做法："+r.steps].join("\n"):"";
      try{
        const id=await api("","POST",{...identity(),board:fd.get("board"),title:fd.get("title"),body:fd.get("body"),photo,recipe});
        board=query="";tab=page=scroll=0;await load(id);notify("帖子已发布");
      }catch(err){alert(message(err));return false;}
    },"发布帖子");
  }
  root.addEventListener("click",async e=>{
    const btn=e.target.closest("button");
    if(!current()||!btn||btn.disabled)return;
    const a=btn.dataset;
    if("write" in a)return compose();
    if(a.open){scroll=window.scrollY;return load(Number(a.open));}
    if("back" in a)return load(0,true);
    if("reload" in a)return load(topic);
    if("author" in a){
      const on=btn.getAttribute("aria-pressed")!=="true";
      btn.setAttribute("aria-pressed",on);root.querySelector(".freplies").classList.toggle("authorOnly",on);return;
    }
    if("reset" in a||"board" in a||"tab" in a){
      if("reset" in a){board=query="";tab=0;}
      if("board" in a)board=boards[Number(a.board)-1]||"";
      if("tab" in a){tab=Number(a.tab);if(tab>=2){board=query="";}}
      page=0;listing();return;
    }
    if(a.page){page+=Number(a.page);filtered();window.scrollTo(0,0);return;}
    btn.disabled=true;
    try{
      if("delete" in a&&confirm("删除这篇帖子和全部回复？")){
        await api("/"+topic,"DELETE");page=0;await load();return;
      }
      if(a.like||a.save){
        const p=posts.find(x=>x.id===Number(a.like||a.save));
        const key=a.like?"liked":"saved",next=!p[key];
        await api("/"+p.id+"/"+(a.like?"like":"save")+"?active="+next,"PUT");
        p[key]=next;
        if(a.like)p.likes+=next?1:-1;
        if(!current()||!btn.isConnected)return;
        if(!topic)listing();
        else{
          btn.setAttribute("aria-pressed",next);
          btn.innerHTML=a.like?heart+(p.likes||"点赞"):star+(next?"已收藏":"收藏");
        }
        if(a.save)notify(next?"已加入饭友圈收藏":"已取消收藏");
      }
    }catch(err){notify(message(err));}finally{btn.disabled=false;}
  });
  return ()=>{page=0;load();};
}

