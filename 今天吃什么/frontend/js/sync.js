// 登录后按账号载入个人数据。
const kitchenRecipes=[];
window.douguo=Object.create(null);
window.dishPhotos=Object.create(null);

(async function connect(){
  const api=accounts.api;
  const status=document.createElement("div");
  status.setAttribute("role","status");
  status.style.cssText="position:fixed;bottom:85px;left:50%;transform:translateX(-50%);padding:12px 18px;border-radius:14px;background:#472a19;color:white;z-index:999;text-align:center;font-size:14px";
  document.body.append(status);
  status.textContent="正在读取菜谱和个人数据…";
  const main=document.querySelector("main");
  main.inert=true;
  let revision,busy=false;
  const queue=[];
  function retry(text,action){
    status.hidden=false;
    status.textContent=text+" ";
    const btn=document.createElement("button");
    btn.style.color="#ffbf85";
    btn.textContent="重试";
    btn.onclick=action;
    status.append(btn);
  }
  async function request(path,body){
    const response=await accounts.fetch(api+path,{
      method:body?"PUT":"GET",
      headers:{...(body?{"Content-Type":"application/json"}:{})},
      body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)
    });
    if(response.status===413)throw new Error("413");
    if(!response.ok)throw new Error(String(response.status));
    return response.json();
  }
  async function flush(){
    if(busy)return;
    busy=true;
    status.hidden=false;
    status.textContent="保存中…";
    try{
      while(queue.length){
        const saved=await request("/me",{revision,data:queue[0]});
        revision=saved.revision;
        const changed=queue.shift();
        if(changed.recipes)window.dispatchEvent(new Event("recipes-saved"));
      }
      status.hidden=true;
    }catch(e){
      if(e.message==="422")status.textContent="记录格式有误，未能保存。请刷新后检查输入。";
      else if(e.message==="413")status.textContent="内容过大，未保存。请减少上传的照片。";
      else if(e.message==="409")status.textContent="其他页面已更新，本页修改未保存。请先记录修改，再刷新。";
      else retry("未保存，请检查服务连接",flush);
    }finally{busy=false}
  }
  window.addEventListener("beforeunload",e=>{
    if(queue.length){e.preventDefault();e.returnValue=true;}
  });
  try{
    status.hidden=true;
    if(!await accounts.init())return;
    document.body.classList.remove("locked");
    status.hidden=false;
    const [catalog,member]=await Promise.all([request("/recipes"),request("/me")]);
    if(!catalog.length)throw new Error("empty");
    const data=member.data;
    revision=member.revision;
    for(const row of catalog){
      if(row.recipe)kitchenRecipes.push(row.recipe);
      if(row.photo)window.dishPhotos[row.dish.name]=row.photo;
      if(row.source_data)window.douguo[row.dish.name]=row.source_data;
    }
    Object.assign(preferences,data.preferences);
    const snapshots=new Map(Object.entries(data).map(([k,v])=>[k,JSON.stringify(v)]));
    window.mealDB={pending:()=>queue.length,data,counts:()=>request("/favorites/counts"),publications:()=>request("/publications"),dishes:catalog.map(x=>x.dish),update(patch){
      const changes={};
      for(const [k,v] of Object.entries(patch)){
        const text=JSON.stringify(v);
        if(text===snapshots.get(k))continue;
        snapshots.set(k,text);
        changes[k]=JSON.parse(text);
      }
      if(Object.keys(changes).length){queue.push(changes);flush()}
      return true;
    }};
    status.hidden=true;
    const script=document.createElement("script");
    script.src="js/pages.js";
    script.onload=()=>{main.inert=false};
    script.onerror=()=>retry("页面加载失败",()=>location.reload());
    document.head.append(script);
  }catch(e){retry("连接或迁移失败，请检查 FastAPI 和 MySQL",()=>location.reload())}
})();
