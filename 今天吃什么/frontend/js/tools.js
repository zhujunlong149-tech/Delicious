// 预览只保存在弹窗内，确认后将空闲餐次一次写入食记。
function setupTools({ranked,allowed,openForm,esc,select,meals,dateKey,getData,saveDays}){
  const buttons=document.querySelectorAll(".tools button");
  const today=()=>dateKey(new Date());
  function candidates(){
    const {hot,cold,soup}=portions();
    const used=new Map();
    return [["热菜",hot],["凉菜",cold],["汤",soup]].filter(([,n])=>n).map(([type,n])=>{
      const pool=ranked(type);
      return ()=>{
        const picks=pool.map((d,i)=>({d,score:(used.get(d.name)||0)*pool.length*2+i+Math.random()*3}))
          .sort((a,b)=>a.score-b.score).slice(0,n);
        for(const {d} of picks)used.set(d.name,(used.get(d.name)||0)+1);
        return picks.map(x=>x.d.name);
      };
    });
  }
  function commit(records){
    const days={...getData().days};
    const fresh=records.filter(r=>!days[r.day]?.[r.slot]&&r.note);
    if(!fresh.length){alert("没有可添加的餐次，请更换日期或餐次。");return false}
    for(const {day,slot,note} of fresh){
      days[day]={...days[day],[slot]:{note,photo:"",done:false}};
    }
    return saveDays(days,fresh[0].day);
  }
  buttons[2].onclick=()=>{
    let records=[];
    openForm("多日计划",'<label>开始日期<input type="date" required min="1000-01-01" max="9999-12-24" name="start" value="'+today()+'"></label>'+
      select("length","安排天数",["2 天","3 天","4 天","5 天","6 天","7 天"],"3 天")+
      select("slot","每天安排",[...meals,"午餐和晚餐"],"晚餐")+
      '<div class="toolBar"><span>'+preferences.人数+' 人 · 沿用首页偏好</span><button type="button">换一批 ↻</button></div>'+
      '<div class="menuPreview"></div><small>已有食记会保留。可选菜品不足时按实际数量安排。</small>',
      ()=>commit(records),"加入食记");
    const f=$("#editor form");
    function preview(){
      records=[];
      const fd=new FormData(f),start=fd.get("start");
      if(!start){f.querySelector(".menuPreview").textContent="请选择日期";return}
      const slots=fd.get("slot")==="午餐和晚餐"?["午餐","晚餐"]:[fd.get("slot")];
      const choose=candidates();
      const cursor=new Date(start+"T12:00:00");
      for(let i=0;i<parseInt(fd.get("length"));i++,cursor.setDate(cursor.getDate()+1)){
        const day=dateKey(cursor);
        for(const slot of slots){
          const taken=!!getData().days[day]?.[slot];
          records.push({day,slot,taken,note:taken?"":choose.flatMap(fn=>fn()).join("、")});
        }
      }
      f.querySelector(".menuPreview").innerHTML=records.map(r=>'<div><b>'+r.day.slice(5)+' '+r.slot+'</b><span>'+esc(r.taken?"已有记录，跳过":r.note||"无符合忌口的菜品")+'</span></div>').join("");
      const count=records.filter(r=>r.note).length;
      f.querySelector(".primary").textContent="加入食记（"+count+" 餐）";
      f.querySelector(".primary").disabled=!count;
    }
    f.onchange=preview;
    f.querySelector(".toolBar button").onclick=preview;
    preview();
  };
  buttons[3].onclick=()=>{
    let selected;
    openForm("随机外卖",select("kind","想吃什么",["随便吃点","主食","热菜"],"随便吃点")+
      select("slot","餐次",meals, new Date().getHours()<13?"午餐":"晚餐")+
      '<div class="takeaway"></div><div class="toolBar"><span>按菜谱食材排除忌口</span><button type="button">再抽一次 ↻</button></div>'+
      '<small>提供点餐建议，不代下单。请向商家确认实际用料。</small>',
      fd=>selected?commit([{day:today(),slot:fd.get("slot"),note:"外卖 · "+selected.name}]):false,"加入今天的食记");
    const f=$("#editor form");
    function pick(){
      const kind=f.elements.kind.value;
      const pool=kitchenRecipes.filter(d=>["主食","热菜"].includes(d.kind)&&allowed(d)&&(kind==="随便吃点"||d.kind===kind));
      const choice=pool.length>1?pool.filter(d=>d!==selected):pool;
      selected=choice[Math.floor(Math.random()*choice.length)];
      f.querySelector(".takeaway").innerHTML=selected?'<strong>'+esc(selected.name)+'</strong><small>'+esc(Object.keys(selected.ingredients).slice(0,5).join("、"))+'</small>':"暂无符合条件的菜品";
      f.querySelector(".primary").disabled=!selected;
    }
    f.elements.kind.onchange=pick;
    f.querySelector(".toolBar button").onclick=pick;
    pick();
  };
}
