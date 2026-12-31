"use strict";
const {createGame}=require("./game.js");

function benchmark(name,runs,duration,setup){
  const started=process.hrtime.bigint();
  let checksum=0;
  for(let i=0;i<runs;i++){
    const game=createGame(i+1);
    if(setup)setup(game,i+1);
    game.advance(duration);
    checksum+=game.peek().time;
  }
  const elapsedMs=Number(process.hrtime.bigint()-started)/1e6;
  return {
    name,
    runs,
    durationMs:duration,
    elapsedMs:Number(elapsedMs.toFixed(3)),
    simulationsPerSecond:Number((runs/(elapsedMs/1000)).toFixed(1)),
    simulatedSeconds:Number((checksum/1000).toFixed(1))
  };
}

const report={
  node:process.version,
  benchmarks:[
    benchmark("empty normal scene",1000,1000),
    benchmark("active boss scene",200,10000,(game,seed)=>{
      game.cmd("scene boss "+seed);
      game.cmd("warp 900 740");
      game.cmd("resume");
    })
  ]
};
console.log(JSON.stringify(report,null,2));
