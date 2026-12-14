// 新页面的数据只保存在当前浏览器。公共菜品与用户菜谱按唯一编号关联。
(() => {
  const root = $("#pages");
  const nav = [...document.querySelectorAll("nav button")];
  const popup = $("#editor");
  const key = "meal-planner.v1";
  let data = {stars:[], recipes:[], days:{}, avoid:""};
  try { Object.assign(data, JSON.parse(localStorage.getItem(key))); } catch {}
  function save(patch) {
    const next = {...data,...patch};
    try { localStorage.setItem(key,JSON.stringify(next)); }
    catch { alert("无法保存。请检查浏览器存储空间，或换一张较小的照片。"); return false; }
    data = next;
    return true;
  }
  const esc = value => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
  const icon = path => '<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="'+path+'"/></svg>';
  const dishPlaceholder = '<span class="drawing" role="img" aria-label="暂无菜品照片">'+icon(icons.rice)+'</span>';
  const star = icon("M12 2l3.1 6.4 7 1-5.1 5 1.2 7L12 18l-6.2 3.4 1.2-7-5.1-5 7-1Z");
  const searchIcon = icon("M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-2 6 6 6");
  const filterIcon = icon("M2 3h20l-8 10v6l-4 2v-8Z");
  const clock = icon("M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2");
  const dishes = [
    ["糖醋排骨","猪肉 排骨 醋 白糖 酱油 姜 葱 芝麻","家常综合","酸甜下饭",45,471,86],
    ["可乐鸡翅","鸡肉 鸡翅 可乐 酱油 姜 葱","家常综合","咸甜下饭",20,235,72],
    ["鱼香肉丝","猪肉 木耳 胡萝卜 辣椒 大蒜 醋 白糖 酱油","川菜","香辣下饭",20,497,95],
    ["红烧肉","五花肉 猪肉 冰糖 酱油 姜 葱 八角","家常综合","浓香下饭",60,725,64],
    ["青椒肉丝","青椒 辣椒 猪肉 大蒜 酱油","家常综合","鲜香下饭",12,284,52],
    ["白切鸡","鸡肉 姜 葱 盐 香油","粤菜","清淡",40, null,45],
    ["剁椒鱼头","鱼头 辣椒 大蒜 姜 葱","湘菜","香辣",30,null,48],
    ["地三鲜","茄子 青椒 辣椒 土豆 大蒜 酱油","东北菜","鲜香",25,null,34],
    ...hotDishes.concat(coldDishes,soups).map(([n,i],k)=>[n,i,k===0||k===8?"川菜":k===3?"粤菜":"家常综合",
      i.includes("辣椒")?"香辣":i.includes("白糖")?"酸甜":k>=coldDishes.length+hotDishes.length?"汤羹":"清淡",k>=hotDishes.length && k<hotDishes.length+coldDishes.length?10:20,null,12+k])
  ].map(([name,ingredients,category,taste,minutes,kcal,likes],i)=>({id:"d"+i,name,ingredients,category,taste,minutes,kcal,likes}));
  const catalog = () => [...data.recipes,...dishes];
  const conflicts = dish => parseAvoid(data.avoid).filter(t=>contains([dish.name,dish.ingredients],t));
  const liked = id => data.stars.includes(id);
  const dateKey = d => [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
  let date = dateKey(new Date());
  const meals = ["早餐","午餐","晚餐","夜宵"];
  let current = "home", tab=0, category="全部", query="", onlyStars=false, limit=0, avoidOnly=false, flavor="", order=[];
  const title = text=>'<h1>'+text+'</h1>';
  const empty = text=>'<p class="blank">'+text+'</p>';
  const press = (yes)=>' aria-pressed="'+yes+'"';
  function openForm(heading,body,submit,accept="保存"){
    popup.innerHTML='<form><header><h2>'+esc(heading)+'</h2><button type="button" aria-label="关闭">×</button></header>'+body+'<button class="primary">'+accept+'</button></form>';
    popup.querySelector("header button").onclick=()=>popup.close();
    popup.querySelector("form").onsubmit=async e=>{
      e.preventDefault();
      const form=e.currentTarget;
      const ok=form.querySelector(".primary");
      ok.disabled=true;
      try {
        if(await submit(new FormData(form))!==false) popup.close();
      } catch { alert("未能保存，请检查输入或图片格式。"); }
      finally {ok.disabled=false;}
    };
    popup.showModal();
  }
  function select(name,label,values,active){
    return '<label>'+label+'<select name="'+name+'">'+values.map(v=>'<option '+(v===active?"selected":"")+'>'+esc(v)+'</option>').join("")+'</select></label>';
  }
  function refresh(){
    if(current==="mine") mine();
    if(current==="recipes"||current==="favorites"||current==="browse") results();
    if(current==="journal") journal();
  }
  function visit(page){
    current=page; root.dataset.page=page; if(page==="home")inspiration();
    $("main").hidden=page!=="home";
    root.hidden=page==="home";
    nav.forEach((b,i)=>{
      if(i===({home:0,browse:1,forum:2,journal:3,mine:4,recipes:4,favorites:4})[page]) b.setAttribute("aria-current","page");
      else b.removeAttribute("aria-current");
    });
    if(page==="forum") forum(); else if(page==="browse") browse();
    else if(page==="recipes"||page==="favorites"){
      root.innerHTML=title(page==="recipes"?"我的菜谱":"收藏")+'<div class="between"><button id="back">‹ 返回我的</button><button id="nextAction">'+(page==="recipes"?"＋ 新建菜谱":"浏览菜品 ›")+'</button></div><div id="results"></div>';
      $("#back").onclick=()=>visit("mine");
      $("#nextAction").onclick=()=>page==="recipes"?recipeForm():visit("browse");
      results();
    } else refresh();
    window.scrollTo(0,0);
  }
  document.addEventListener("load",e=>{
    if(e.target instanceof HTMLImageElement && e.target.closest(".covers"))e.target.classList.add("ready");
  },true);
  const toast=document.createElement("div");
  toast.id="toast";
  toast.setAttribute("role","status");
  document.body.append(toast);
  let timeout;
  function notify(message){
    clearTimeout(timeout);
    toast.textContent=message;
    timeout=setTimeout(()=>toast.textContent="",1900);
  }
  function identity(){
    const {name="饭友",avatar="饭"}=data.profile||{};
    $("#account").textContent=avatar;
    $("#account").title=name+" · 我的";
    $("#account").onclick=()=>visit("mine");
    $("#brand").onclick=()=>visit("home");
  }
  function mine(){
    const {name="饭友",bio="一日三餐，记录喜欢的味道。",avatar="饭"}=data.profile||{};
    const now=new Date();
    const month=dateKey(now).slice(0,7);
    const records=Object.entries(data.days).filter(([k])=>k.startsWith(month)).flatMap(([,v])=>Object.values(v));
    const days=Array.from({length:7},(_,i)=>{
      const d=new Date(now.getFullYear(),now.getMonth(),now.getDate()-6+i);
      const k=dateKey(d), count=Object.keys(data.days[k]||{}).length;
      return '<button data-day="'+k+'" aria-label="'+k+' 记录 '+count+' 顿"><small>'+(i===6?"今天":"周"+"日一二三四五六"[d.getDay()])+'</small><span><i style="height:'+25*count+'%"></i></span>'+count+'</button>';
    });
    root.innerHTML='<section class="profile"><div class="badge">'+esc(avatar)+'</div><div><h1>'+esc(name)+'</h1><small>'+esc(bio)+'</small></div><button id="editMe">编辑资料</button></section>'+
      '<div class="dashboard"><section class="box library"><h2>我的厨房</h2><div class="mine">'+[
      [star,"收藏",data.stars.length+" 道"],
      [icon(icons.book),"我的菜谱",data.recipes.length+" 道"],
      [icon("M3 3l18 18M3 10q3-4 5-4M11 5q6 0 10 7l-2 3M3 10q-2 2 1 5 5 6 12 3M9 9a4 4 0 0 0 6 6"),"我的忌口",data.avoid||"无忌口"]
    ].map(([svg,label,desc])=>'<button><i>'+svg+'</i>'+label+'<small>'+esc(desc)+'</small></button>').join("")+'</div><button id="newRecipe">＋ 新建菜谱</button></section>'+
      '<section class="box report"><header><h2>食记概览</h2><button id="toJournal">查看食记 ›</button></header>'+
      '<p>本月记录 <b>'+records.length+'</b> 顿　已做 <b>'+records.filter(x=>x.done).length+'</b> 顿</p><small>近七天记录 · 点击日期查看</small><div class="week">'+days.join("")+'</div></section></div>'+
      '<p class="localHint">资料和记录仅保存在当前浏览器</p>';
    const buttons=root.querySelectorAll(".mine button");
    buttons[0].onclick=()=>visit("favorites");
    buttons[1].onclick=()=>visit("recipes");
    buttons[2].onclick=()=>show("我的忌口","",{忌口:null});
    $("#newRecipe").onclick=()=>{visit("recipes");recipeForm();};
    $("#toJournal").onclick=()=>{date=dateKey(new Date());visit("journal");};
    root.querySelectorAll("[data-day]").forEach(btn=>btn.onclick=()=>{date=btn.dataset.day;visit("journal");});
    $("#editMe").onclick=()=>openForm("编辑资料",
      '<label>昵称<input name="name" required maxlength="16" value="'+esc(name)+'"></label>'+
      select("avatar","头像",["饭","🍙","🥑","🥕","🍅","🍳","🍜","🥟"],avatar)+
      '<label class="stack">个人简介<textarea name="bio" maxlength="60">'+esc(bio)+'</textarea></label>',fd=>{
        const profile=Object.fromEntries(fd);
        profile.name=profile.name.trim();
        if(!profile.name){alert("请输入昵称");return false;}
        if(!save({profile}))return false;
        mine();identity();notify("个人资料已保存");
      });
  }
  let startIndex=0;
  function inspiration(){
    const available=dishes.filter(d=>!conflicts(d).length);
    const picks=available.slice(startIndex).concat(available.slice(0,startIndex)).slice(0,3);
    $("#picks").innerHTML=picks.map(d=>'<button>'+cover(d)+'<strong>'+d.name+'</strong><small>'+d.minutes+' 分钟</small></button>').join("")||"<small>当前没有符合忌口的推荐</small>";
    $("#shuffle").disabled=available.length<2;
    $("#picks").querySelectorAll("button").forEach((btn,i)=>btn.onclick=()=>{
      const dish=picks[i];
      show(dish.name,"食材："+dish.ingredients+"\n\n"+(kitchenRecipes.find(d=>d.name===dish.name)?.steps.join("\n")||""));
      attachGallery(dish);
      const add=document.createElement("button");
      add.type="button";
      add.className="pill";
      add.textContent="＋ 加入食记";
      add.onclick=()=>{dialog.close();mealForm(dish.name);};
      content.append(document.createElement("br"),add);
    });
    $("#shuffle").onclick=()=>{startIndex=(startIndex+(available.length>3?3:1))%available.length;inspiration();};
  }
  identity();
  inspiration();
  $("#todayLabel").textContent=new Date().toLocaleDateString("zh-CN",{month:"long",day:"numeric",weekday:"long"}).replace("星期"," · 星期");
  $("#todayLabel").onclick=()=>{date=dateKey(new Date());visit("journal");};
  $("#brand").setAttribute("aria-label","今天吃什么，返回首页");
  dialog.addEventListener("close",()=>{if(current==="home")inspiration();});

  preferences.忌口=data.avoid;
  render();
  dialog.addEventListener("close",()=>{
    if(preferences.忌口!==data.avoid){
      if(!save({avoid:preferences.忌口})){preferences.忌口=data.avoid;render();}
      refresh();
    }
  });
  function recipeForm(old){
    const field=(label,k,area=false)=>'<label class="stack">'+label+(area?'<textarea required maxlength="2000" name="'+k+'">'+esc(old?.[k]||"")+'</textarea>':'<input required maxlength="48" name="'+k+'" value="'+esc(old?.[k]||"")+'">')+'</label>';
const photoField='<label class="stack">菜品照片（选填）<input type="file" name="upload" accept="image/jpeg,image/png,image/webp"></label>'+
      '<img class="upload-preview" alt="菜品预览" '+(old?.photo?'src="'+esc(old.photo)+'"':'hidden')+'>'+
      (old?.photo?'<label>移除已有照片<input name="remove" type="checkbox"></label>':'')+
      '<small>支持 JPG、PNG、WebP，最大 10 MB。照片仅保存在本机浏览器中。</small>';
    openForm(old?"编辑菜谱":"新建菜谱",field("菜名","name")+photoField+field("食材与用量","ingredients",true)+field("制作步骤","steps",true)+
      '<label>用时（分钟）<input required name="minutes" type="number" min="1" max="1440" value="'+(old?.minutes||20)+'"></label>',async fd=>{
      const {upload,remove,...values}=Object.fromEntries(fd);
      const item={id:old?.id||"r"+Date.now(),category:"自制",taste:"家常",likes:0,...values};
      for(const k of ["name","ingredients","steps"]){
        item[k]=item[k].trim();
        if(!item[k]){alert("请完整填写菜谱。");return false;}
      }
      item.photo=upload.size?await photoURL(upload):remove?"":old?.photo||"";
      if(!save({recipes:old?data.recipes.map(x=>x.id===old.id?item:x):[item,...data.recipes]}))return false;
      refresh();
    });
    const input=popup.querySelector('[name="upload"]');
    const preview=popup.querySelector(".upload-preview");
    let url;
    input.onchange=()=>{
      const file=input.files[0];
      if(url)URL.revokeObjectURL(url);
      if(file&&(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>10*1024*1024)){
        alert("请选择 10 MB 以内的 JPG、PNG 或 WebP 图片。");
        input.value="";
      }
      if(input.files.length){
        url=URL.createObjectURL(file);
        preview.src=url;
        preview.hidden=false;
        const remove=popup.querySelector("[name=remove]");
        if(remove)remove.checked=false;
      }else{
        preview.hidden=!old?.photo;
        if(old?.photo)preview.src=old.photo;
      }
    };
    popup.addEventListener("close",()=>{if(url)URL.revokeObjectURL(url);},{once:true});
  }

// 同名菜谱使用同一组照片。抓取时只保存公开图片链接和来源，不发送用户上传内容。
  function gallery(d){
    const web=Object.hasOwn(window.dishPhotos||{},d.name)?window.dishPhotos[d.name]:null;
    const mine=data.recipes.filter(r=>r.name===d.name && r.photo).sort((a,b)=>Number(b.id===d.id)-Number(a.id===d.id));
    const sources=mine.map((r,i)=>({src:r.photo,label:i?"我的作品 "+(i+1):"我的作品"}));
    if(web)sources.unshift({src:web.src,label:"豆果美食 · "+web.author+(web.title===d.name?"":"（"+web.title+"）"),url:web.url});
    return sources;
  }

  function photoTag(src,label){
    return '<img loading="lazy" referrerpolicy="no-referrer" src="'+esc(src)+'" alt="'+esc(label)+'">';
  }


  function cover(d){
    const sources=gallery(d);
    return '<span class="food covers">'+sources.slice(0,2).map(p=>photoTag(p.src,p.label)).join("")+dishPlaceholder+'</span>';
  }
  function attachGallery(d){
    const photos=gallery(d);
    if(!photos.length){content.insertAdjacentHTML("afterbegin",dishPlaceholder);return;}
    const group=document.createElement("div");
    group.className="gallery";
    group.innerHTML=photos.map(p=>'<figure>'+photoTag(p.src,p.label)+'<figcaption>'+
      (p.url?'<a target="_blank" rel="noopener noreferrer" href="'+esc(p.url)+'">'+esc(p.label)+' ↗</a>':esc(p.label))+'</figcaption></figure>').join("");
    content.prepend(group);
  }

  document.addEventListener("error",event=>{
    const img=event.target;
    if(!(img instanceof HTMLImageElement))return;
    if(img.closest(".covers"))img.remove();
    else if(img.closest(".gallery"))img.outerHTML=dishPlaceholder;
  },true);

  function browse(){
    root.innerHTML=title("菜品")+'<div class="tabs box"><button>全部菜品</button><button>收藏榜</button><button>发现</button></div>'+
      '<section class="box controls"><div class="bar"><div class="search">'+searchIcon+'<input type="search" aria-label="搜索菜品" placeholder="搜菜名、食材、口味"><span id="count"></span></div><button id="stars">'+star+' 收藏</button></div>'+
      '<div class="bar"><div id="chips"></div><button id="filters">'+filterIcon+' 筛选</button></div><div id="hint"></div></section><div id="results"></div>';
    root.querySelectorAll(".tabs button").forEach((btn,i)=>btn.onclick=()=>{
      tab=i; onlyStars=false;
      if(i===2)order=catalog().map(x=>[Math.random(),x.id]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
      results();
    });
    $(".search input").value=query;
    $(".search input").oninput=e=>{query=e.target.value;results();};
    $("#stars").onclick=()=>{onlyStars=!onlyStars;results();};
    $("#chips").innerHTML=["全部","家常综合","川菜","粤菜","湘菜","东北菜","自制"].map(c=>'<button>'+c+'</button>').join("");
    $("#chips").onclick=e=>{if(e.target.tagName==="BUTTON"){category=e.target.textContent;results();}};
    $("#filters").onclick=()=>openForm("筛选菜品",
      select("time","烹饪时长",["不限","15 分钟内","30 分钟内","45 分钟内"],limit?limit+" 分钟内":"不限")+
      select("taste","口味",["不限","清淡","香辣","鲜香","酸甜","下饭","汤羹"],flavor||"不限")+
      '<label>避开我的忌口<input type="checkbox" name="avoid" '+(avoidOnly?"checked":"")+'></label>',fd=>{
        limit=parseInt(fd.get("time"))||0; flavor=fd.get("taste")==="不限"?"":fd.get("taste");avoidOnly=fd.has("avoid");results();
      },"应用筛选");
    results();
  }
  function results(){
    let list=catalog();
    if(current==="browse"){
      const terms=query.trim().split(/[\s，、,]+/).filter(Boolean);
      list=list.filter(d=>(category==="全部"||category===d.category)&&(!onlyStars||liked(d.id))&&(!limit||d.minutes<=limit)&&
        (!avoidOnly||!conflicts(d).length)&&d.taste.includes(flavor)&&terms.every(t=>contains([d.name,d.ingredients,d.taste,d.category],t)));
      if(tab===1)list.sort((a,b)=>b.likes+Number(liked(b.id))-a.likes-Number(liked(a.id)));
      if(tab===2)list=list.filter(d=>!conflicts(d).length).sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id));
      $("#count").textContent=list.length+" 道";
      $("#stars").setAttribute("aria-pressed",onlyStars);
      $("#filters").setAttribute("aria-pressed",!!(limit||flavor||avoidOnly));
      root.querySelectorAll("#chips button,.tabs button").forEach(btn=>btn.setAttribute("aria-pressed",btn.parentElement.id==="chips"?btn.textContent===category:btn===root.querySelectorAll(".tabs button")[tab]));
      $("#hint").textContent=[tab===1?"按示例收藏数排序":tab===2?"已避开忌口，再点发现换一批":"",limit?limit+" 分钟内":"",flavor,avoidOnly?"避开忌口":""].filter(Boolean).join(" · ");
    } else list=current==="recipes"?data.recipes:list.filter(d=>liked(d.id));
    const out=$("#results");
    out.innerHTML=list.map(d=>{
      const photo=cover(d);
      const rank=tab===1&&current==="browse"?" · "+(d.likes+Number(liked(d.id)))+" 收藏":"";
      return '<article class="dish" data-id="'+d.id+'"><button class="info">'+photo+'<span><b>'+esc(d.name)+'</b><small>'+clock+' '+d.minutes+' 分钟'+(d.kcal?' · '+d.kcal+' kcal/份':'')+'</small><small>'+d.category+' <em>'+d.taste+'</em>'+rank+'</small></span></button>'+
       '<button class="fav" aria-label="'+(liked(d.id)?"取消收藏":"收藏")+esc(d.name)+'"'+press(liked(d.id))+'>'+star+'</button><button class="more" aria-label="更多操作">•••</button><button class="add" aria-label="加入食记">＋</button></article>';
    }).join("")||empty(current==="favorites"?"还没有收藏，点击菜品旁的星标即可收藏。":current==="recipes"?"还没有菜谱，记录你的第一道拿手菜吧。":"没有匹配的菜品，请调整关键词或筛选条件。");
    out.onclick=e=>{
      const row=e.target.closest("article");
      if(!row)return;
      const d=list.find(item=>item.id===row.dataset.id);
      if(e.target.closest(".fav")){
        if(save({stars:liked(d.id)?data.stars.filter(id=>id!==d.id):[...data.stars,d.id]})){results();notify(liked(d.id)?"已加入收藏":"已取消收藏");}
      }else if(e.target.closest(".add")) mealForm(d.name);
      else if(e.target.closest(".more")&&d.steps){
        openForm(d.name,select("action","操作",["编辑菜谱","删除菜谱"],"编辑菜谱"),fd=>{
          if(fd.get("action")==="编辑菜谱")setTimeout(()=>recipeForm(d),0);
          else if(confirm("删除这道菜谱和它的收藏记录？")&&save({recipes:data.recipes.filter(x=>x.id!==d.id),stars:data.stars.filter(id=>id!==d.id)}))results();
        },"确定");
      }else{
        const warning=conflicts(d);
        show(d.name,(warning.length?"与忌口匹配："+warning.join("、")+"\n":"")+"食材："+d.ingredients+(d.steps?"\n\n做法："+d.steps:"\n\n用时约 "+d.minutes+" 分钟。以上为示例数据。"));
        attachGallery(d);
      }
    };
  }
function journal(){
    const [year,month,day]=date.split("-").map(Number);
    const first=new Date(year,month-1,1);
    const offset=(first.getDay()+6)%7;
    const days=new Date(year,month,0).getDate();
    const today=dateKey(new Date());
    const entries=Object.entries(data.days).filter(([k])=>k.startsWith(date.slice(0,7))).flatMap(([,v])=>Object.values(v));
    const records=Object.entries(data.days[date]||{}).sort(([a],[b])=>meals.indexOf(a)-meals.indexOf(b));
    const monthTitle=year+" 年 "+month+" 月";
    let calendar=[..."一二三四五六日"].map(w=>'<span>'+w+'</span>').join("");
    for(let i=1-offset;i<=Math.ceil((days+offset)/7)*7-offset;i++){
      const d=new Date(year,month-1,i);
      const k=dateKey(d);
      calendar+='<button data-date="'+k+'" aria-label="'+k+'" class="'+(i<1||i>days?"outside ":"")+(Object.keys(data.days[k]||{}).length?"logged":"")+'"'+press(k===date)+'>'+d.getDate()+'</button>';
    }
    root.innerHTML=title("食记")+'<section class="box calendar"><header><h2>'+monthTitle+'</h2><button aria-label="上个月">‹</button><button aria-label="下个月">›</button><button>今天</button></header><div class="grid">'+calendar+'</div></section>'+
      '<div class="between total"><b>本月记录 '+entries.length+' 顿</b><small>已做 '+entries.filter(e=>e.done).length+' 顿 · 慢慢攒下家的味道</small></div>'+
      '<section class="box table"><div class="between"><h2>'+(date===today?"今天":month+" 月 "+day+" 日")+'的饭桌</h2><small>已记 '+records.length+' / '+meals.length+' 条</small></div>'+
      (records.length?records.map(([meal,r])=>'<button class="entry" data-meal="'+meal+'">'+(r.photo?'<img alt="餐食照片" src="'+esc(r.photo)+'">':'')+'<span><b>'+meal+'</b><small>'+esc(r.note||"照片记录")+'</small></span><em>'+(r.done?"已做":"计划")+' ›</em></button>').join(""):'<div class="nothing"><span>三餐夜宵<br>慢慢安排</span>这一天，想吃点什么？<small>拍张照或写一句，留住这一顿</small></div>')+
      (records.length<meals.length?'<button class="log">＋ 记录这一顿</button>':'')+'</section>';
    root.querySelectorAll(".calendar header button").forEach((btn,i)=>btn.onclick=()=>{
      date=i===2?dateKey(new Date()):dateKey(new Date(year,month-1+(i===0?-1:1),1));journal();
    });
    $(".grid").onclick=e=>{if(e.target.dataset.date){date=e.target.dataset.date;journal();}};
    if($(".log")) $(".log").onclick=()=>mealForm();
    root.querySelectorAll(".entry").forEach(btn=>btn.onclick=()=>mealForm("",btn.dataset.meal));
  }

  async function photoURL(file){
    const img=await createImageBitmap(file);
    const canvas=document.createElement("canvas");
    const ratio=Math.min(1,640/Math.max(img.width,img.height));
    canvas.width=Math.max(1,Math.round(img.width*ratio));
    canvas.height=Math.max(1,Math.round(img.height*ratio));
    canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);img.close();
    img.close();
    return canvas.toDataURL("image/jpeg",0.76);
  }
  function mealForm(dish="",editing="",cooked=false){
    const chosen=editing||meals.find(m=>!data.days[date]?.[m])||"晚餐";
    const record=data.days[date]?.[chosen];
    openForm(editing?"编辑食记":dish?"加入食记":"记录这一顿",
      '<label>日期<input type="date" name="day" required min="1000-01-01" max="9999-12-31" value="'+date+'" '+(editing?"readonly":"")+'></label>'+
      select("slot","餐次",editing?[editing]:meals,chosen)+
      '<label class="stack">吃了什么？<textarea name="note" maxlength="500" placeholder="写一句，或选择一张照片">'+esc(dish||record?.note||"")+'</textarea></label>'+
      '<label class="stack">餐食照片<input type="file" name="photo" accept="image/*"></label>'+
      (editing&&record.photo?'<label>移除原照片<input name="clear" type="checkbox"></label>':'')+
      '<label>已经做了<input type="checkbox" name="done" '+((editing?record.done:cooked||!dish)?"checked":"")+'></label>'+
      (editing?'<button type="button" id="removeMeal">删除本条食记</button>':""),
      async fd=>{
        const day=fd.get("day"),slot=fd.get("slot"),file=fd.get("photo");
        const prev=data.days[day]?.[slot];
        const note=fd.get("note").trim();
        if(!editing&&prev&&!dish){alert("该餐次已有记录，请选择其他餐次或编辑原记录。");return false;}
        const photo=file.size?await photoURL(file):fd.has("clear")?"":prev?.photo||"";
        if(!note&&!photo){alert("请填写文字或添加照片。");return false;}
        const item={note:dish&&prev?.note&&note?[prev.note,note].join("、"):note,photo,done:fd.has("done")||(!editing&&!!prev?.done)};
        if(!save({days:{...data.days,[day]:{...data.days[day],[slot]:item}}}))return false;
        date=day;
        closePlan(); visit("journal");
      });
    if(editing)$("#removeMeal").onclick=()=>{
      if(!confirm("删除这条食记？"))return;
      const day={...data.days[date]};
      delete day[editing];
      if(save({days:{...data.days,[date]:day}})){popup.close();journal();}
    };
  }
  const closePlan=setupPlanner({openForm,mealForm,visit,esc,icon,star,clock,save,getData:()=>data,catalog,cover});
  const forum=createForum({root,dishPlaceholder,esc,icon,star,searchIcon,openForm,photoURL,notify,getData:()=>data,mealForm});
  nav[2].onclick=()=>visit("forum");
  nav[0].onclick=()=>visit("home");
  nav[1].onclick=()=>visit("browse");
  nav[3].onclick=()=>visit("journal");
  nav[4].onclick=()=>visit("mine");
  $(".tools button:nth-child(2)").onclick=()=>visit("recipes");
})();







