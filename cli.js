"use strict";
const {createGame}=require("./game.js");
const game=createGame();
const raw=process.argv.slice(2);
function parseLines(args){
  if(!args.length)return [];
  if(args[0]==="--cmd")return args.slice(1);
  const joined=args.join(" ");
  if(joined.includes(";"))return joined.split(";").map(s=>s.trim()).filter(Boolean);
  if(args.length===1&&args[0].includes("\n"))return args[0].split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  return [joined];
}
const lines=parseLines(raw);
let output;
if(!lines.length||lines[0]==="test") output=require("./checks.js")();
else {
  const results=[];
  for(const command of lines){
    const result=game.cmd(command);
    results.push({command,...result});
    if(!result.ok)break;
  }
  output={ok:results.every(r=>r.ok),results};
  if(!["state","help","inspect"].includes(lines.at(-1)))output.state=game.state();
}
console.log(JSON.stringify(output,null,2));
if(!output.ok)process.exitCode=1;
