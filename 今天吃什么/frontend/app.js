// 线条图标全部内嵌，不依赖外部图片或字体。
const icons = {
  users: "M15 21v-2q0-5-5-5H6q-5 0-5 5v2M12 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 3q7 3.5 0 8m2 3q5 1 5 7",
  dice: "M5 2h10q3 0 3 3v10q0 3-3 3H5q-3 0-3-3V5q0-3 3-3ZM9 22h10q3 0 3-3V9M6.5 6.5h.2m6.6 0h.2m-7 7h.2m6.6 0h.2M10 10h.2",
  leaf: "M5 19C-2 6 10 2 22 2 21 15 15 22 5 19ZM2 22 16 9M10 14l7-1",
  rice: "M2 12h20c-1 11-19 11-20 0Zm2-1q0-4 3-4c1-6 10-6 11 0q3 1 2 4M7 22h10M8 8l1 1m4-3 1 1",
  lemon: "M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0ZM12 5v14M5 12h14M7 7l10 10M7 17 17 7",
  meat: "M7 15q-3-5 4-11c7-6 14 2 9 9q-7 7-13 2ZM7 15l-3 3q-4-1-2 2l2 1q1 4 3 1l-1-2 4-4M12 7l4 2m-7 1 4 2",
  sliders:"M3 6h6m4 0h8M3 12h12m4 0h2M3 18h3m4 0h11M9 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0M15 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0M6 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0",
  fridge:"M7 2h10q2 0 2 2v15q0 2-2 2H7q-2 0-2-2V4q0-2 2-2M5 9h14M8 5v1m0 6v3M8 21v1m8-1v1",
  book:"M12 5Q7 2 2 4v16q5-2 10 1 5-3 10-1V4q-5-2-10 1v16M5 8h4m6 0h4M5 12h4m6 0h4",
  calendar:"M5 4h14q3 0 3 3v12q0 3-3 3H5q-3 0-3-3V7q0-3 3-3ZM2 10h20M7 2v4m10-4v4M7 14h3m4 0h3M7 18h3",
  bike:"M3 17a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M16 17a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M2 13h10l5-7h2l2 7M4 11l2-5h6l-1 5ZM9 13l2 3h2l4-7",
  community:"M12 2C6 2 2 6 2 11c0 3 1.4 5.2 4 7l-1 4 5-2.2 2 .2c6 0 10-4 10-9S18 2 12 2ZM12 15.5 8 11.6C5.4 8.5 9.5 5.5 12 8.6c2.5-3.1 6.6-.1 4 3Z",
  pot:"M2 11h20M4 11q1 9 8 9t8-9M8 19l-1 3m9-3 1 3M9 7Q6 5 9 3m6 4q3-2 0-4",
  home:"M1 11 12 1l11 10h-3v11h-6v-8h-4v8H4V11Z",
  list:"M4 2h16q2 0 2 2v16q0 2-2 2H4q-2 0-2-2V4q0-2 2-2ZM6 7h.3M6 12h.3M6 17h.3M10 7h8m-8 5h8m-8 5h8",
  person:"M18 7a6 6 0 1 1-12 0 6 6 0 1 1 12 0ZM2 22q1-8 9-8v6h2v-6q8 0 9 8Z"
};
document.querySelectorAll("[data-icon]").forEach(el => {
  const key = el.dataset.icon;
  const fill = ["home", "person"].includes(key) ? "currentColor" : "none";
  const chili = '<path fill="currentColor" d="M2 20Q9 18 10 10C12 2 23 5 20 13Q16 23 2 21Z"/><path stroke="#518450" d="M14 7q3 4 5 0m-2 1q0-6 5-6"/><path stroke="#fff" d="M12 17q3-1 4-4"/>';
  el.setAttribute("aria-hidden","true");
  el.innerHTML = '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" fill="'+fill+'">'+
    (key === "chili" ? chili : '<path d="'+icons[key]+'"/>') + '</svg>';
});

