// Node.js 18+; run from anywhere. Extracts original pure model code from V0.2 baseline.
const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const html=fs.readFileSync(path.join(__dirname,'../prototype/index.html'),'utf8');
const lines=html.split('<script>')[1].split('</script>')[0].split('\n');
const source=lines.slice(5,11).join('\n');
const {defaults,generate,stats,zones}=new Function(source+'\nreturn {defaults,generate,stats,zones};')();
const expected=JSON.parse(fs.readFileSync(path.join(__dirname,'default-metrics.json'),'utf8'));
for (const policy of ['baseline','smart','robot']) {
 const agents=generate(defaults,policy),s=stats(agents);
 const summary={agents:agents.length,events:s.all.length,gaps:s.gaps.length,counts:s.counts,meanEndSeconds:s.mean,gapTimeSeconds:s.gapTime,switched:s.switched};
 assert.deepEqual(summary,expected[policy]);assert.deepEqual(agents,generate(defaults,policy));
 for(const a of agents){let prev=0;for(const e of a.events){assert(e.start>=prev);assert.equal(e.end-e.start,e.duration);assert(e.duration>0);assert(e.location in zones);assert(e.from in zones);prev=e.end;}}
 console.log(policy,summary.agents,summary.events,summary.gaps,'PASS');
}
const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,'default-run.json'),'utf8'));
assert.deepEqual(generate(defaults,'baseline'),fixture.agents);
console.log('Default fixture and basic model checks PASS (no browser or human validation).');
