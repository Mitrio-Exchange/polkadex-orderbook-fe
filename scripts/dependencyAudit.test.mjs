import {test} from "node:test";
import assert from "node:assert/strict";
import {auditFindings, pendingFindings} from "./dependencyAudit.mjs";

const source=(path, version, ids=[])=>({source:{type:"lockfile",path},packages:[{
  package:{ecosystem:"npm",name:"example",version},vulnerabilities:ids.map(id=>({id,database_specific:{severity:"HIGH"}})),
}]});
const report=(id="GHSA-test",version="1.0.0",root="/a")=>({results:[
  source(root+"/yarn.lock",version,[id]),source(root+"/e2e/package-lock.json","1.1.0")
]});
test("extracts package, version, lockfile and advisory without retaining private paths or advisory text",()=>{
  const result=auditFindings(report(),"/a");
  assert.deepEqual(result,[{lockfile:"yarn.lock",name:"example",version:"1.0.0",id:"GHSA-test",severity:"HIGH"}]);
});
test("PRs compare the same advisory snapshot against the base and tags require zero open findings",()=>{
  const head=auditFindings(report("GHSA-new"),"/a"), base=auditFindings(report(),"/a");
  assert.deepEqual(pendingFindings(head,base),head);
  assert.deepEqual(pendingFindings(head,head),[]);
  assert.deepEqual(pendingFindings(head),head);
  const differentVersion=auditFindings(report("GHSA-new","2.0.0"),"/a");
  assert.deepEqual(pendingFindings(differentVersion,head),differentVersion);
  const moved=[{...head[0],lockfile:"e2e/package-lock.json"}];
  assert.deepEqual(pendingFindings(moved,head),moved);
});
test("refuses missing, duplicate, empty or unrecognized input instead of recording a clean scan",()=>{
  const good=report().results;
  for(const results of [[],[good[0]],[good[0],good[0]],[good[0],{...good[1],packages:[]}],
    [good[0],source("/else/e2e/package-lock.json","1")],[good[0],{...good[1],packages:[{}]}],
    [source("/a/yarn.lock","1",[undefined]),good[1]]]){
    assert.throws(()=>auditFindings({results},"/a"));
  }
});