const $ = selector => document.querySelector(selector);
const people = document.querySelectorAll(".people button");
const tastes = [...document.querySelectorAll(".tastes button")];
const preferences = {
  人数: 2, 口味: 1, 场景: "家庭餐食", 做法: "正常做", 忌口: "", 地区: "全国口味"
};
const extra = $("#extra");
for (let n = 6; n <= 12; n++) extra.add(new Option(n + " 人", n));

function portions() {
  const n = preferences.人数;
  const cold = Math.floor(n / 6);
  return {cold, hot: n - cold, soup: n >= 3 ? 1 : 0};
}

function render() {
  const n = preferences.人数;
  people.forEach((btn,i) => btn.setAttribute("aria-pressed", i+1 === n));
  $("#more").textContent = n > 5 ? n+"人" : "更多";
  extra.parentElement.classList.toggle("chosen", n > 5);
  extra.value = n > 5 ? n : "";
  tastes.forEach((btn,i) => btn.setAttribute("aria-pressed", i === preferences.口味));
  const {cold, hot, soup} = portions();
  $("#ratio").textContent = "建议 "+[cold&&cold+"凉",hot+"热",soup&&soup+"汤"].filter(Boolean).join(" · ");
  $("#summary").textContent = [preferences.场景,tastes[preferences.口味].textContent,preferences.做法,preferences.忌口 ? "忌 "+preferences.忌口 : "无忌口"].join(" · ");
  $("#area").textContent = preferences.地区;
  $("#potCount").textContent = n+"人 · 一锅配齐";
}
people.forEach((btn,i) => btn.onclick = () => { preferences.人数=i+1; render(); });
extra.onchange = () => { preferences.人数=Number(extra.value); render(); };
tastes.forEach((btn,i) => btn.onclick = () => { preferences.口味=i; render(); });

const dialog = $("dialog");
const content = $("#content");
function show(title, text, fields={}) {
  $("#dialogTitle").textContent = title;
  content.textContent = text;
  for (const [name, values] of Object.entries(fields)) {
    const label = document.createElement("label");
    label.textContent = name;
    if (name === "忌口") {
      const input = document.createElement("input");
      input.name = name;
      input.placeholder = "例如：香菜、蒜、鸡蛋";
      input.value = preferences.忌口;
      input.setAttribute("aria-describedby", "avoidHelp");
      label.append(input);
      const help = document.createElement("small");
      help.id = "avoidHelp";
      help.textContent = "输入食材名，用逗号、顿号或空格分隔。留空表示无忌口。";
      content.append(label, help);
      continue;
    }
    const select = document.createElement("select");
    select.name = name;
    values.forEach(value => select.add(new Option(value,value)));
    select.value = preferences[name];
    label.append(select);
    content.append(label);
  }
  dialog.returnValue = "";
  dialog.showModal();
}
dialog.onclose = () => {
  if (dialog.returnValue !== "ok") return;
  const values = Object.fromEntries(new FormData($("form")));
  if ("忌口" in values) values.忌口 = parseAvoid(values.忌口).join("、");
  Object.assign(preferences, values);
  render();
};
$("#settings").onclick = () => show("搭配设置","",{
  场景:["家庭餐食","朋友聚餐","工作简餐"],做法:["正常做","快手做","慢慢炖"],忌口:null
});
$("#region").onclick = () => show("切换地区","",{地区:["全国口味","川渝","江浙","粤港","东北","湘赣","西北"]});

