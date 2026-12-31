// The browser and Node both run this fixed-step model. No wall clock, DOM or storage here.
(function (root) {
  "use strict";
  const DT = 20, W = 2240, H = 1380, KEYS = "QWERT";
  const names = {
    fire:"火矢", slash:"横斩", quake:"震地", split:"分裂", pierce:"穿透",
    wide:"扩散", fast:"疾风", leech:"吸血", haste:"迅捷", guard:"坚守",
    power:"伤害", life:"生命上限", speed:"移速", rate:"攻速", crit:"暴击率",
    white:"白装", blue:"蓝装", rare:"稀有", legend:"传奇", active:"主动", support:"辅助", aura:"光环"
  };
  const groups = {
    active:["fire","slash","quake"], support:["split","pierce","wide","fast","leech"], aura:["haste","guard"]
  };
  const compatible = {
    fire:["split","pierce","fast","leech"], slash:["wide","fast","leech"], quake:["wide","fast","leech"]
  };
  const affixes = {power:6,life:35,speed:12,rate:14,crit:12};
  const expeditions = {
    grain:{name:"白马粮道",objective:"截下三队辎重",goal:8,threatCap:5,reward:1,
      modifiers:["狭道齐射","辎重加急"],preference:"做装材料、稀有底材"},
    arsenal:{name:"广宗军械营",objective:"击败军械官",goal:1,threatCap:3,reward:2,
      modifiers:["军械警戒","侧营伏兵"],preference:"鞋靴、护甲、传奇词条"},
    thunder:{name:"巨鹿雷坛",objective:"击败张角幻影",goal:1,threatCap:2,reward:3,requires:2,
      modifiers:["雷坛回响","援军集结"],preference:"传奇装备、器魂材料"}
  };
  const scenes = {start:"前营",volley:"火矢组合",elite:"黄巾力士",boss:"守将",revive:"复活",forge:"做装",
    grain:expeditions.grain.name,arsenal:expeditions.arsenal.name,thunder:expeditions.thunder.name};
  const boxes = [[844,466,1008,586],[1350,405,1554,570],[930,970,1168,1070],[1680,880,1820,1010]];
  const tips = [
    "scene start|volley|elite|boss|revive|forge [seed]", "pause | resume | step 毫秒 | state | help",
    "move x y | attack 敌人ID | hold 敌人ID | stop | gate | cast Q x y | right x y",
    "learn 技能ID | bind Q 主动ID或off | mouse move或主动ID | support 主动ID 辅助ID | aura 光环ID或off",
    "equip 物品ID | roll 物品ID | choose 1到3 | cancel | preview 物品ID | confirm",
    "revive | camp | explore | retry | save | reload | atlas | map 地图ID [seed]",
    "仅测试场景可用: warp x y | hurt 数字 | hit 敌人ID 伤害 | give white|blue|rare|legend | spawn soldier|archer x y"
  ];
  const copy = a=>JSON.parse(JSON.stringify(a));
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const distance=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
  const angle=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
  const point=(x,y)=>({x,y});
  function check(ok,msg="参数错误，请查看 help"){ if(!ok) throw new Error(msg); }
  function number(v,lo=0,hi=1000000){
    const n=Number(v); check(Number.isFinite(n)&&n>=lo&&n<=hi); return n;
  }
  function inside(p,b){return p.x>b[0]&&p.x<b[2]&&p.y>b[1]&&p.y<b[3];}
  const bounded=(x,y)=>point(clamp(x,30,W-30),clamp(y,30,H-30));
  // Visibility graph through the four outside corners of each camp.
  function clear(a,b){
    return !boxes.some(r=>{
      let lo=0,hi=1;
      for(const [k,i] of [["x",0],["y",1]]){
        const d=b[k]-a[k];
        if(!d){ if(a[k]<=r[i]||a[k]>=r[i+2])return false; continue; }
        const l=(r[i]-a[k])/d,h=(r[i+2]-a[k])/d;
        lo=Math.max(lo,Math.min(l,h)); hi=Math.min(hi,Math.max(l,h));
      }
      return lo+1e-8<hi;
    });
  }
  const corners=boxes.flatMap(([a,b,c,d])=>[point(a,b),point(a,d),point(c,b),point(c,d)]);
  const edges=corners.map(a=>corners.map(b=>clear(a,b)?distance(a,b):Infinity));
  function path(a,b){
    if(boxes.some(r=>inside(b,r)))return [];
    if(clear(a,b))return [b];
    const nodes=[...corners,b],n=nodes.length,prev=[],visited=new Set();
    const cost=nodes.map(p=>clear(a,p)?distance(a,p):Infinity);
    while(visited.size<n){
      let j=-1;
      for(let i=0;i<n;i++)if(!visited.has(i)&&(j<0||cost[i]<cost[j]))j=i;
      if(!Number.isFinite(cost[j]))return [];
      if(j===n-1){
        const out=[];
        while(j!==undefined){out.unshift(nodes[j]);j=prev[j];}
        return out;
      }
      visited.add(j);
      nodes.forEach((p,i)=>{
        const d=edges[j][i]??(clear(nodes[j],p)?distance(nodes[j],p):Infinity);
        if(cost[j]+d<cost[i]){cost[i]=cost[j]+d;prev[i]=j;}
      });
    }
    return [];
  }
  function walk(actor,to,d){
    const f=Math.min(1,d/(distance(actor,to)||1));
    actor.x+=(to.x-actor.x)*f; actor.y+=(to.y-actor.y)*f;
  }
  function fresh(){
    return {items:[{id:1,quality:"white",base:14,mods:[]}],weapon:1,nextId:2,
      known:["fire"],keys:{Q:"fire"},mouse:"move",aura:null,links:{fire:[],slash:[],quake:[]},
      stones:{active:1,support:0,aura:0},codex:false,material:0,first:{},clears:0,
      atlas:{grain:0,arsenal:0,thunder:0}};
  }
  function normalizeHero(hero){
    const h=hero||fresh();
    h.first??={};h.atlas??={grain:0,arsenal:0,thunder:0};
    for(const id of Object.keys(expeditions))h.atlas[id]??=0;
    return h;
  }
  function createGame(seed=42,profile=null){
    let s,checkpoint;
    const random=()=> (s.rng=(Math.imul(s.rng,1664525)+1013904223)>>>0)/4294967296;
    function log(type,text,data={}){
      s.events.push({seq:++s.seq,ms:s.time,type,text,...data});
      if(s.events.length>120)s.events.shift();
    }
    function item(id){const it=s.hero.items.find(i=>i.id===Number(id));check(it,"没有这件武器");return it;}
    function stats(){
      const gear=item(s.hero.weapon),p=s.player;
      const bonus=k=>gear.mods.includes(k)?affixes[k]:0;
      p.maxHp=260+bonus("life"); p.hp=Math.min(p.maxHp,p.hp);
      p.power=gear.base+bonus("power");p.speed=260*(1+bonus("speed")/100);
      p.crit=12+bonus("crit");p.rate=1+bonus("rate")/100+(s.hero.aura==="haste"?.25:0);
      p.returning=gear.quality==="legend";
    }
    function sample(keys,n){
      const list=keys.slice(),out=[];
      while(out.length<n)out.push(list.splice(Math.floor(random()*list.length),1)[0]);
      return out;
    }
    function give(q,at=s.player){
      const h=s.hero;
      check(["white","blue","rare","legend"].includes(q));
      const mods=sample(Object.keys(affixes),q==="white"?0:q==="blue"?1:4);
      const it={id:h.nextId++,quality:q,base:14+Math.floor(random()*6),mods};
      h.items.push(it);
      if(q==="legend") h.first.legend=true;
      log("loot",q==="legend"?"传奇 · 回锋入包，装备后火矢折返":names[q]+"武器入包",{id:it.id,quality:q,x:at.x,y:at.y});
      return it.id;
    }
    function spawn(kind,x,y,pack){
      const props={
        soldier:["刀兵",40,10,82,62,18],archer:["弓兵",34,11,62,320,17],
        elite:["黄巾力士",390,32,70,275,29],boss:["黄巾守将",1050,40,64,270,36]
      }[kind];
      check(Array.isArray(props)&&!boxes.some(b=>inside({x,y},b)));
      const [name,hp,damage,speed,reach,r]=props;
      const id=s.nextEnemy++;
      s.enemies.push({id,name,kind,x,y,pack:pack??id+100,maxHp:hp,hp,damage,speed,reach,r,
        aggro:false,cd:0,windup:null,turn:0,reinforced:false,navCd:0,navPath:[]});
      return id;
    }
    function setupExpedition(id){
      const d=expeditions[id],modifier=d.modifiers[s.seed%d.modifiers.length];
      s.map={id,name:d.name,objective:d.objective,goal:d.goal,modifier,preference:d.preference,
        progress:0,threat:0,threatCap:d.threatCap,reinforced:false,reward:d.reward};
      if(id==="grain"){
        for(let i=0;i<12;i++)spawn(i%3===0?"archer":"soldier",500+(i%4)*70,280+Math.floor(i/4)*112,20+Math.floor(i/4));
      }else if(id==="arsenal"){
        spawn("elite",1095,260,30);
        for(let i=0;i<5;i++)spawn(i%2?"archer":"soldier",1320+(i%3)*86,620+Math.floor(i/3)*96,31);
      }else{
        spawn("boss",1840,706,40);
        for(let i=0;i<4;i++)spawn(i%2?"archer":"soldier",1560+(i%2)*92,600+Math.floor(i/2)*112,40);
      }
      if(modifier==="狭道齐射")for(const e of s.enemies)if(e.kind==="archer")e.damage+=4;
      if(modifier==="辎重加急")for(const e of s.enemies)if(e.kind==="soldier")e.speed+=18;
      if(modifier==="军械警戒")for(const e of s.enemies)if(e.kind==="elite")e.damage+=6;
      if(modifier==="侧营伏兵")s.map.threatCap=2;
      if(modifier==="雷坛回响")for(const e of s.enemies)if(e.kind==="boss")e.damage+=8;
      if(modifier==="援军集结")s.map.threatCap=1;
      log("map",d.name+" · "+modifier+" · "+d.objective);
    }
    function reset(scene,seed,hero,test){
      check(Object.hasOwn(scenes,scene),"未知场景");
      const v=number(seed,0,4294967295)>>>0;
      s={scene,seed:v,rng:v,test,paused:test,time:0,phase:"playing",won:false,
        hero:normalizeHero(hero&&copy(hero)),player:{x:190,y:740,hp:300,mp:100,immune:0,cd:0,
          path:[],target:null,holding:false,facing:0,gate:false},
        revives:2,kills:0,events:[],seq:0,enemies:[],nextEnemy:1,arrows:[],shots:[],pending:null,map:null};
      s.firstItemId=s.hero.nextId;
      stats();
      if(scene==="start"){
        for(const [x,y] of [[578,738],[624,684],[671,774],[604,811],[658,625],[712,730],[757,784],[745,664]])
          spawn(x>710?"archer":"soldier",x,y,1);
        for(let i=0;i<11;i++)spawn(i%4?"soldier":"archer",1130+(i%4)*72,655+Math.floor(i/4)*96,2);
        for(let i=0;i<7;i++)spawn(i<5?"soldier":"archer",1560+(i%3)*78,660+Math.floor(i/3)*76,3);
        spawn("elite",1095,260,4);
        spawn("boss",1990,706,5);
      }else if(scene==="volley"){
        spawn("soldier",465,740,6);spawn("soldier",580,740,6);
        s.hero.known.push(...groups.support);
        s.hero.links.fire=["split","pierce"];s.hero.weapon=give("legend");
      }else if(scene==="forge"){
        give("legend");give("rare");give("blue");
        s.hero.stones={active:2,support:5,aura:2};s.phase="camp";
      }else if(expeditions[scene]){
        setupExpedition(scene);
      }else{
        spawn(scene==="elite"?"elite":"boss",405,740,5);
        if(scene==="revive")s.player.hp=1;
      }
      stats();if(scene!=="revive")s.player.hp=s.player.maxHp;
      log("scene",scenes[scene]+(test?" · 测试暂停":" · 击败黄巾守将"));
    }
    function stop(){
      Object.assign(s.player,{path:[],target:null,holding:false,gate:false});
    }
    function active(){return s.phase==="playing"||s.phase==="explore";}
    function changePhase(phase){stop();s.phase=phase;}
    function injury(amount){
      const p=s.player;
      if(p.immune>0||!active())return;
      const damage=Math.round(amount*(s.hero.aura==="guard"?.72:1));
      p.hp=Math.max(0,p.hp-damage);
      log("hurt","受伤 "+damage,{damage,x:p.x,y:p.y});
      if(!p.hp){
        if(s.won)changePhase("camp");
        else changePhase(s.revives?"down":"failed");
        log("death",s.won?"已通关，返回营地":s.revives?"倒地，可原地复活":"挑战失败，收获保留");
      }
    }
    function finishClear(text){
      if(s.won)return;
      s.won=true;s.hero.clears++;s.clearTime=s.time;
      if(s.map){
        s.hero.atlas[s.map.id]++;
        s.hero.material+=s.map.reward;
        log("mapclear",s.map.name+"完成 · 朱砂 +"+s.map.reward,{map:s.map.id});
      }
      changePhase("won");log("win",text);
    }
    function mapThreat(){
      if(!s.map||s.map.reinforced||s.map.threat<s.map.threatCap)return;
      s.map.reinforced=true;
      const pack=90+s.nextEnemy;
      if(s.map.id==="grain"){
        spawn("archer",1040,260,pack);spawn("soldier",1150,260,pack);
      }else if(s.map.id==="arsenal"){
        spawn("soldier",1450,360,pack);spawn("archer",1540,360,pack);
      }else{
        spawn("soldier",1630,420,pack);spawn("soldier",1720,420,pack);
      }
      log("reinforce","威胁达到峰值 · 黄巾援军抵达");
    }
    function mapDone(e){
      if(!s.map||s.won)return false;
      if(s.map.id==="grain")return s.map.progress>=s.map.goal;
      if(s.map.id==="arsenal")return e.kind==="elite"&&e.hp<=0;
      return false;
    }
    function reward(e){
      const h=s.hero,first=h.first;
      s.kills++;
      if(s.map){s.map.progress++;s.map.threat++;mapThreat();}
      log("kill","击败"+e.name,{id:e.id,x:e.x,y:e.y});
      if(e.kind==="boss"||e.kind==="elite"){
        const boss=e.kind==="boss";
        give(boss?"rare":random()<.4?"rare":"blue",e);
        if(!first.legend||random()<(boss?.25:.12))give("legend",e);
        if(!first[e.kind]){
          first[e.kind]=true;
          h.stones.support+=2;
          if(boss){h.stones.active++;h.stones.aura++;}
          log("stone","首杀 · 技能石已入包");
        }
        if(boss&&!s.won)finishClear("已击败黄巾守将");
      }else{
        if(random()<.19)give(random()<.5?"white":"blue",e);
        if(e.pack===1&&!first.front&&!s.enemies.some(o=>o.pack===1&&o.hp>0)){
          first.front=true;h.stones.support++;h.stones.aura++;give("white",e);
          log("stone","前营已清 · 获辅助石、光环石");
        }
      }
      if(mapDone(e))finishClear(s.map.objective+" · 战场完成");
    }
    function wake(pack){for(const o of s.enemies)if(o.pack===pack)o.aggro=true;}
    function hit(e,raw,leech=false,forced=false){
      if(e.hp<=0||!active())return;
      wake(e.pack);
      const crit=!forced&&random()*100<s.player.crit;
      const n=Math.round(raw*(crit?1.7:1));
      e.hp=Math.max(0,e.hp-n);
      if(leech)s.player.hp=Math.min(s.player.maxHp,s.player.hp+Math.ceil(n*.08));
      log("hit",e.name+" −"+n,{id:e.id,x:e.x,y:e.y,damage:n,crit});
      if(!e.hp){e.windup=null;reward(e);}
      else if(e.kind==="boss"&&e.hp<=e.maxHp/2&&!e.reinforced){
        e.reinforced=true;
        for(const dy of [-72,0,72])spawn("soldier",e.x,e.y+dy,e.pack);
        wake(e.pack); log("wave","守将召来援兵");
      }
    }
    function cast(key,x,y){
      const p=s.player,h=s.hero,k=key==="right"?h.mouse:h.keys[key.toUpperCase()];
      check(k&&k!=="move","没有绑定技能");
      check(!p.cd,"出招中");
      const links=h.links[k],cost={fire:8,slash:6,quake:14}[k];
      check(p.mp>=cost,"法力不足");
      stop(); p.mp-=cost;p.facing=angle(p,{x,y});
      p.cd=Math.round(({fire:340,slash:320,quake:600}[k])/p.rate/(links.includes("fast")?1.4:1));
      const leech=links.includes("leech"),range=(k==="slash"?155:189)*(links.includes("wide")?1.45:1);
      log("cast",names[k],{skill:k,x:p.x,y:p.y,angle:p.facing,range});
      if(k==="fire"){
        for(const da of links.includes("split")?[-.25,0,.25]:[0]){
          s.arrows.push({x:p.x,y:p.y,angle:p.facing+da,left:575,back:false,
            returning:p.returning,pierce:links.includes("pierce"),damage:p.power*2,
            leech,hits:[]});
        }
      }else{
        for(const e of s.enemies)if(e.hp>0&&distance(p,e)<=range+e.r&&
          (k==="quake"||Math.cos(angle(p,e)-p.facing)>.12))hit(e,p.power*(k==="slash"?3.6:3),leech);
      }
    }
    function projectiles(){
      s.arrows=s.arrows.filter(a=>{
        const d=Math.min(a.left,14);
        a.x+=Math.cos(a.angle)*d;a.y+=Math.sin(a.angle)*d;a.left-=d;
        for(const e of s.enemies){
          if(e.hp<=0||a.hits.includes(e.id)||distance(a,e)>e.r+6)continue;
          a.hits.push(e.id);hit(e,a.damage,a.leech);
          if(!a.pierce&&!a.back){a.x=e.x;a.y=e.y;a.left=0;break;}
        }
        if(a.left>0)return true;
        if(a.back||!a.returning)return false;
        a.back=true;a.hits=[];a.left=distance(a,s.player);a.angle=angle(a,s.player);
        log("return","火矢折返",{x:a.x,y:a.y});return true;
      });
      s.shots=s.shots.filter(a=>{
        a.x+=Math.cos(a.angle)*9;a.y+=Math.sin(a.angle)*9;a.left-=9;
        if(distance(a,s.player)<=21){injury(a.damage);return false;}
        return a.left>0;
      });
    }
    function tickPlayer(){
      const p=s.player;
      p.immune=Math.max(0,p.immune-DT);p.cd=Math.max(0,p.cd-DT);
      p.mp=Math.min(100,Math.round((p.mp+.36)*100)/100);
      if(p.target!==null){
        const e=s.enemies.find(o=>o.id===p.target&&o.hp>0);
        if(!e){stop();return;}
        p.facing=angle(p,e);
        if(distance(p,e)<100+e.r&&clear(p,e)){
          if(!p.cd){
            p.cd=Math.round(365/p.rate);p.mp=Math.min(100,p.mp+10);
            log("swing","普攻",{x:p.x,y:p.y,angle:p.facing});
            hit(e,p.power*1.5); if(!p.holding||e.hp<=0)stop();
          }
        }else{const dest=path(p,e)[0];if(dest)walk(p,dest,p.speed*DT/1000);}
      }else if(p.path.length){
        const dest=p.path[0];p.facing=angle(p,dest);walk(p,dest,p.speed*DT/1000);
        if(distance(p,dest)<.01)p.path.shift();
        if(!p.path.length&&p.gate){p.y=632;p.gate=false;log("gate","穿过侧门");}
      }
    }
    function tickEnemy(e){
      if(e.hp<=0||!active())return;
      const p=s.player,d=distance(e,p);
      if(!e.aggro&&d<255)wake(e.pack);
      if(!e.aggro)return;
      if(e.windup){
        const a=e.windup;a.left-=DT;
        if(a.left>0)return;
        e.windup=null;
        const dx=p.x-e.x,dy=p.y-e.y,forward=dx*Math.cos(a.angle)+dy*Math.sin(a.angle);
        let connects=false;
        if(a.type==="line"){
          connects=forward>=-10&&forward<=a.length+8&&Math.abs(dx*Math.sin(a.angle)-dy*Math.cos(a.angle))<=a.radius;
          e.x=a.x;e.y=a.y;
        }else if(a.type==="bolt"){
          s.shots.push({x:e.x,y:e.y,angle:a.angle,damage:e.damage,left:480});
        }else if(a.type==="arc")connects=d<=a.radius&&forward>=d*.25;
        else connects=distance(p,a)<=a.radius;
        e.cd=a.stunned?2250:e.kind==="boss"?760:1040;
        log("impact",a.stunned?"力士撞墙失衡":e.name+"出招",{id:e.id,x:a.x,y:a.y,attack:a.type});
        if(connects)injury(e.damage);
        return;
      }
      e.cd=Math.max(0,e.cd-DT);
      e.navCd=Math.max(0,e.navCd-DT);
      if(e.kind==="elite"&&e.cd>1040)return;
      const reach=e.kind==="boss"&&e.turn%2===0?175:e.reach;
      if(d>reach||!clear(e,p)){
        if(e.navCd<=0||!e.navPath.length){e.navPath=path(e,p);e.navCd=120;}
        const dest=e.navPath[0];
        if(dest){walk(e,dest,e.speed*DT/1000);if(distance(e,dest)<.01)e.navPath.shift();}
        return;
      }
      if(e.cd>0)return;
      let type=e.kind==="boss"?(e.turn++%2?"circle":"arc"):e.kind==="elite"?"line":e.kind==="archer"?"bolt":"arc";
      const ms=e.kind==="soldier"?440:type==="bolt"?560:940;
      const a={type,angle:angle(e,p),x:p.x,y:p.y,left:ms,total:ms,
        radius:type==="line"?42:type==="circle"?100:e.kind==="boss"?195:89};
      if(type==="line"){
        for(let l=0;l<=380;l+=5){
          const next=point(e.x+Math.cos(a.angle)*l,e.y+Math.sin(a.angle)*l);
          if(next.x<30||next.y<30||next.x>W-30||next.y>H-30||boxes.some(b=>inside(next,b))){a.stunned=true;break;}
          a.x=next.x;a.y=next.y;a.length=l;
        }
      }
      e.windup=a;
      if(e.kind==="boss"||e.kind==="elite")log("warning",type==="line"?"冲撞":type==="arc"?"重击":"落雷",{attack:type});
    }
    function step(ms){
      const n=number(ms,0,600000);check(n%DT===0,"请按 20 毫秒的整倍数推进");
      for(let t=0;t<n&&active();t+=DT){
        s.time+=DT;tickPlayer();if(active())projectiles();
        for(const e of s.enemies)tickEnemy(e);
      }
      return s.time;
    }
    function save(){return {version:1,seed:s.seed,hero:copy(s.hero)};}
    function restore(data){
      check(data?.version===1&&data.hero?.items?.length,"存档格式有误");
      reset("start",data.seed,data.hero,s.test);changePhase("camp");
    }
    function atlas(){
      const regionProgress=s.hero.atlas.grain+s.hero.atlas.arsenal;
      return {season:"黄巾入侵",current:s.map?.id??null,regionProgress,maps:Object.entries(expeditions).map(([id,d])=>({
        id,name:d.name,objective:d.objective,modifierOptions:d.modifiers.slice(),preference:d.preference,
        clears:s.hero.atlas[id]||0,available:!d.requires||regionProgress>=d.requires,
        requires:d.requires||0
      }))};
    }
    function launchMap(id,seed){
      check(expeditions[id],"未知异界地图");
      const regionProgress=s.hero.atlas.grain+s.hero.atlas.arsenal;
      check(!expeditions[id].requires||regionProgress>=expeditions[id].requires,"先完成两场常规战场");
      check(s.test||["camp","won","explore"].includes(s.phase),"请先回营整理装备");
      reset(id,seed??s.rng,s.hero,s.test);
      return atlas();
    }
    function execute(line){
      const [cmd,a,b,c]=line.trim().split(/\s+/),p=s.player,h=s.hero;
      const pos=(x,y)=>bounded(number(x,-W,2*W),number(y,-H,2*H));
      const foe=id=>{const e=s.enemies.find(o=>o.id===Number(id)&&o.hp>0);check(e,"目标不存在或已死亡");return e;};
      if(cmd==="help")return copy({commands:tips.concat("inspect · 返回精简状态"),names,scenes,compatible});
      if(cmd==="inspect")return inspect();
      if(cmd==="state")return copy(s);
      if(cmd==="scene"){reset(a,b??42,null,true);checkpoint=null;return;}
      if(cmd==="atlas")return atlas();
      if(cmd==="map")return launchMap(a,b===undefined?undefined:number(b,0,4294967295)>>>0);
      if(cmd==="pause"||cmd==="resume"){s.paused=cmd==="pause";return;}
      if(cmd==="step")return step(a);
      if(cmd==="save"){checkpoint=save();return copy(checkpoint);}
      if(cmd==="reload"){check(checkpoint,"请先 save");restore(checkpoint);return;}
      if(cmd==="retry"){
        check(["won","failed","camp","explore"].includes(s.phase),"请先回营");
        reset(expeditions[s.scene]?s.scene:"start",s.rng,h,s.test);return;
      }
      if(cmd==="camp"){changePhase("camp");s.pending=null;return;}
      if(cmd==="explore"){check(s.phase==="won");changePhase("explore");return;}
      if(cmd==="revive"){
        check(s.phase==="down"&&s.revives>0,"不可复活");s.revives--;
        p.hp=p.maxHp;p.mp=100;p.immune=1800;p.cd=0;changePhase("playing");log("revive","原地复活");return;
      }
      if(["give","warp","hurt","spawn","hit"].includes(cmd)){
        check(s.test,"测试指令只能在独立场景中执行");
        if(cmd==="give")return give(a);
        check(active(),"当前不能战斗");
        if(cmd==="warp"){
          const to=pos(a,b);check(!boxes.some(r=>inside(to,r)),"营帐不可进入");stop();Object.assign(p,to);return;
        }
        if(cmd==="spawn"){check(["archer","soldier"].includes(a));const to=pos(b,c);return spawn(a,to.x,to.y);}
        if(cmd==="hurt"){injury(number(a,1));return;}
        hit(foe(a),number(b,1),false,true);return;
      }
      if(cmd==="cancel"){s.pending=null;return;}
      if(["roll","choose","preview","confirm"].includes(cmd)){
        check(["camp","won"].includes(s.phase),"请先回营或通关");
        if(cmd==="choose"||cmd==="confirm"){
          const pending=s.pending; check(pending,"请先预览");
          const it=item(pending.id);
          if(cmd==="choose"){
            const key=pending.options?.[Number(a)-1];check(key&&it.mods.length<2,"无效选项");
            it.mods.push(key);it.quality="blue";log("craft","新增"+names[key]);
          }else{
            check(!pending.options&&it.id!==h.weapon,"请先换下武器");
            if(it.quality==="legend"){
              h.items=h.items.filter(o=>o.id!==it.id);h.codex=true;h.material++;log("extract","提取回锋 · 材料 +1");
            }else{
              check(it.quality==="rare"&&h.material&&h.codex,"材料不足");
              h.material--;it.quality="legend";log("imprint","已赋予回锋");
            }
          }
          s.pending=null;stats();return;
        }
        const it=item(a);check(!s.pending,"请先完成或取消当前操作");
        if(cmd==="roll"){
          check(it.mods.length<2,"词条已满");
          s.pending={id:it.id,options:sample(Object.keys(affixes).filter(k=>!it.mods.includes(k)),3)};
        }else{
          check(it.id!==h.weapon,"请先换下武器");
          check(it.quality==="legend"||(it.quality==="rare"&&h.codex&&h.material),"需要未装备的传奇，或稀有武器、图鉴和材料");
          s.pending={id:it.id,action:it.quality==="legend"?"提取回锋并销毁原件":"赋予回锋，消耗 1 份材料"};
        }
        return copy(s.pending);
      }
      check(!["down","failed"].includes(s.phase),"请先复活或回营");
      if(cmd==="learn"){
        const type=Object.keys(groups).find(k=>groups[k].includes(a));
        check(type&&!h.known.includes(a)&&h.stones[type]>0,"已学会或缺少技能石");
        h.stones[type]--;h.known.push(a);
        if(type==="active")h.keys[[...KEYS].find(k=>!h.keys[k])||"T"]=a;
        log("learn","学会"+names[a]);return;
      }
      if(cmd==="bind"||cmd==="mouse"){
        const k=cmd==="bind"?b:a;
        check((groups.active.includes(k)&&h.known.includes(k))||(cmd==="mouse"?k==="move":k==="off"),"未学会该技能");
        if(cmd==="mouse")h.mouse=k;
        else{check(a?.length===1&&KEYS.includes(a.toUpperCase()));if(k==="off")delete h.keys[a.toUpperCase()];else h.keys[a.toUpperCase()]=k;}
        return;
      }
      if(cmd==="support"){
        check(h.known.includes(a)&&h.known.includes(b),"尚未学会");
        check(compatible[a]?.includes(b),"技能标签不匹配");
        const list=h.links[a],idx=list.indexOf(b);
        if(idx>=0)list.splice(idx,1);
        else{check(list.length<2,"辅助槽已满，请先取下一个");list.push(b);}
        log("link",names[a]+(idx>=0?"移除":"装入")+names[b]);return;
      }
      if(cmd==="aura"){
        check(a==="off"||groups.aura.includes(a)&&h.known.includes(a),"尚未学会");
        h.aura=a==="off"?null:a;stats();return;
      }
      if(cmd==="equip"){check(!s.pending,"请先完成或取消当前操作");h.weapon=item(a).id;stats();log("equip","装备武器 #"+h.weapon);return;}
      if(cmd==="stop"){stop();return;}
      check(active(),"当前不能战斗");
      if(cmd==="attack"||cmd==="hold"){
        const target=foe(a);stop();p.target=target.id;p.holding=cmd==="hold";return;
      }
      if(cmd==="cast"){check(a?.length===1&&KEYS.includes(a.toUpperCase())); const t=pos(b,c);cast(a,t.x,t.y);return;}
      if(cmd==="right"&&h.mouse!=="move"){const t=pos(a,b);cast("right",t.x,t.y);return;}
      if(["move","right","gate"].includes(cmd)){
        const dest=cmd==="gate"?point(1040,415):pos(a,b);
        const route=path(p,dest);check(route.length,"营帐不可进入");stop();p.path=route;p.gate=cmd==="gate";return;
      }
      throw new Error("未知命令，请查看 help");
    }
    function cmd(line){
      try{return {ok:true,value:execute(String(line))??null};}
      catch(err){if(err.name!=="Error")throw err;return {ok:false,error:err.message};}
    }
    function inspect(){
      const p=s.player,h=s.hero;
      return {
        scene:s.scene,test:s.test,paused:s.paused,phase:s.phase,won:s.won,
        timeMs:s.time,clearTimeMs:s.clearTime??null,kills:s.kills,
        objective:s.map?(s.won?"战场已完成":s.map.objective):s.won?"已击败黄巾守将":"击败黄巾守将",revives:s.revives,
        expedition:s.map?{id:s.map.id,name:s.map.name,objective:s.map.objective,modifier:s.map.modifier,
          progress:s.map.progress,goal:s.map.goal,threat:s.map.threat,threatCap:s.map.threatCap,
          reinforced:s.map.reinforced,preference:s.map.preference}:null,
        player:{x:Math.round(p.x),y:Math.round(p.y),hp:p.hp,maxHp:p.maxHp,mp:Math.round(p.mp),
          cooldownMs:p.cd,returning:p.returning,target:p.target},
        skills:{known:h.known.slice(),keys:{...h.keys},mouse:h.mouse,aura:h.aura,
          links:copy(h.links),stones:{...h.stones}},
        inventory:{weapon:h.weapon,items:h.items.map(i=>({id:i.id,quality:i.quality,mods:i.mods.slice(),base:i.base,equipped:i.id===h.weapon})),
          codex:h.codex,material:h.material,atlas:{...h.atlas}},
        enemies:s.enemies.filter(e=>e.hp>0).map(e=>({id:e.id,kind:e.kind,name:e.name,x:Math.round(e.x),y:Math.round(e.y),
          hp:e.hp,maxHp:e.maxHp,aggro:e.aggro,warning:e.windup?.type??null})),
        lastEvents:s.events.slice(-10).map(e=>({seq:e.seq,ms:e.ms,type:e.type,text:e.text,id:e.id??null}))
      };
    }
    reset("start",seed,null,false);
    if(profile)restore(profile);
    return {cmd,state:()=>copy(s),inspect,save,peek:()=>s,advance:step,
      run:lines=>lines.map(cmd),step:ms=>cmd("step "+ms),load:(name,n=42)=>cmd("scene "+name+" "+n)};
  }
  const api={createGame,names,groups,compatible,boxes,scenes,expeditions,affixes,W,H,DT,KEYS};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.Zhulu=api;
})(globalThis);
