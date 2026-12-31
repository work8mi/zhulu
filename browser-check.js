// Node 22+ and a local Chromium browser. A temporary profile never reads the player's save.
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {spawn}=require("node:child_process"),{pathToFileURL}=require("node:url");
const assert=require("node:assert/strict");
const {once}=require("node:events");
const {setTimeout:delay}=require("node:timers/promises");
async function test(){
  const exe=[process.env.ZHULU_BROWSER,"C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe","/usr/bin/chromium","/usr/bin/google-chrome",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(p=>p&&fs.existsSync(p));
  assert(exe,"Set ZHULU_BROWSER to a Chromium executable");
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"zhulu-qa-"));
  const browser=spawn(exe,["--headless=new","--no-first-run","--no-default-browser-check",
    "--disable-background-networking","--disable-extensions","--disable-sync","--remote-debugging-port=0",
    "--user-data-dir="+dir,"about:blank"],{stdio:["ignore","ignore","pipe"],windowsHide:true});
  const stopped=once(browser,"exit").catch(()=>{});
  let sock,id=0,sessionId,errors=[],checked=[];
  const pending=new Map();
  function send(method,params={}){
    return new Promise((resolve,reject)=>{
      const key=++id;
      const t=setTimeout(()=>reject(new Error("Timed out: "+method)),8000);
      pending.set(key,v=>{clearTimeout(t);v.error?reject(new Error(v.error.message)):resolve(v.result);});
      sock.send(JSON.stringify({id:key,method,params,sessionId}));
    });
  }
  async function js(expression){
    const out=await send("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});
    if(out.exceptionDetails)throw new Error(out.exceptionDetails.exception?.description||"Browser script failed");
    return out.result.value;
  }
  async function shot(label){
    if(!process.argv.includes("--screenshots"))return;
    const data=await send("Page.captureScreenshot",{format:"png",captureBeyondViewport:true});
    fs.mkdirSync(".qa",{recursive:true});
    fs.writeFileSync(".qa/"+label+".png",Buffer.from(data.data,"base64"));
  }
  const resize=(width,height)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});
  async function mouse(x,y,button="left",type="mousePressed"){
    await send("Input.dispatchMouseEvent",{type,x,y,button,buttons:type==="mousePressed"?(button==="left"?1:2):0,clickCount:1});
  }
  async function click(selector){
    const pt=await js('(()=>{const e=document.querySelector('+JSON.stringify(selector)+');e.scrollIntoView({block:"nearest"});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()');
    await mouse(...pt);await mouse(...pt,"left","mouseReleased");
  }
  try{
    const ws=await new Promise((resolve,reject)=>{
      const t=setTimeout(()=>reject(new Error("Chrome failed to start")),14000);
      browser.once("error",e=>{clearTimeout(t);reject(e);});
      let log="";
      browser.stderr.on("data",buf=>{
        log+=buf;const m=/DevTools listening on (ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser\/[\w-]+)/.exec(log);
        if(m){clearTimeout(t);resolve(m[1]);}
      });
      browser.once("exit",()=>{clearTimeout(t);reject(new Error(log.slice(-500)));});
    });
    sock=new WebSocket(ws);await once(sock,"open");
    sock.addEventListener("message",e=>{
      const msg=JSON.parse(e.data);
      if(msg.method==="Runtime.exceptionThrown")errors.push(msg.params.exceptionDetails.exception?.description);
      if(msg.id){pending.get(msg.id)?.(msg);pending.delete(msg.id);}
    });
    const page=(await send("Target.getTargets")).targetInfos.find(t=>t.type==="page");
    sessionId=(await send("Target.attachToTarget",{targetId:page.targetId,flatten:true})).sessionId;
    await send("Runtime.enable");await send("Page.enable");await resize(1440,850);
    await send("Page.navigate",{url:pathToFileURL(path.resolve("index.html")).href});
    for(let i=0;i<50&&!await js('!!window.zl');i++)await delay(60);
    assert.equal(await js("!!window.zl"),true,errors.join("\n"));
    const initialInspect=await js("zl.inspect()");
    assert.equal(initialInspect.objective,"击败黄巾守将");
    assert.equal(initialInspect.player.hp,initialInspect.player.maxHp);
    checked.push("AI inspect contract");
    const frameStats=await js(`new Promise(resolve=>{
      const samples=[];let last=performance.now(),warm=30;
      function frame(now){const dt=now-last;last=now;if(warm>0)warm--;else samples.push(dt);
        if(samples.length<120){requestAnimationFrame(frame);return;}
        const sorted=samples.slice().sort((a,b)=>a-b),pick=p=>sorted[Math.floor((sorted.length-1)*p)];
        resolve({samples:samples.length,p50:pick(.5),p95:pick(.95),max:sorted.at(-1)});
      } requestAnimationFrame(frame);
    })`);
    assert(frameStats.p95<50,"browser frame p95 exceeded 50ms: "+JSON.stringify(frameStats));
    checked.push("frame budget p95 "+frameStats.p95.toFixed(2)+"ms");
    await shot("start");
    const normal=await js("JSON.stringify(zl.state().hero)");
    await click("#test");assert.equal(await js("document.querySelector('#report').className"),"good");
    checked.push("browser checks");
    await click('[data-action="scene volley"]');
    assert(await js("zl.state().paused && zl.state().test"));
    const [x,y]=await js('(()=>{const r=document.querySelector("canvas").getBoundingClientRect();return [r.x+r.width*.75,r.y+r.height*.5]})()');
    await mouse(x,y,"none","mouseMoved");
    await send("Input.dispatchKeyEvent",{type:"keyDown",key:"q",code:"KeyQ"});
    await send("Input.dispatchKeyEvent",{type:"keyUp",key:"q",code:"KeyQ"});
    assert.equal(await js("zl.state().arrows.length"),3);
    await js("zl.step(320)");await shot("volley");
    await js("zl.step(1800)");assert.equal(await js("zl.state().events.filter(e=>e.type==='return').length"),3);
    checked.push("Q and deterministic volley");
    await click('[data-action="scene start"]');
    await mouse(x,y);await mouse(x,y,"left","mouseReleased");
    await js("zl.step(200)");assert(await js("zl.state().player.x>190"));
    const at=await js('(()=>{const r=document.querySelector("canvas").getBoundingClientRect(),p=zl.project(578,738);return [r.x+p.x,r.y+p.y-15]})()');
    await mouse(...at);assert.equal(await js("zl.state().player.target"),1);
    await mouse(x,y,"right");await mouse(x,y,"right","mouseReleased");await mouse(...at,"left","mouseReleased");
    assert.equal(await js("zl.state().player.target"),null);checked.push("mouse movement/attack/retreat");
    await click('[data-action="scene forge"]');await click('[data-action="items"]');
    await click('[data-action="preview 2"]');await click('[data-action="confirm"]');
    await click('[data-action="preview 3"]');await click('[data-action="confirm"]');await click('[data-action="equip 3"]');
    assert(await js("zl.state().player.returning"));await shot("craft");
    await click('[data-tab="skills"]');await click('[data-action="learn split"]');await click('[data-action="support fire split"]');
    assert(await js("zl.state().hero.links.fire.includes('split')"));checked.push("gear and skills");
    await click('[data-tab="debug"]');await click("#normal");
    assert.equal(await js("JSON.stringify(zl.state().hero)"),normal);
    await js("zl.cmd('learn slash')");await send("Page.reload");
    await delay(450);
    assert(await js("zl.state().hero.known.includes('slash') && !zl.state().test"));
    checked.push("local save and scene isolation");
    await js("zl.cmd('camp');zl.cmd('map grain 42')");
    assert(await js("!zl.state().test && zl.state().scene==='grain' && zl.inspect().expedition.name==='白马粮道'"));
    await click('[data-tab="atlas"]');
    assert(await js("document.querySelector('#panel').textContent.includes('白马粮道')"));
    checked.push("atlas selection and map panel");
    await js("zl.scene('boss');zl.step(900)");
    for(const [a,b] of [[1280,720],[1000,740],[390,844]]){
      await resize(a,b);await delay(120);await shot("boss-"+a);
      assert(await js("document.body.scrollWidth<=innerWidth"),"Horizontal overflow at "+a);
    }
    checked.push("viewport widths");assert.deepEqual(errors,[]);
    console.log(JSON.stringify({ok:true,checked}));
  }finally{
    if(sock?.readyState===1){sessionId=undefined;await send("Browser.close").catch(()=>{});sock.close();}
    else if(browser.pid)browser.kill();
    await stopped;
    if(path.dirname(dir)===path.resolve(os.tmpdir())&&path.basename(dir).startsWith("zhulu-qa-")){
      fs.rmSync(dir,{recursive:true,force:true,maxRetries:3,retryDelay:200});
    }
  }
}
test().catch(err=>{console.error(err);process.exitCode=1;});