// 本地示例菜谱：按配料筛选，包含菜名中没有出现的辅料。
const coldDishes = [
  ["拍黄瓜","黄瓜 大蒜 香油 芝麻 醋 盐"],
  ["凉拌木耳","木耳 香菜 大蒜 醋 酱油 辣椒"],
  ["醋拌藕片","莲藕 醋 白糖 盐"],
  ["凉拌海带丝","海带 大蒜 香油 芝麻 酱油"],
  ["白灼秋葵","秋葵 酱油 大蒜"],
  ["糖拌番茄","番茄 白糖"]
];
const hotDishes = [
  ["麻婆豆腐","豆腐 牛肉末 豆瓣酱 辣椒 花椒 大蒜 葱 菜籽油"],
  ["辣椒炒肉","辣椒 猪肉 大蒜 酱油 菜籽油"],
  ["蒜蓉西兰花","西兰花 大蒜 盐 菜籽油"],
  ["清蒸鲈鱼","鲈鱼 葱 姜 酱油"],
  ["番茄炒蛋","番茄 鸡蛋 盐 菜籽油"],
  ["香菇油菜","香菇 油菜 盐 菜籽油"],
  ["糖醋里脊","猪肉 鸡蛋 面粉 番茄酱 醋 白糖 菜籽油"],
  ["菠萝鸡丁","菠萝 鸡肉 淀粉 盐 菜籽油"],
  ["回锅肉","猪肉 豆瓣酱 辣椒 蒜苗 姜 菜籽油"],
  ["干锅花菜","花菜 猪肉 辣椒 大蒜 菜籽油"],
  ["清蒸南瓜","南瓜"],
  ["葱烧豆腐","葱 豆腐 酱油 菜籽油"],
  ["清炒莴笋","莴笋 盐 菜籽油"]
];
const soups = [
  ["紫菜蛋花汤","紫菜 鸡蛋 葱 盐"],
  ["冬瓜排骨汤","冬瓜 猪排骨 猪肉 姜 盐"],
  ["菌菇汤","香菇 金针菇 盐"]
];
const bases = [["番茄锅底","番茄 洋葱 盐"],["菌菇锅底","香菇 盐"],["清水锅底","水"]];
const sides = [
  ["肥牛","牛肉"],["豆腐","豆腐"],["金针菇","金针菇"],
  ["生菜","生菜"],["宽粉","红薯淀粉"],["玉米","玉米"],["土豆","土豆"]
];
const aliases = {
  西红柿:"番茄", 洋柿子:"番茄", 花椰菜:"花菜", 菜花:"花菜", 马铃薯:"土豆",
  蒜头:"大蒜", 蒜蓉:"大蒜", 蒜末:"大蒜", 生姜:"姜", 小葱:"葱", 香葱:"葱",
  芫荽:"香菜", 辣:"辣椒", 小米辣:"辣椒", 牛肉:"牛肉 肥牛", 里脊:"猪肉", 五花肉:"猪肉",
  肉:"肉 排骨 鱼", 荤:"肉 排骨 鱼", 海鲜:"鱼 虾 蟹 贝", 菌菇:"菇 木耳",
  大豆:"大豆 豆腐 酱油", 黄豆:"黄豆 豆腐 酱油", 小麦:"小麦 面粉 酱油", 蛋类:"蛋"
};

function parseAvoid(text) {
  const terms = text.split(/[\s,，、;；/。]+/)
    .map(word => word.replace(/^(不吃|不要|不放|忌口[:：]?|忌|避免)/, ""))
    .filter(word => word && word !== "无" && word !== "无忌口");
  return [...new Set(terms)];
}

function contains(dish, term) {
  const words = Object.hasOwn(aliases,term) ? aliases[term].split(" ") : [];
  return [term,...words].some(word => dish.some(field => field.includes(word)));
}

$(".pot").onclick=()=>{
  const ok=d=>!parseAvoid(preferences.忌口).some(t=>contains(d,t));
  const base=bases.find(ok), items=sides.filter(ok).slice(0,5);
  show("今晚吃火锅",base&&items.length?[base,...items].map(x=>x[0]).join("、"):"暂无合适的火锅搭配");
};
$("nav button").onclick = () => window.scrollTo({top:0,behavior:"smooth"});
document.querySelectorAll(".tools button, nav button:not(:first-child):not(#community)").forEach(btn => {
  btn.onclick = () => show(btn.childNodes[1].textContent,"此功能将在后续版本开放。");
});
render();

dialog.querySelector("[value=cancel]").onclick = () => dialog.close("cancel");



