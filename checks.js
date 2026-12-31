(function (root) {
  "use strict";
  const {createGame}=typeof module==="undefined"?root.Zhulu:require("./game.js");
  function runChecks(){
    const cases=[];
    const expect=(v,msg)=>{if(!v)throw new Error(msg);};
    function test(name,scene,fn){
      const game=createGame(42);
      const go=(...lines)=>{let out;for(const line of lines){
        const r=game.cmd(line);expect(r.ok,line+" / "+r.error);out=r.value;
      }return out;};
      try{
        if(scene)go("scene "+scene);
        fn(go,game.state,game);
        cases.push({name,ok:true});
      }catch(err){cases.push({name,ok:false,error:err.message,events:game.state().events.slice(-4)});}
    }
    test("出生安全与五分钟无倒计时","start",(go,read)=>{
      go("step 300000");expect(read().phase==="playing"&&read().player.hp===260&&!read().enemies.some(e=>e.aggro),"错误引怪或超时");
      go("move 410 740","step 900");expect(read().enemies[0].aggro&&!read().enemies.at(-1).aggro,"引怪范围");
    });
    test("移动绕障、连攻与右键取消","start",(go,read)=>{
      go("move 1050 520");expect(read().player.path.length>1,"缺少绕行");
      go("hold 1","step 1360");expect(read().enemies[0].hp<40,"没有基础攻击");
      go("right 90 740","step 200");expect(!read().player.target&&read().player.path.length,"右键未打断");
      go("gate","step 5500");expect(read().player.y===632,"侧门未交互");
    });
    test("三类选石、绑定、标签和光环互斥","forge",(go,read,g)=>{
      go("learn slash","learn quake","learn split","learn wide","learn fast","learn leech","learn pierce",
        "learn haste","learn guard","bind T slash","mouse quake","support slash wide","aura haste","aura guard");
      expect(!g.cmd("support slash split").ok&&!g.cmd("learn slash").ok,"错误接受不相容或重复技能");
      expect(read().hero.aura==="guard"&&read().hero.links.slash.join()==="wide","旧搭配丢失");
      go("retry","cast T 800 740","step 400","right 600 740");
      expect(read().events.filter(e=>e.type==="cast").map(e=>e.skill).join()==="slash,quake","绑定未生效");
    });
    for(const [split,back,pierce] of [[0,0,0],[1,0,0],[0,1,0],[1,1,0],[1,1,1]]){
      test((split?"三支":"一支")+(pierce?"穿透":"")+(back?"折返":"单程"),"volley",(go,read)=>{
        if(!split)go("support fire split");
        if(!pierce)go("support fire pierce");
        if(!back)go("equip 1");
        go("cast Q 900 740");const n=split?3:1;
        expect(new Set(read().arrows.map(a=>a.angle)).size===n,"箭数或角度错误");
        go("support fire split","step 2000");
        const events=read().events;
        expect(events.filter(e=>e.type==="return").length===(back?n:0)&&!read().arrows.length,"折返次数");
        expect(events.some(e=>e.type==="hit"&&e.id===2)===!!pierce,"穿透失效");
      });
    }
    test("单次施放每个方向只命中一次","boss",(go,read)=>{
      go("give legend","equip 2","cast Q 400 740","step 1800");
      expect(read().events.filter(e=>e.type==="hit").length===2,"回程命中异常");
    });
    test("重击与落雷可躲避、援军只来一次","boss",(go,read)=>{
      go("warp 300 740","step 100","move 160 740","step 1800","move 160 440","step 1000");
      expect(read().player.hp===260&&read().events.filter(e=>e.type==="warning").length===2,"预警与判定不符");
      go("hit 1 530","hit 1 1");expect(read().enemies.length===4,"重复召唤");
    });
    test("原地复活两次、失败重刷保留装备","revive",(go,read)=>{
      go("give rare","hurt 100","revive","hurt 999");expect(read().player.hp===260,"复活保护失效");
      go("step 1800","hurt 999","revive","step 1800","hurt 999");
      expect(read().phase==="failed"&&!read().won,"死亡判定");
      go("retry");expect(read().hero.items.length===2&&read().revives===2,"失败丢装备或次数错误");
    });
    test("直达首领、首次保障与结算幂等","boss",(go,read,g)=>{
      go("hit 1 9999");const n=read().hero.items.length;
      expect(read().won&&read().hero.first.legend&&read().hero.clears===1,"未结算");
      expect(!g.cmd("hit 1 9999").ok&&read().hero.items.length===n,"重复发奖");
      go("explore","hurt 999");expect(read().won&&read().phase==="camp","胜利丢失");
    });
    test("精英先掉落、重开不重复发石","elite",(go,read)=>{
      go("hit 1 9999");expect(read().hero.first.legend,"未发回锋");
      go("learn split","support fire split","equip 3","camp","retry");
      const id=read().enemies.find(e=>e.kind==="elite").id;go("hit "+id+" 9999");
      expect(read().hero.stones.support===1&&read().player.returning&&read().hero.links.fire.includes("split"),"跨局搭配或奖励有误");
    });
    test("三选一、取消和词条上限","forge",(go,read,g)=>{
      const roll=go("roll 1");expect(new Set(roll.options).size===3,"重复选项");
      go("cancel");expect(!read().hero.items[0].mods.length,"取消改变物品");
      go("roll 1","choose 1","roll 1","choose 2");
      expect(new Set(read().hero.items[0].mods).size===2&&!g.cmd("roll 1").ok,"词条越界");
    });
    test("提取、保留四条普通属性、赋予与读档","forge",(go,read,g)=>{
      expect(!g.cmd("preview 3").ok,"无材料可赋予");
      const old=read().hero.items[2].mods.join();
      go("preview 2","cancel","preview 2","confirm","preview 3","confirm","equip 3","save","equip 1","reload");
      const h=read().hero;
      expect(h.codex&&h.material===0&&h.items.find(i=>i.id===3).mods.join()===old&&read().player.returning,"赋予或读档失败");
      expect(JSON.stringify(createGame(1,g.save()).state().hero)===JSON.stringify(h),"跨实例存档失败");
    });
    test("测试指令隔离与只读快照",null,(go,read,g)=>{
      const prev=JSON.stringify(read());read().player.hp=1;
      for(const line of ["warp 900 740","give legend","hit 1 1","hurt 999","spawn soldier 1 1","step -100","cast T 0 0"])
        expect(!g.cmd(line).ok,"非法执行 "+line);
      expect(prev===JSON.stringify(read()),"状态被污染");
    });
    test("同种子重放一致","boss",(go,read)=>{
      go("cast Q 405 740","step 1000");const a=JSON.stringify(read());
      go("scene boss 42","cast Q 405 740","step 400","step 600");
      expect(a===JSON.stringify(read()),"分段推进结果不一致");
    });
    test("AI精简状态契约","volley",(go,read,g)=>{
      const before=g.inspect();
      expect(before.scene==="volley"&&before.test&&before.paused,"场景状态缺失");
      expect(before.skills.keys.Q==="fire"&&before.inventory.items.some(i=>i.quality==="legend"),"技能或装备摘要缺失");
      go("cast Q 900 740","step 1000");
      const after=g.inspect();
      expect(after.lastEvents.some(e=>e.type==="return")&&after.player.cooldownMs>=0,"事件摘要缺失");
      expect(!Object.hasOwn(after,"arrows")&&!Object.hasOwn(after,"shots"),"精简状态泄露内部字段");
    });
    test("异界地图选择、威胁和区域进度",null,(go,read,g)=>{
      const atlas=g.cmd("atlas").value;
      expect(atlas.maps.length===3&&atlas.season==="黄巾入侵","异界地图目录缺失");
      expect(!g.cmd("map grain 99").ok,"战斗中错误开放选图");
      go("scene grain 99");
      for(let id=1;id<=8;id++)go("hit "+id+" 99999");
      const map=read().map;
      expect(read().won&&map.id==="grain"&&map.progress===8&&map.reinforced,"威胁或地图结算未触发");
      expect(read().hero.atlas.grain===1&&read().hero.material===1,"异界奖励未记录");
      go("retry");expect(read().scene==="grain"&&read().phase==="playing"&&read().hero.atlas.grain===1,"异界重刷丢失进度");
    });
    test("正常局从营地进入异界",null,(go,read,g)=>{
      expect(g.cmd("atlas").value.maps.find(m=>m.id==="thunder").available===false,"区域首领提前开放");
      go("camp");const launched=g.cmd("map arsenal 123");
      expect(launched.ok&&!read().test&&read().scene==="arsenal"&&read().phase==="playing","正常局异界入口失败");
      expect(!g.cmd("map thunder 123").ok,"未完成常规战场却开放雷坛");
      expect(read().map.modifier==="侧营伏兵"||read().map.modifier==="军械警戒","战场词条不稳定");
    });
    test("正常输入自动通关、带装备再战",null,(go,read,g)=>{
      go("scene start 114");
      let learned=false,equipped=false;
      for(let i=0;i<5000;i++){
        const s=g.peek(),p=s.player;
        if(s.phase==="down"){go("revive");continue;}
        if(s.phase!=="playing")break;
        if(!learned&&s.hero.first.front){
          go("learn split","support fire split","learn guard","aura guard");learned=true;
        }
        if(!equipped&&s.hero.first.legend){
          go("equip "+s.hero.items.find(it=>it.quality==="legend").id);equipped=true;
        }
        const dist=e=>Math.hypot(p.x-e.x,p.y-e.y);
        const enemy=s.enemies.filter(e=>e.hp>0).sort((a,b)=>dist(a)-dist(b))[0];
        const pos=enemy.x+" "+enemy.y;
        if(dist(enemy)>485&&!p.path.length)go("move "+pos);
        if(dist(enemy)<=485&&!p.cd&&p.mp>=8)go("cast Q "+pos);
        g.advance(20);
      }
      expect(read().won&&learned&&equipped,"缺少通关、学技能或换装");
      go("retry","cast Q 750 740");
      expect(read().arrows.length===3&&read().arrows.every(a=>a.returning),"新局未保留三支折返");
    });
    const passed=cases.filter(c=>c.ok).length;
    return {ok:passed===cases.length,passed,total:cases.length,cases};
  }
  if(typeof module!=="undefined"&&module.exports)module.exports=runChecks;
  else root.Zhulu.check=runChecks;
})(globalThis);
