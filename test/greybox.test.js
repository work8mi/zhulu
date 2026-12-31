const {test}=require("node:test");
const assert=require("node:assert/strict");
const runChecks=require("../checks.js");
for(const result of runChecks().cases){
  test(result.name,()=>assert.equal(result.ok,true,JSON.stringify(result)));
}
