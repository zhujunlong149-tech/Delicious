function setupPlanner({dateKey,meals,select,saveDays,openForm,mealForm,visit,esc,icon,star,clock,save,getData,catalog,cover}) {
  const fridge=$(".tools button:first-child");
  const panel=$("#plan");
  const pantryKey="fridge",planKey="plan";
  const load=(k,v)=>mealDB.data[k]??v;
  const store=(k,v)=>mealDB.update({[k]:v});
  const canonical={西红柿:"番茄",蒜:"大蒜",蒜头:"大蒜",生姜:"姜",小葱:"葱",大葱:"葱",马铃薯:"土豆",菜花:"花菜",藕:"莲藕",猪排骨:"排骨",芫荽:"香菜",花椰菜:"花菜",蛋:"鸡蛋"};
  let stock=load(pantryKey,[]);
  let plan=load(planKey,null);
  let view=0,only=false,hide=false,interval;
  const summarize=()=>fridge.querySelector("small").textContent=stock.length?stock.length+" 种 · "+stock.slice(0,2).join("、"):"暂无食材";
  summarize();
  fridge.onclick=()=>{
    openForm("冰箱配菜",'<label class="stack">现有食材<textarea name="stock" placeholder="例如：番茄、鸡蛋、土豆">'+esc(stock.join("、"))+'</textarea></label><small>用顿号、逗号或空格分隔，只填食材名。清空后保存即可重置。</small><div class="quick"></div>',fd=>{
      const items=[...new Set(fd.get("stock").split(/[，、,;；\s/]+/).filter(Boolean).map(t=>Object.hasOwn(canonical,t)?canonical[t]:t))];
      if(!store(pantryKey,items))return false;
      stock=items;summarize();
    });
    const input=$("#editor textarea");
    for(const item of ["鸡蛋","番茄","猪肉","豆腐","青椒","南瓜","排骨","香菇","黄瓜","西兰花"]){
      const btn=document.createElement("button");
      btn.type="button";btn.textContent="＋"+item;
      btn.onclick=()=>{if(!input.value.split(/[，、,;；\s]+/).includes(item))input.value+=(input.value?"、":"")+item;};
      $(".quick").append(btn);
    }
  };
  const seasoning="盐 菜籽油 酱油 醋 香油 芝麻 白糖 冰糖 豆瓣酱 花椒 大蒜 姜 葱 八角 淀粉 番茄酱".split(" ");
  const meat="牛腩 鸡腿肉 瘦猪肉 排骨 牛肉末 猪肉 五花肉 鸡蛋 鸡肉 鸡翅 鲈鱼 鱼头".split(" ");
  const has=k=>stock.includes(k)||(k==="牛肉末"&&stock.includes("牛肉"));
  const found=d=>Object.keys(d.ingredients).filter(has);
  const allowed=d=>!parseAvoid(preferences.忌口).some(t=>contains([d.name,...Object.keys(d.ingredients),catalog().find(x=>!x.steps&&x.name===d.name)?.ingredients||""],t));
  function ranked(kind){
    const style=["","辣椒","清蒸","鲜香","白糖","豆瓣酱"][preferences.口味];
    return kitchenRecipes.filter(d=>d.kind===kind&&allowed(d)).map(d=>{
      const parts=Object.keys(d.ingredients).filter(k=>!seasoning.includes(k));
      const hits=parts.filter(has).length;
      const taste=catalog().find(x=>!x.steps&&x.name===d.name)?.taste||"";
      const match=style&&(style in d.ingredients||d.name.includes(style)||taste.includes(style));
      const category=catalog().find(x=>!x.steps&&x.name===d.name)?.category;
      const regions={川渝:["川菜"],粤港:["粤菜"],东北:["东北菜"],湘赣:["湘菜"]};
      const local=regions[preferences.地区]?.includes(category)||
        (preferences.地区==="江浙"&&/糖醋|清蒸|葱油/.test(d.name))||
        (preferences.地区==="西北"&&/牛肉|土豆/.test(d.name));
      const scene=preferences.场景==="工作简餐"?20/d.minutes:preferences.场景==="朋友聚餐"&&d.minutes>=25?1:0;
      const score=(local?4:0)+scene+1000*hits/Math.max(1,parts.length)+hits*15+found(d).length*2+(match?3:0)+
        (preferences.做法==="快手做"?1/d.minutes:preferences.做法==="慢慢炖"?d.minutes/100:0)+(style?0:Math.random());
      return {d,score};
    }).sort((a,b)=>b.score-a.score).map(x=>x.d);
  }
  setupTools({ranked,allowed,openForm,esc,select,meals,dateKey,getData,saveDays});
  const byName=name=>kitchenRecipes.find(d=>d.name===name);
  const selected=()=>plan.names.map(byName);
  const persist=()=>store(planKey,plan);
  const kitchen=$("nav");
  function leave(){
    panel.hidden=true;kitchen.hidden=false;clearInterval(interval);
    if(location.hash==="#menu")history.replaceState(null,"",location.pathname+location.search);
    visit("home");
  }
  function enter(){
    if(!plan||!plan.names.every(n=>byName(n)&&allowed(byName(n)))){leave();return;}
    preferences.人数=plan.n;render();
    $("main").hidden=true;$("#pages").hidden=true;kitchen.hidden=true;panel.hidden=false;
    view=0;only=hide=false;draw();window.scrollTo(0,0);
  }
  window.addEventListener("hashchange",()=>{if(location.hash==="#menu")enter();else if(!panel.hidden)leave();});
  $("#generate").onclick=()=>{
    const {hot,cold,soup}=portions();
    const names=[],gaps=[];
    for(const [kind,count] of [["热菜",hot],["凉菜",cold],["汤",soup]]){
      if(!count)continue;
      const items=ranked(kind).slice(0,count);
      names.push(...items.map(x=>x.name));
      if(items.length<count)gaps.push(kind+"缺 "+(count-items.length)+" 道");
    }
    if(!names.length){show("暂无合适的菜品","现有菜谱都与忌口冲突，请补充合适的菜谱。");return;}
    plan={names,n:preferences.人数,gaps,checked:[],removed:[],done:[],notes:{},until:0};
    persist();
    location.hash="menu";
  };
  const group=k=>meat.includes(k)?"肉禽蛋鱼":seasoning.includes(k)?"调味料":["豆腐","面粉","可乐","紫菜","海带"].includes(k)?"豆制品与其他":"蔬果菌菇";
  const unit=k=>k==="鸡蛋"?"个":["料酒","辣椒油","酱油","醋","香油","菜籽油","可乐"].includes(k)?"ml":"g";
  function amountFor(k,amount){
    const factor=plan.n===1?.6:plan.n===2?1:plan.n/(plan.names.length*1.05);
    const grams=amount*factor;
    const step=k==="鸡蛋"||grams<20?1:grams<100?5:10;
    return Math.max(1,Math.round(grams/step)*step);
  }
  function groceries(){
    const totals=new Map();
    for(const d of selected()){
      for(const [k,amount] of Object.entries(d.ingredients)){
        if(plan.removed.includes(k))continue;
        const entry=totals.get(k)||{k,uses:[],qty:0};
        const value=amountFor(k,amount);
        entry.uses.push(d.name+" · "+value+unit(k));
        entry.qty+=value;totals.set(k,entry);
      }
    }
    return [...totals.values()];
  }
  const dishText=()=>plan.n+" 人菜单\n"+selected().map(d=>d.kind+" · "+d.name).join("\n");
  async function copy(text,share=false){
    try{
      if(share&&navigator.share){await navigator.share({title:"今天吃什么",text});return;}
      await navigator.clipboard.writeText(text);
      show("已复制",share?"已复制菜单，可粘贴给朋友。":"已复制当前清单。");
    }catch(e){if(e.name!=="AbortError")show("长按复制",text);}
  }
  const menuCard=(d,i)=>{
    const hits=found(d);
    const meta=catalog().find(x=>!x.steps&&x.name===d.name);
    const photo=meta?cover(meta):"";
    return '<article class="plate">'+photo+'<div><small>'+d.kind+" · "+d.minutes+' 分钟</small><b>'+d.name+'</b><small>'+(hits.length?"冰箱已有 "+hits.join("、"):Object.keys(d.ingredients).slice(0,3).join("、"))+'</small></div><button class="pill" data-swap="'+i+'">换一道</button></article>';
  };
  function swap(i){
    const old=selected()[i];
    const options=ranked(old.kind).filter(d=>!plan.names.includes(d.name));
    if(!options.length){show("暂无替换菜品","没有其他符合忌口的同类菜品。");return;}
    openForm("替换"+old.name,'<label class="stack">选择'+old.kind+'<select name="new">'+options.map(d=>'<option value="'+d.name+'">'+d.name+" · 冰箱命中 "+found(d).length+" 项</option>").join("")+'</select></label><small>换菜将重新计算采购量，已备状态将重置。</small>',fd=>{
      plan.names[i]=fd.get("new");plan.checked=[];plan.removed=[];
      plan.done=plan.done.filter(n=>n!==old.name);
      persist();draw();
    },"确认换菜");
  }
  const checked=k=>plan.checked.includes(k);
  const visible=item=>!(hide&&has(item.k))&&!(only&&checked(item.k));
  function shopping(all){
    const visibleItems=all.filter(visible);
    const done=all.filter(x=>checked(x.k)).length;
    let html='<h2>食材清单 <small>已备 '+done+' / 共 '+all.length+' 件</small></h2><progress max="'+(all.length||1)+'" value="'+done+'"></progress>'+
      '<div class="split"><small>点击食材标记已备</small><label><input type="checkbox" id="stockOff" '+(hide?"checked":"")+'>冰箱去重</label><label><input id="todo" type="checkbox" '+(only?"checked":"")+'>只看未买</label></div>'+
      '<p class="tip">冰箱按名称匹配，请核对余量。点“用途”查明细或移除。</p>';
    if(plan.removed.length)html+='<button class="pill" id="restore">恢复移除的 '+plan.removed.length+' 项</button>';
    if(!visibleItems.length)html+='<p class="blank">当前没有待显示的食材</p>';
    for(const type of ["肉禽蛋鱼","蔬果菌菇","豆制品与其他","调味料"]){
      const rows=visibleItems.filter(x=>group(x.k)===type);
      if(!rows.length)continue;
      const num=rows.filter(x=>checked(x.k)).length;
      html+='<div class="between"><b>'+type+' <small>'+num+'/'+rows.length+'</small></b><button class="pill" data-all="'+type+'">'+(num===rows.length?"取消已备":"这类买齐")+'</button></div><div class="buyGrid">';
      for(const item of rows){
        const {k,qty,uses}=item;
        const emoji=({鸡蛋:"🥚",鸡肉:"🍗",鸡翅:"🍗",鲈鱼:"🐟",番茄:"🍅",南瓜:"🎃",黄瓜:"🥒",土豆:"🥔",胡萝卜:"🥕",香菇:"🍄",大蒜:"🧄",西兰花:"🥦",辣椒:"🌶️",青椒:"🫑",茄子:"🍆",姜:"🫚",盐:"🧂"})[k]||(["肉禽蛋鱼","蔬果菌菇","豆制品与其他","调味料"].map((x,i)=>x===group(k)?["🥩","🥬","🍚","🫙"][i]:"").join(""));
        html+='<div class="buyItem"><button data-check="'+k+'" aria-pressed="'+checked(k)+'"><span>'+(checked(k)?"✓":"")+'</span><span class=mini>'+emoji+'</span><b>'+k+'</b>'+(has(k)?'<em>已有</em>':'')+'</button><div><strong>'+qty+unit(k)+'</strong><button data-use="'+k+'">用途 · '+uses.length+' 处 ﹀</button></div></div>';
      }
      html+='</div>';
    }
    return html;
  }
  function toggle(arr,k){return arr.includes(k)?arr.filter(x=>x!==k):[...arr,k];}
  function wireShopping(all){
    $("#stockOff").onchange=e=>{hide=e.target.checked;draw();};
    $("#todo").onchange=e=>{only=e.target.checked;draw();};
    if($("#restore"))$("#restore").onclick=()=>{plan.removed=[];persist();draw();};
    const remove=k=>{if(confirm("从采购清单移除"+k+"？菜谱本身不会改变。")){plan.removed.push(k);persist();draw();}};
    panel.querySelectorAll("[data-check]").forEach(btn=>{
      const k=btn.dataset.check;
      let timer,held;
      btn.onpointerdown=()=>{held=false;timer=setTimeout(()=>{held=true;remove(k);},700);};
      btn.onpointerup=btn.onpointerleave=btn.onpointercancel=()=>clearTimeout(timer);
      btn.onclick=()=>{if(!held){plan.checked=toggle(plan.checked,k);persist();draw();}held=false;};
    });
    panel.querySelectorAll("[data-use]").forEach(btn=>btn.onclick=()=>{
      const item=all.find(x=>x.k===btn.dataset.use);
      show(item.k+"的用途",item.uses.join("\n"));
      const del=document.createElement("button");
      del.type="button";del.textContent="移出采购清单";del.className="pill";
      del.onclick=()=>{dialog.close();remove(item.k);};
      content.append(document.createElement("br"),del);
    });
    panel.querySelectorAll("[data-all]").forEach(btn=>btn.onclick=()=>{
      const keys=all.filter(x=>visible(x)&&group(x.k)===btn.dataset.all).map(x=>x.k);
      plan.checked=keys.every(checked)?plan.checked.filter(k=>!keys.includes(k)):[...new Set([...plan.checked,...keys])];
      persist();draw();
    });
  }
function cooking(){
    const priority=d=>d.minutes>=35?0:d.kind==="凉菜"?1:d.kind==="汤"?3:2;
    const sorted=selected().sort((a,b)=>priority(a)-priority(b)||b.minutes-a.minutes);
    return '<h2>操作步骤 <small>已做 '+plan.done.length+' / '+sorted.length+' 道</small></h2><p class="tip">先做耗时长的菜，再准备凉菜和快炒。可在等待时处理下一道的食材。</p>'+
      sorted.map((d,i)=>{
        const index=plan.names.indexOf(d.name),done=plan.done.includes(d.name);
        const kcal=catalog().find(x=>!x.steps&&x.name===d.name)?.kcal;
        return '<article class="cook"><div class="between"><div><b>'+(i+1)+'. '+d.name+'</b><small>'+d.kind+' · '+d.minutes+' 分钟 '+(kcal?" · 约 "+kcal+" kcal/份":"")+'</small></div><div><small class="difficulty">难度 '+("★".repeat(d.minutes>=35?3:d.minutes>=15?2:1))+'</small><button class="pill" data-note="'+index+'">备注</button> <button class="pill" data-done="'+index+'">'+(done?"✓ 已做":"完成")+'</button></div></div>'+
          (plan.notes[d.name]?'<p class="tip">'+esc(plan.notes[d.name])+'</p>':'')+
          '<details '+(!done&&d===sorted.find(x=>!plan.done.includes(x.name))?"open":"")+'><summary>制作步骤</summary><p class="mise">'+Object.entries(d.ingredients).map(([k,v])=>k+" "+amountFor(k,v)+unit(k)).join("、")+'</p><ol>'+d.steps.map(s=>'<li>'+s+'</li>').join("")+'</ol></details></article>';
      }).join("");
  }
  function timerTick(){
    const left=Math.ceil((plan.until-Date.now())/1000);
    if(plan.until&&left<=0){
      plan.until=0;persist();
      if(!dialog.open&&!$("#editor").open)show("计时结束","请检查锅里的菜。");
    }
    $("#timer").textContent=plan.until?Math.floor(left/60)+":"+String(left%60).padStart(2,"0"):"开启计时";
  }
  function draw(){
    clearInterval(interval);
    const all=groceries(),dishes=selected(),n=plan.n;
    const ids=dishes.map(d=>catalog().find(x=>!x.steps&&x.name===d.name)?.id).filter(Boolean);
    const saved=ids.every(id=>getData().stars.includes(id));
    const minutes=dishes.reduce((sum,d)=>sum+d.minutes,0);
    const matched=all.filter(x=>has(x.k)).length;
    const labels=["菜单","采购","做饭"],counts=[dishes.length,all.length,dishes.length];
    panel.innerHTML='<h1><button id="return" aria-label="返回首页">‹</button>今天吃什么</h1>'+
      '<div class="split topRow"><h2>这桌的清单与步骤</h2><button class="pill" id="share">↗ 分享</button><button class="pill" id="saveMenu">'+(saved?"★ 已收藏":"☆ 收藏")+'</button></div>'+
      '<div class="switcher">'+labels.map((t,i)=>'<button aria-pressed="'+(i===view)+'">'+[icon(icons.rice),icon(icons.list),clock][i]+t+' <small>'+counts[i]+'</small></button>').join("")+'</div>'+
      '<div class="between"><small>按 '+n+' 人估算 · '+["冰箱已有 "+matched+" 种食材","同类用量已合并","顺序制作约 "+minutes+" 分钟"][view]+'</small><button id="adjust">调整菜单 ›</button></div>'+
      '<section class="box sheet">'+(view===1?shopping(all):view===2?cooking():'<h2>这桌吃什么 <small>'+["凉菜","热菜","汤"].map(k=>{const total=dishes.filter(d=>d.kind===k).length;return total?total+k:"";}).filter(Boolean).join(" · ")+'</small></h2>'+
      '<p class="tip">'+(plan.gaps.length?"已避开忌口，"+esc(plan.gaps.join("，")):stock.length?"已优先搭配冰箱食材，点击换一道可调整。":"可在首页录入冰箱食材，优先用家里有的食材。")+'</p>'+dishes.map(menuCard).join(""))+'</section>'+
      '<footer class="actions"><button id="utility">'+(view===2?clock+'<span id="timer"></span>':icon(icons.list)+(view?"复制清单":"复制菜单"))+'</button><button id="logTable">'+icon(icons.calendar)+'加入食记</button><button id="advance">'+["查看采购清单 ›","开始做饭 ›",plan.done.length===dishes.length?"已做完 · 加入食记":"标记已做"][view]+'</button></footer>';
    const change=i=>{view=i;draw();window.scrollTo(0,0);};
    $("#return").onclick=leave;
    $("#adjust").onclick=()=>view?change(0):leave();
    panel.querySelectorAll(".switcher button").forEach((b,i)=>b.onclick=()=>change(i));
    $("#share").onclick=()=>copy(dishText(),true);
    $("#saveMenu").onclick=()=>{
      if(saved&&!confirm("取消这桌所有菜品的收藏？"))return;
      const stars=getData().stars;
      if(save({stars:saved?stars.filter(id=>!ids.includes(id)):[...new Set([...stars,...ids])]})){
        draw();show(saved?"已取消收藏":"已收藏整桌菜品","可在“我的 → 收藏”查看菜品。");
      }
    };
    panel.querySelectorAll("[data-swap]").forEach(btn=>btn.onclick=()=>swap(+btn.dataset.swap));
    $("#logTable").onclick=()=>mealForm(plan.names.join("、"),"",plan.done.length===dishes.length);
    $("#advance").onclick=()=>{
      if(view<2)return change(view+1);
      if(plan.done.length===dishes.length)return $("#logTable").click();
      plan.done=[...plan.names];persist();draw();
    };
    $("#utility").onclick=()=>{
      if(view===0)return copy(dishText());
      if(view===1){
        const text=all.filter(visible).map(x=>(checked(x.k)?"☑ ":"□ ")+x.k+" "+x.qty+unit(x.k)).join("\n");
        if(!text)return show("采购清单","没有可复制的项目。");
        return copy(text);
      }
      if(plan.until){if(confirm("取消当前计时？")){plan.until=0;persist();timerTick();}return;}
      openForm("厨房计时器",'<label>分钟<input type="number" required min="1" max="240" name="minutes" value="5"></label><small>请保持做饭页面打开，结束时会在页面内提醒。</small>',fd=>{
        plan.until=Date.now()+Number(fd.get("minutes"))*60000;persist();timerTick();
      },"开始计时");
    };
    if(view===1)wireShopping(all);
    if(view===2){
      timerTick();interval=setInterval(timerTick,1000);
      panel.querySelectorAll("[data-note]").forEach(btn=>btn.onclick=()=>{
        const name=plan.names[btn.dataset.note];
        openForm(name+" · 备注",'<label class="stack">烹饪提醒<textarea name="note" maxlength="300">'+esc(plan.notes[name]||"")+'</textarea></label>',fd=>{
          plan.notes[name]=fd.get("note").trim();persist();draw();
        });
      });
      panel.querySelectorAll("[data-done]").forEach(btn=>btn.onclick=()=>{
        plan.done=toggle(plan.done,plan.names[btn.dataset.done]);persist();draw();
      });
    }
  }
  if(location.hash==="#menu")enter();
  return ()=>{
    if(panel.hidden)return;
    panel.hidden=true;kitchen.hidden=false;clearInterval(interval);
    history.replaceState(null,"",location.pathname+location.search);
  };
}



