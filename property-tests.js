"use strict";
const assert=require("node:assert/strict");
const {createGame}=require("./game.js");

function rng(seed){
  let state=(seed>>>0)||1;
  return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
}
function commands(seed,count){
  const random=rng(seed),out=[];
  for(let i=0;i<count;i++){
    const k=Math.floor(random()*8);
    if(k===0)out.push("step "+(20*(1+Math.floor(random()*30))));
    else if(k===1)out.push("cast Q "+(400+Math.floor(random()*600))+" "+(520+Math.floor(random()*400)));
    else if(k===2)out.push("move "+(300+Math.floor(random()*1300))+" "+(260+Math.floor(random()*820)));
    else if(k===3)out.push("support fire "+["split","pierce","fast","leech"][Math.floor(random()*4)]);
    else if(k===4)out.push("hurt "+(1+Math.floor(random()*90)));
    else if(k===5)out.push("inspect");
    else if(k===6)out.push("save");
    else out.push("state");
  }
  return out;
}
function runProperties({seeds=64,commandsPerSeed=80}={}){
  const report=[];
  function property(name,fn){
    try{fn();report.push({name,ok:true});}
    catch(error){report.push({name,ok:false,error:error.message});}
  }
  property("fixed-step determinism",()=>{
    for(let seed=0;seed<seeds;seed++){
      const trace=commands(seed,commandsPerSeed);
      const a=createGame(seed),b=createGame(seed);
      assert(a.cmd("scene volley "+seed).ok&&b.cmd("scene volley "+seed).ok);
      for(const line of trace){
        const x=a.cmd(line),y=b.cmd(line);
        assert.equal(x.ok,y.ok,"command result differs at "+line);
        assert.deepEqual(a.inspect(),b.inspect(),"state differs at seed "+seed+" / "+line);
      }
    }
  });
  property("state boundaries remain valid",()=>{
    for(let seed=1;seed<=seeds;seed++){
      const g=createGame(seed);g.cmd("scene start "+seed);
      for(const line of commands(seed,commandsPerSeed)){
        const result=g.cmd(line);
        assert.equal(typeof result.ok,"boolean");
        const s=g.peek(),i=g.inspect();
        assert(s.time>=0&&s.time%20===0,"simulation time escaped fixed step");
        assert(s.player.hp>=0&&s.player.hp<=s.player.maxHp,"player HP out of range");
        assert(s.player.mp>=0&&s.player.mp<=100,"player MP out of range");
        assert(s.enemies.every(e=>e.hp>=0&&e.hp<=e.maxHp),"enemy HP out of range");
        assert(i.lastEvents.every((e,n,a)=>n===0||e.seq>a[n-1].seq),"event sequence not increasing");
        assert(s.hero.items.every(item=>item.mods.length<=4&&new Set(item.mods).size===item.mods.length),"item modifier invariant");
        assert(s.hero.items.filter(item=>item.id===s.hero.weapon).length===1,"weapon reference invalid");
      }
    }
  });
  property("projectile outcomes are bounded",()=>{
    for(let seed=0;seed<seeds;seed++){
      const g=createGame(seed);g.cmd("scene volley "+seed);
      const cast=g.cmd("cast Q 900 740");assert(cast.ok);g.cmd("step 2000");
      const events=g.peek().events;
      assert.equal(events.filter(e=>e.type==="return").length,3,"split projectile return count");
      assert(events.filter(e=>e.type==="hit").length<=6,"projectile hit count exceeds two enemies × three arrows");
    }
  });
  property("save snapshots round-trip",()=>{
    for(let seed=0;seed<seeds;seed++){
      const g=createGame(seed);g.cmd("scene forge "+seed);g.cmd("roll 1");g.cmd("choose 1");
      const save=g.save(),loaded=createGame(seed,save);
      assert.deepEqual(loaded.state().hero,g.state().hero,"save hero round-trip differs at seed "+seed);
      assert.equal(loaded.inspect().phase,"camp","loaded saves return to a safe camp");
    }
  });
  property("scene isolation",()=>{
    for(let seed=0;seed<seeds;seed++){
      const g=createGame(seed);const before=g.inspect();
      for(const command of ["warp 900 740","give legend","hit 1 99","hurt 99","spawn soldier 500 500"])
        assert.equal(g.cmd(command).ok,false,"debug command escaped normal scene");
      assert.deepEqual(g.inspect(),before,"normal scene changed through debug command");
    }
  });
  property("projectile direction idempotence",()=>{
    for(let seed=0;seed<seeds;seed++){
      const g=createGame(seed);g.cmd("scene boss "+seed);
      assert(g.cmd("give legend").ok&&g.cmd("equip 2").ok);
      assert(g.cmd("cast Q 400 740").ok);g.cmd("step 1800");
      const events=g.peek().events;
      assert.equal(events.filter(e=>e.type==="return").length,1,"return arrow changed count");
      assert.equal(events.filter(e=>e.type==="hit").length,2,"same direction hit more than once");
    }
  });
  property("boss payout idempotence",()=>{
    for(let seed=0;seed<seeds;seed++){
      const g=createGame(seed);g.cmd("scene boss "+seed);
      assert(g.cmd("hit 1 99999").ok);
      const afterFirst=g.inspect(),items=afterFirst.inventory.items.length;
      assert.equal(afterFirst.won,true);assert.equal(afterFirst.inventory.items.length,items);
      assert.equal(g.cmd("hit 1 99999").ok,false);
      const afterSecond=g.inspect();
      assert.equal(afterSecond.inventory.items.length,items);
      assert.equal(afterSecond.lastEvents.filter(e=>e.type==="win").length,1);
    }
  });
  property("craft choices remain unique",()=>{
    for(let seed=0;seed<seeds;seed++){
      const g=createGame(seed);g.cmd("scene forge "+seed);
      const first=g.cmd("roll 1");assert(first.ok);
      assert.equal(new Set(first.value.options).size,3,"duplicate craft option");
      g.cmd("cancel");assert.equal(g.peek().hero.items[0].mods.length,0);
      g.cmd("roll 1");g.cmd("choose 1");g.cmd("roll 1");g.cmd("choose 1");
      const mods=g.peek().hero.items[0].mods;
      assert.equal(mods.length,2);assert.equal(new Set(mods).size,2);
    }
  });
  property("normal scene has no timer waves",()=>{
    for(let seed=0;seed<8;seed++){
      const g=createGame(seed);const before=g.inspect();g.advance(300000);
      const after=g.inspect();
      assert.equal(after.enemies.length,before.enemies.length,"timer spawned an enemy");
      assert.equal(after.kills,before.kills,"timer changed kills");
    }
  });
  property("expedition modifiers are deterministic",()=>{
    const modifiers=new Set();
    for(let seed=0;seed<seeds;seed++){
      const a=createGame(seed),b=createGame(seed);
      assert(a.cmd("scene grain "+seed).ok&&b.cmd("scene grain "+seed).ok);
      assert.deepEqual(a.inspect().expedition,b.inspect().expedition,"map metadata differs");
      assert.deepEqual(a.inspect().enemies,b.inspect().enemies,"map spawn differs");
      modifiers.add(a.inspect().expedition.modifier);
    }
    assert.equal(modifiers.size,2,"seeded map modifiers do not vary");
  });
  property("expedition clear records atlas progress",()=>{
    for(let seed=0;seed<seeds;seed++){
      const g=createGame(seed);assert(g.cmd("scene grain "+seed).ok);
      for(let id=1;id<=8;id++)assert(g.cmd("hit "+id+" 99999").ok);
      const s=g.inspect();
      assert.equal(s.phase,"won");assert.equal(s.inventory.atlas.grain,1);
      assert.equal(s.inventory.material,1);assert.equal(s.expedition.progress,8);
      assert(g.peek().events.some(e=>e.type==="reinforce"),"threat reinforcement missing");
    }
  });
  const passed=report.filter(x=>x.ok).length;
  return {ok:passed===report.length,passed,total:report.length,report};
}
if(require.main===module){
  const result=runProperties();console.log(JSON.stringify(result,null,2));if(!result.ok)process.exitCode=1;
}
module.exports=runProperties;
