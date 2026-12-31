(()=>{
  "use strict";
  const $=id=>document.getElementById(id),canvas=$("screen"),field=makeField(canvas);
  const {createGame,groups,names,scenes,compatible,KEYS,affixes}=Zhulu;
  const slot="zhulu.greybox.v1";
  let normal,storage=true,lastSaved="";
  try{normal=createGame(Date.now()>>>0,JSON.parse(localStorage.getItem(slot)));}
  catch{storage=false;normal=createGame();}
  let game=normal,tab="debug",fx=[],sequence=0,mode="",focus=null,pressed="",cursor={x:0,y:0},
    pausedByTab=false,dirty=true,lastPhase,noticeTimer,freeze=0,shake=0,muted=false,audio;
  const current=()=>game.peek();
  const fmt=ms=>[Math.floor(ms/60000),Math.floor(ms/1000)%60].map(x=>String(x).padStart(2,"0")).join(":");
  const row=items=>'<div class="row">'+items.join("")+'</div>';
  const btn=(label,cmd,cls="",disabled=false)=>'<button class="'+cls+'" data-action="'+cmd+'" '+(disabled?"disabled":"")+'>'+label+'</button>';
  function sound(type){
    if(!audio||muted||audio.state!=="running")return;
    const osc=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime;
    osc.type=type==="loot"?"sine":"triangle";osc.frequency.value=type==="loot"?900:type==="hurt"?95:265;
    osc.frequency.exponentialRampToValueAtTime(type==="loot"?1400:50,t+.11);
    gain.gain.value=.055;gain.gain.exponentialRampToValueAtTime(.0001,t+.14);
    osc.connect(gain).connect(audio.destination);osc.start();osc.stop(t+.15);
  }
  function unlock(){
    if(!muted&&window.AudioContext){audio??=new AudioContext();if(audio.state==="suspended")audio.resume();}
  }
  window.addEventListener("pointerdown",unlock);window.addEventListener("keydown",unlock);
  $("audio").onclick=()=>{muted=!muted;$("audio").textContent=muted?"音效关":"音效开";};
  function store(){
    if(!storage||game!==normal)return;
    const str=JSON.stringify(normal.save());
    try{if(lastSaved!==str){localStorage.setItem(slot,str);lastSaved=str;}}
    catch{storage=false;notice("本地存档不可用，进度仅本次有效");}
  }
  function notice(msg){
    clearTimeout(noticeTimer);$("notice").textContent=msg;$("notice").hidden=false;
    noticeTimer=setTimeout(()=>$("notice").hidden=true,2250);
  }
  function detail(title,t){
    $("dialogTitle").textContent=title;
    $("detailText").textContent=typeof t==="string"?t:JSON.stringify(t,null,2);
    if(!$("details").open)$("details").showModal();
  }
  function line(msg,style=""){
    const div=document.createElement("div"),time=document.createElement("em");
    time.textContent=fmt(current().time);div.append(time,document.createTextNode(msg));div.className=style;
    const log=$("log");log.append(div);if(log.childNodes.length>70)log.firstChild.remove();
    log.scrollTop=log.scrollHeight;
  }
  function resetView(){
    sequence=0;fx=[];pressed="";focus=null;lastPhase=null;dirty=true;freeze=shake=0;
    $("notice").hidden=true;$("log").replaceChildren();
  }
  function handleEvents(s){
    if(sequence>s.seq)resetView();
    if(sequence===s.seq)return;
    for(const e of s.events)if(e.seq>sequence){
      sequence=e.seq;
      if(e.x!==undefined)fx.push({...e,age:0});
      if(["hit","hurt","loot"].includes(e.type))sound(e.type);
      if(e.type==="hit"&&e.crit){freeze=39;shake=3;}
      if(e.type==="hurt")shake=4;
      if(["loot","stone","equip","learn","link","wave","extract","craft","imprint"].includes(e.type)){dirty=true;notice(e.text);}
      if(!["hit","swing","cast","impact","return","kill"].includes(e.type))line(e.text,e.type);
    }
    store();
  }
  function changeTab(t){
    if(t===tab)return;
    if(tab==="debug"){
      pausedByTab=!current().paused;game.cmd("pause");game.cmd("stop");pressed="";
    }
    tab=t;
    if(t==="debug"){
      if(pausedByTab)game.cmd("resume");pausedByTab=false;
    }
    document.querySelectorAll("nav button").forEach(b=>b.classList.toggle("chosen",b.dataset.tab===t));
    $("debug").hidden=t!=="debug";$("panel").hidden=t==="debug";
    dirty=true;draw();
  }
  function help(){
    const info=game.cmd("help").value;
    info.commands.push("网页专用: normal 返回正常局 | test 自检 | ui debug|atlas|items|skills 切换面板");
    return info;
  }
  function run(cmd,quiet=false){
    cmd=String(cmd).trim();
    const key=cmd.split(/\s+/)[0];
    if(key==="test")return check();
    if(key==="help")return {ok:true,value:help()};
    if(key==="inspect")return {ok:true,value:game.inspect()};
    if(key==="ui"){
      const next=cmd.split(/\s+/)[1];
      if(!["debug","items","skills","atlas"].includes(next))return {ok:false,error:"ui debug|items|skills|atlas"};
      changeTab(next);return {ok:true};
    }
    if(key==="normal"){
      game=normal;game.cmd("pause");resetView();pausedByTab=false;changeTab("debug");draw();return {ok:true};
    }
    const target=key==="scene"?createGame():game;
    const out=target.cmd(cmd);
    if(!out.ok){if(!quiet){line(out.error);notice(out.error);}return out;}
    if(key==="step"||key==="pause"){target.cmd("pause");pausedByTab=false;}
    if(key==="scene"){game=target;pausedByTab=false;resetView();changeTab("debug");}
    if(["retry","reload"].includes(key))resetView();
    if(["retry","explore","revive","resume"].includes(key)&&tab!=="debug")changeTab("debug");
    if(!quiet&&!["state","help","move","stop","hold","cast","right"].includes(key))line("› "+cmd);
    if(key!=="state"&&key!=="help"){
      dirty=true;
      if(!quiet){store();draw();}
    }
    return out;
  }
  function check(){
    const res=Zhulu.check();
    $("report").className=res.ok?"good":"bad";
    $("report").textContent=(res.ok?"全部通过":"部分失败")+" · "+res.passed+" / "+res.total+"　";
    const more=document.createElement("button");more.className="link";more.textContent="详情";
    more.onclick=()=>detail("自检结果",res);$("report").append(more);
    line("自检 "+res.passed+"/"+res.total);return res;
  }
  function renderSkills(s){
    const h=s.hero;
    const opts=(val,allowMove=false)=>[allowMove?"move":"off",...groups.active.filter(k=>h.known.includes(k))].map(k=>
      '<option value="'+k+'" '+(k===val?"selected":"")+'>'+(names[k]||(allowMove?"移动":"空"))+'</option>').join("");
    const select=(label,action,val,move)=>'<label>'+label+' <select data-bind="'+action+'">'+opts(val,move)+'</select></label>';
    let html='<div class="line"><h2>技能绑定</h2>'+btn("返回战场","back")+'</div>'+
      row([...KEYS].map(k=>select(k,"bind "+k,h.keys[k]||"off")).concat(select("右键","mouse",h.mouse,true)));
    for(const type of Object.keys(groups)){
      html+='<div class="tile"><b>'+names[type]+'技能石 × '+h.stones[type]+'</b>'+
        row(groups[type].map(k=>btn(names[k]+(h.known.includes(k)?" ✓":""),"learn "+k,"",h.known.includes(k)||!h.stones[type])))+'</div>';
    }
    for(const active of groups.active.filter(k=>h.known.includes(k))){
      const got=groups.support.filter(k=>h.known.includes(k));
      html+='<div class="skill"><b>'+names[active]+' · 辅助 '+h.links[active].length+'/2</b>'+
        (got.length?row(got.map(k=>btn(names[k]+(!compatible[active].includes(k)?" ×":""),"support "+active+" "+k,h.links[active].includes(k)?"chosen":""))):'<small>前营清完后获得辅助技能石</small>')+'</div>';
    }
    html+='<small>深色为已装，点击取下。× 表示不兼容。分裂增加两支箭，穿透越过前排，扩散扩大范围，疾风加快出招，吸血命中回血。</small>';
    html+='<b>光环 · '+(names[h.aura]||"未开启")+'</b>'+row(groups.aura.map(k=>btn(names[k],"aura "+(h.aura===k?"off":k),k===h.aura?"chosen":"",!h.known.includes(k))))+'<small>迅捷提升攻速，坚守降低受到的伤害。</small>';
    return html;
  }
  function renderItems(s){
    const h=s.hero,can=["camp","won"].includes(s.phase),op=s.pending;
    let html='<div class="line"><h2>武器 · '+h.items.length+' 件</h2>'+btn("返回战场","back")+'</div>'+
      '<div>回锋图鉴 · '+(h.codex?"已解锁":"未解锁")+'　材料 × '+h.material+'</div>';
    if(!can)html+='<small>战斗中可换装，回营或通关后可做装。</small>'+btn("结束本次探索，回营","camp");
    if(op)html+='<div class="tile forge"><b>#'+op.id+' · '+(op.action||"选择一条属性")+'</b>'+
      row((op.options?op.options.map((key,i)=>btn(names[key]+" +"+affixes[key],"choose "+(i+1))):[btn("确定","confirm","strong")]).concat(btn("取消","cancel")))+'</div>';
    for(const it of h.items.slice().reverse()){
      const q=it.quality,wear=h.weapon===it.id;
      const actions=[btn(wear?"已装备":"装备","equip "+it.id,wear?"chosen":"",wear||!!op)];
      if(can&&it.mods.length<2)actions.push(btn("加词条","roll "+it.id,"",!!op));
      if(can&&(q==="rare"||q==="legend"))actions.push(btn(q==="rare"?"赋予":"提取","preview "+it.id,"",wear||!!op));
      html+='<div class="tile '+(wear?"active":"")+'"><b class="'+q+'">#'+it.id+" "+names[q]+(q==="legend"?" · 回锋":"")+"　基础伤害 "+it.base+'</b>'+
        '<small>'+it.mods.map(k=>names[k]+" +"+affixes[k]+(["power","life"].includes(k)?"":"%")).join("　")+'</small>'+
        (q==="legend"?'<span class="legend">火矢命中或飞到尽头后折返</span>':"")+row(actions)+'</div>';
    }
    return html;
  }
  function renderAtlas(s){
    const result=game.cmd("atlas"),data=result.ok?result.value:{maps:[]};
    const can=s.test||["camp","won","explore"].includes(s.phase);
    let html='<div class="line"><h2>征战地图</h2>'+btn("返回战场","back")+'</div>'+
      '<div class="tile"><b>第一赛季 · 黄巾入侵</b><small>通关剧情后，带着当前 BD 选择战场。每张图的词条、威胁和偏好掉落都在进图前可见。</small></div>';
    if(!can)html+='<small>请先回营或完成当前战场。</small>';
    for(const map of data.maps){
      const current=s.map?.id===map.id;
      const locked=!map.available&&!s.test;
      html+='<div class="tile '+(current?"active":"")+'"><b>'+map.name+' · 已完成 '+map.clears+' 次</b>'+
        '<small>'+map.objective+'　偏好掉落 '+map.preference+'<br>本图词条 '+map.modifierOptions.join(" / ")+(locked?"<br>完成两场常规战场后开放":"")+'</small>'+
        row([btn(locked?"未开放":current?"当前战场":"出征","map "+map.id,current?"chosen":"",!can||locked)])+'</div>';
    }
    return html;
  }
  function overlay(s){
    const action=s.test?"暂停测试":"已暂停";
    const labels={down:"原地复活？",failed:"挑战失败",camp:"营地整备",won:"营寨已破"};
    const title=labels[s.phase]||(s.paused&&tab==="debug"?action:"");
    const o=$("overlay");o.hidden=!title;
    if(!title){o.replaceChildren();return;}
    let buttons=[],desc="";
    if(s.phase==="down"){buttons=[btn("复活","revive","strong"),btn("回营","camp")];desc="剩余 "+s.revives+" 次";}
    else if(s.phase==="won"||s.phase==="camp"){
      buttons=[btn(s.phase==="camp"?"出征":"再刷一次","retry","strong"),btn("整理装备","items")];
      if(s.phase==="won")buttons.push(btn("继续探索","explore"));
      desc=s.phase==="won"?fmt(s.clearTime)+" · 击败 "+s.kills+" 人 · 复活 "+(2-s.revives)+" 次":"已通关 "+s.hero.clears+" 次";
      if(s.phase==="won")desc+="<br>本次拾取 "+s.hero.items.filter(i=>i.id>=s.firstItemId).length+" 件武器"+(s.hero.items.some(i=>i.id>=s.firstItemId&&i.quality==="legend")?" · 含传奇「回锋」":"");
    }else if(s.phase==="failed"){buttons=[btn("回营","camp"),btn("重新挑战","retry","strong")];desc="已获装备与技能保留";}
    else if(s.test){o.hidden=true;return;}
    else buttons=[btn("继续战斗","resume","strong")];
    o.innerHTML="<strong>"+title+"</strong><div>"+desc+"</div>"+row(buttons);
  }
  function draw(){
    const s=current(),p=s.player,h=s.hero;
    handleEvents(s);
    if(lastPhase!==s.phase){dirty=true;lastPhase=s.phase;pressed="";}
    field.render(s,focus,fx,shake);
    $("hp").textContent=p.hp+" / "+p.maxHp;$("mp").textContent=Math.round(p.mp)+" / 100";
    $("hpBar").style.width=100*p.hp/p.maxHp+"%";$("mpBar").style.width=p.mp+"%";
    $("clock").textContent=fmt(s.clearTime??s.time)+"　击杀 "+s.kills;
    const boss=s.enemies.find(e=>e.kind==="boss"&&e.aggro&&e.hp>0);
    $("boss").hidden=!boss;if(boss)$("boss").querySelector("i").style.width=100*boss.hp/boss.maxHp+"%";
    for(const b of $("keys").children)b.classList.toggle("cool",!!h.keys[b.dataset.key]&&p.cd>0);
    const key=[s.phase,s.paused,s.test,tab,s.scene].join();
    if(!dirty&&key===mode)return;
    mode=key;dirty=false;
    $("mode").textContent=s.test?"独立测试"+(s.paused?" · 暂停":""):storage?"正常局 · 本地保存":"正常局 · 临时";
    $("mode").className=s.test?"lab":"";
    $("pause").textContent=s.paused?"继续 Esc":"暂停 Esc";
    $("target").textContent=s.map?(s.map.name+" · "+(s.won?"已完成":s.map.objective)):
      s.test?scenes[s.scene]+(s.paused?" · 已暂停":" · 测试"):s.won?"已击败守将":"击败黄巾守将";
    $("res").textContent="复活 "+s.revives+"/2　"+(s.map?"威胁 "+s.map.threat+"/"+s.map.threatCap+(s.map.reinforced?" · 援军已到":""):
      p.returning?"回锋已装备":"武器 #"+h.weapon);
    $("rightHelp").textContent="右键"+(names[h.mouse]||"撤离");
    $("aimHelp").textContent="鼠标瞄准，Q "+(names[h.keys.Q]||"未绑定");
    $("keys").innerHTML=[...KEYS].map(k=>'<button data-key="'+k+'" class="'+(h.keys[k]?"ready":"")+'"><b>'+k+'</b>'+(names[h.keys[k]]||"—")+'</button>').join("");
    $("seed").textContent=s.test?"种子 "+s.seed:"独立存档";
    $("scenes").innerHTML=Object.entries(scenes).map(([k,name])=>btn(name,"scene "+k,s.test&&s.scene===k?"chosen":"")).join("");
    $("normal").disabled=!s.test;
    const quick={
      start:[["清前营","front"],["传送精英","warp 935 260"],["传送守将","warp 1840 706"]],
      volley:[["射三箭","shoot"],["切换穿透","support fire pierce"],["换武器","equip "+(p.returning?1:2)]],
      elite:[["看冲撞","step 200"],["击败力士","hit 1 9999"]],
      boss:[["看预警","step 800"],["召援军","hit 1 530"],["击败守将","hit 1 9999"]],
      revive:[["模拟倒地","hurt 999"],["复活","revive"],["过无敌期","step 1800"]],
      forge:[["穿戴与做装","items"],["选技能石","skills"]],
      grain:[["清一队","hit 1 9999"],["看威胁","inspect"],["完成战场","hit 1 9999"]],
      arsenal:[["看预警","step 200"],["击败力士","hit 1 9999"],["查看掉落","inspect"]],
      thunder:[["看预警","step 800"],["召援军","hit 1 530"],["击败幻影","hit 1 9999"]]
    };
    $("quick").innerHTML=s.test?(quick[s.scene]||[]).map(([label,cmd])=>btn(label,cmd)).join(""):btn("一键演示 · 三支火矢折返","demo");
    if(tab!=="debug")$("panel").innerHTML=tab==="skills"?renderSkills(s):tab==="items"?renderItems(s):renderAtlas(s);
    overlay(s);
  }
  function press(code){
    if(code==="back")changeTab("debug");
    else if(["skills","items","atlas"].includes(code))changeTab(code);
    else if(code==="front"){for(const e of current().enemies.filter(e=>e.pack===1&&e.hp))run("hit "+e.id+" 9999");}
    else if(code==="demo"||code==="shoot"){
      if(code==="demo")run("scene volley");
      run("cast Q 900 740");run("resume");
    }else run(code);
  }
  document.addEventListener("click",e=>{
    const b=e.target.closest("button");if(!b)return;
    if(b.dataset.tab)changeTab(b.dataset.tab);
    if(b.dataset.action)press(b.dataset.action);
    if(b.dataset.key)changeTab("skills");
  });
  $("panel").onchange=e=>{if(e.target.dataset.bind)run(e.target.dataset.bind+" "+e.target.value);};
  $("pause").onclick=()=>press(tab!=="debug"?"back":current().paused?"resume":"pause");
  $("bag").onclick=()=>changeTab(tab==="items"?"debug":"items");
  $("normal").onclick=()=>run("normal");
  $("test").onclick=check;
  $("help").onclick=()=>detail("命令表",help());
  $("close").onclick=()=>$("details").close();
  $("copy").onclick=async()=>{
    const snapshot=JSON.stringify(game.state(),null,2);
    try{await navigator.clipboard.writeText(snapshot);notice("已复制完整状态");}catch{detail("当前状态",snapshot);}
  };
  $("shell").onsubmit=e=>{
    e.preventDefault();
    const cmd=$("command").value.trim();$("command").value="";if(!cmd)return;
    const r=run(cmd); if(r.ok&&["help","state","save"].includes(cmd))detail(cmd,r.value);
  };
  const canInput=()=>tab==="debug"&&["playing","explore"].includes(current().phase)&&!$("details").open;
  function pointer(e){
    const box=canvas.getBoundingClientRect();cursor={x:e.clientX-box.left,y:e.clientY-box.top};
    focus=field.pick(current(),cursor.x,cursor.y)?.id??null;
    const t=field.world(cursor.x,cursor.y);return t.x+" "+t.y;
  }
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onpointerdown=e=>{
    if(!canInput())return;
    e.preventDefault();document.activeElement?.blur();canvas.setPointerCapture(e.pointerId);const pos=pointer(e);
    if(e.button===2){pressed="";run("right "+pos);return;}
    if(e.button!==0)return;
    const pt=field.world(cursor.x,cursor.y);
    if(Math.hypot(pt.x-1040,pt.y-415)<35){run("gate");return;}
    pressed=focus?"hold":"move";
    run(pressed+" "+(focus||pos),true);
  };
  canvas.onpointermove=e=>{
    const pos=pointer(e);if(!canInput())return;
    if(pressed==="move")run("move "+pos,true);
    if(pressed==="hold"&&focus&&current().player.target!==focus)run("hold "+focus,true);
  };
  canvas.onpointerup=e=>{
    if(pressed==="hold"&&e.button===0&&current().player.target){
      if(!current().player.cd)run("attack "+current().player.target,true);else run("stop",true);
    }
    pressed="";
  };
  canvas.onpointercancel=()=>{pressed="";run("stop",true);};
  window.addEventListener("keydown",e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||$("details").open||e.target.matches("input,select"))return;
    if(e.key==="Escape"){if(!e.repeat)$("pause").click();return;}
    if(e.code==="KeyB"){if(!e.repeat)$("bag").click();return;}
    const k=e.key.toUpperCase();
    if(canInput()&&k.length===1&&KEYS.includes(k)){
      if(!current().hero.keys[k]||current().player.cd)return;
      const pt=field.world(cursor.x,cursor.y);pressed="";run("cast "+k+" "+pt.x+" "+pt.y,true);
    }
  });
  window.onblur=()=>{pressed="";game.cmd("stop");game.cmd("pause");pausedByTab=false;dirty=true;store();};
  window.addEventListener("pagehide",store);
  window.zl={cmd:cmd=>run(cmd),state:()=>game.state(),inspect:()=>game.inspect(),atlas:()=>game.cmd("atlas"),run:lines=>lines.map(c=>run(c)),test:check,
    step:ms=>run("step "+ms),scene:(name,seed=42)=>run("scene "+name+" "+seed),project:field.project,
    help};
  let last=performance.now(),acc=0;
  function frame(now){
    const dt=Math.min(100,now-last);last=now;
    if(!current().paused&&!$("details").open){
      if(freeze>0)freeze-=dt;
      else{acc+=dt;while(acc>=20){game.advance(20);acc-=20;}}
      fx=fx.filter(f=>(f.age+=dt)<(f.type==="loot"?980:f.type==="hit"||f.type==="hurt"?440:155));
      shake*=-.65;
    }else{acc=0;fx=fx.filter(f=>(f.age+=dt)<(f.type==="loot"?980:440));}
    draw();requestAnimationFrame(frame);
  }
  draw();cursor={x:canvas.clientWidth*.63,y:canvas.clientHeight*.5};requestAnimationFrame(frame);
})();
