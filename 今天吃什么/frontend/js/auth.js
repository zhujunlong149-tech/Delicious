// HttpOnly Cookie 由浏览器管理。页面标记防止旧标签页向新账号写入数据。
const accounts=(()=>{
  const api="/api";
  const channel=new BroadcastChannel("meal-accounts");
  let tag="",name="";
  const legacyKey="meal.forum.member";
  const reload=()=>location.replace(location.pathname+location.search);
  channel.onmessage=reload;
  window.addEventListener("pageshow",e=>{if(e.persisted)reload()});
  function changed(){
    channel.postMessage("changed");
    reload();
  }
  async function send(path,payload){
    const res=await fetch(api+"/auth/"+path,{method:payload?"POST":"GET",credentials:"include",cache:"no-store",
      headers:{"X-Meal-Session":tag||"start","Content-Type":"application/json"},
      body:payload?JSON.stringify(payload):undefined,signal:AbortSignal.timeout(12000)});
    const result=await res.json();
    if(!res.ok)throw Error(typeof result.detail==="string"?result.detail:"请检查用户名和密码格式");
    return result;
  }
  async function authorized(url,options){
    const res=await fetch(url,{...options,credentials:"include",cache:"no-store",
      headers:{...options.headers,"X-Meal-Session":tag}});
    if(res.status===401)reload();
    return res;
  }
  const password=(label,key,auto="new-password")=>'<label>'+label+'<input type="password" name="'+key+'" autocomplete="'+auto+'" required minlength="8" maxlength="128" placeholder="8 至 128 位"></label>';
  function form(register=false,username=""){
    let shell=document.getElementById("authScreen");
    if(!shell){
      shell=document.createElement("section");shell.id="authScreen";document.body.append(shell);
    }
    const legacy=["127.0.0.1","localhost"].includes(location.hostname)&&localStorage.getItem(legacyKey);
    shell.innerHTML='<div class="authBox"><div class="authArt"><strong>今天吃什么</strong><p>从冰箱里已有的食材，安排今天的一餐。</p></div>'+
      '<form id="authForm"><h1>'+(register?"创建账号":"欢迎回来")+'</h1>'+
      '<label>用户名<input name="username" autocomplete="username" required minlength="3" maxlength="24" pattern="[a-zA-Z0-9_一-龥]{3,24}" title="3 至 24 位汉字、字母、数字或下划线" placeholder="3 至 24 位汉字、字母、数字或下划线"></label>'+
      password("密码","password",register?"new-password":"current-password")+
      (register?password("确认密码","confirm"):"")+
      (register?'<small>用户名将作为初始公开昵称，可在“我的”中修改。</small>':"")+
      (register&&legacy?'<label class="bindOld"><input type="checkbox" name="bind">将此浏览器的旧数据绑定到新账号</label><small>仅在旧菜谱、食记和帖子属于你时勾选。绑定后不能重复领取。</small>':"")+
      (!register&&legacy?'<small>首次使用账号功能？注册时可选择保留此浏览器里的旧数据。</small>':"")+
      '<div id="authError" role="alert"></div><button class="authSubmit">'+(register?"注册并登录":"登录")+'</button>'+
      '<button id="authSwitch" type="button">'+(register?"已有账号，去登录":"还没有账号？立即注册")+'</button></form></div>';
    const f=shell.querySelector("form");
    f.elements.username.value=username;
    f.querySelector("#authSwitch").onclick=()=>form(!register,f.elements.username.value);
    f.onsubmit=async e=>{
      e.preventDefault();
      const data=new FormData(f),btn=f.querySelector(".authSubmit"),msg=f.querySelector("#authError");
      const payload={username:data.get("username"),password:data.get("password")};
      if(register&&payload.password!==data.get("confirm")){msg.textContent="两次输入的密码不一致";return}
      if(register&&data.has("bind"))payload.legacy=legacy;
      btn.disabled=true;msg.textContent="";
      try{
        await send(register?"register":"login",payload);
        if(payload.legacy)localStorage.removeItem(legacyKey);
        changed();
      }catch(err){msg.textContent=err instanceof TypeError?"无法连接服务，请检查网站是否已启动":err.message;btn.disabled=false}
    };
  }
  function ready(){
    if(!window.mealDB?.pending())return true;
    alert("还有数据未保存，请等待同步完成。");return false;
  }
  return {api,fetch:authorized,get name(){return name},
    async init(){
      const me=await send("session");
      if(!me.tag){form();return false}
      tag=me.tag;name=me.username;
      return true;
    },
    async logout(){
      if(!ready())return;
      try{await send("logout",{});changed()}catch(e){alert(e.message)}
    },
    change(openForm){
      openForm("修改密码",password("原密码","current","current-password")+password("新密码","password")+password("确认新密码","confirm")+
        "<small>修改成功后，其他设备需重新登录。</small>",async fd=>{
        if(!ready())return false;
        if(fd.get("password")!==fd.get("confirm")){alert("两次输入的新密码不一致");return false}
        try{await send("password",{current:fd.get("current"),password:fd.get("password")});changed()}
        catch(e){alert(e.message);return false}
      },"确认修改");
    }
  };
})();

