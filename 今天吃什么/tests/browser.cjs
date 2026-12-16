const {chromium}=require("playwright"),assert=require("assert");
(async()=>{
const b=await chromium.launch({channel:"chrome"});
const {OLD,LOGIN,PASSWD}=process.env;
try{
async function start(width){
 const p=await b.newPage({viewport:{width,height:844}});
 p.setDefaultTimeout(6500);p.on("console",m=>{if(m.text().includes("Access"))console.log(m.text())});p.on("response",r=>{if(r.url().includes("/auth/"))console.log(width,r.url(),r.status())});p.on("pageerror",e=>console.log(e));p.on("dialog",async d=>{console.log(d.message());await d.accept()});
 await p.route("https://**",r=>r.abort());
 if(width===1366)await p.addInitScript(t=>{if(!localStorage.boot){localStorage.setItem("meal.forum.member",t);localStorage.boot="yes"}},OLD)
 await p.goto("http://127.0.0.1:18000/");
 await p.waitForSelector("#authForm");
 return p
}
const a=await start(1366),c=await start(390);
async function submit(p,n,pw,reg=false){
 await p.fill("#authForm [name=username]",n);
 await p.fill("#authForm [name=password]",pw);
 if(reg)await p.fill("#authForm [name=confirm]",pw);
 await p.click(".authSubmit")
}
await a.click("#authSwitch");await a.check("[name=bind]");
await submit(a,LOGIN,PASSWD,true);await a.waitForSelector('main:not([inert])');
assert.equal(await a.evaluate(()=>mealDB.data.avoid),'香菜');


await a.click(".tools button:nth-child(3)");
assert.equal(await a.locator(".menuPreview>div").count(),3);
await a.selectOption("#editor [name=length]","7 天");
await a.selectOption("#editor [name=slot]","午餐和晚餐");
assert.equal(await a.locator(".menuPreview>div").count(),14);
await a.click("#editor .primary");
await a.waitForSelector(".entry");assert.equal(await a.locator(".entry").count(),2);
await a.locator("nav button").first().click();
await a.click(".tools button:nth-child(4)");await a.click(".toolBar button");
await a.selectOption("#editor [name=slot]","夜宵");await a.click("#editor .primary");
await a.waitForSelector(".entry");assert.equal(await a.locator(".entry").count(),3);
await a.locator("nav button").first().click();
await a.click("#generate");await a.waitForSelector(".plate");
await a.click("#advance");await a.waitForSelector("#stockOff");await a.click("#advance");await a.waitForSelector(".cook");
await a.click("#adjust");await a.click("#adjust");await a.waitForFunction(()=>!mealDB.pending());
await submit(c,LOGIN,PASSWD);await c.waitForSelector("main:not([inert])");assert.equal(await c.evaluate(()=>mealDB.data.avoid),"香菜");await a.locator("nav button").last().click();await a.click("#passwordChange");
for(const [key,value] of Object.entries({current:PASSWD,password:PASSWD+"9",confirm:PASSWD+"9"}))await a.fill('#editor [name='+key+']',value);
await a.click('#editor .primary');await a.waitForSelector('main:not([inert])');
await c.reload();await c.waitForSelector('#authForm');
await submit(c,LOGIN,PASSWD);await c.waitForSelector('#authError:text("用户名或密码不正确")');
await c.click("#authSwitch");await submit(c,LOGIN+'b',PASSWD,true);await c.waitForSelector('main:not([inert])');assert(!await c.evaluate(()=>mealDB.data.avoid));
await c.locator('nav button').last().click();await c.click('#signout');await c.waitForSelector('#authForm');console.log('UI PASS')
}finally{await b.close()}
})()

