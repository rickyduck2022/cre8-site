import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { pipeline, applyRun } from './qwen-pipeline.mjs';
import { current, json } from './qwen-checkpoints.mjs';
import { git, commands, isTest, isolated, baseline } from './qwen-workspace.mjs';
import { synopsis, fit, manifest, prepareQueue, lintStory } from './qwen-context.mjs';
import { repeated } from './qwen-tools.mjs';

const file='apps/web/src/sample.ts', spec='packages/ui/src/example.test.ts';
const entry={title:'Adjust title',criteria:['AC1'],files:[file],tests:[spec],dependsOn:[],done:'Title corrected'};
const encode=JSON.stringify;
test('unchanged task responses survive an unrelated commit with fresh checks',async t=>{
  const {root,put,opts,calls,checks,state}=setup(t);
  await pipeline(opts);
  const old=state().dir;
  const count=checks.length;
  put('unrelated.txt','new');
  git(root,'add','unrelated.txt');
  git(root,'commit','-qm','unrelated change');
  await pipeline({...opts,command:'resume'});
  assert.notEqual(state().dir,old);
  assert.equal(calls.filter(s=>s==='implement').length,1);
  assert.ok(checks.length>count);
});
test('preflight leaves the checkpoint intact and excludes unrelated files',async t=>{
  const {opts,root,put,state,calls}=setup(t);
  await pipeline({...opts,command:'split'});
  const prior=state();
  put('packages/ui/src/untracked.ts','local work');
  const run=opts.runCommand;
  await pipeline({...opts,command:'preflight',runCommand(cwd,args){
    assert.ok(!existsSync(join(cwd,'packages/ui/src/untracked.ts')));
    return run(cwd,args);
  }});
  assert.deepEqual(state(),prior);
  assert.deepEqual(calls,['plan','split']);
  put('tasks/FEATURE.md','[missing](../packages/ui/src/untracked.ts)');
  await assert.rejects(pipeline(opts),/Missing or untracked/);
});
test('existing test failures stop before generation and retry on resume',async t=>{
  const {opts,calls,state}=setup(t);
  const run=opts.runCommand;
  await assert.rejects(pipeline({...opts,runCommand(cwd,args){
    const r=run(cwd,args);
    return args.includes('vitest')?{...r,exit:1}:r;
  }}),/Pre-existing failure/);
  assert.deepEqual(calls,[]);
  assert.equal(json(join(state().dir,'baseline.json')).ok,false);
  await pipeline({...opts,command:'resume'});
  assert.equal(state().status,'awaiting human review');
});
test('blocked change rolls back, defers dependents and allows independent work',async t=>{
  const {opts,state,root}=setup(t);
  const generate=opts.generate;
  let reviews=0;
  opts.generate=async input=>{
    if(input.stage==='split') return encode({tasks:[entry,{...entry,dependsOn:[1]},
      {...entry,title:'Check tests',files:[spec]}]});
    if(input.stage==='review'&&!reviews++) return encode({verdict:'BLOCKED',report:'missing proof'});
    if(input.stage==='implement'&&input.prompt.includes('Check tests'))
      return encode({summary:'SATISFIED by existing test',edits:[],reads:[]});
    return generate(input);
  };
  const run=opts.runCommand;
  opts.runCommand=(cwd,args)=>{
    if(reviews) assert.match(readFileSync(join(cwd,file),'utf8'),/"old"/);
    return run(cwd,args);
  };
  await assert.rejects(pipeline(opts),/missing proof/);
  assert.deepEqual(state().completed,['T03']);
  assert.deepEqual(state().deferred,['T02']);
  assert.equal(state().blockedTasks[0].id,'T01');
  assert.equal(existsSync(join(state().dir,'final.patch')),false);
  assert.equal(git(root,'worktree','list').trim().split('\n').length,1);
});
test('a truncated multi-file proposal can be retried file by file',async t=>{
  const {opts,state}=setup(t);
  const generate=opts.generate;
  opts.generate=async input=>{
    if(input.stage==='split') return encode({tasks:[{...entry,files:[file,spec]}]});
    if(input.stage==='implement'){
      if(!input.system.includes('Only produce edits for')) throw new Error('Output limit reached');
      if(input.system.includes('Only produce edits for '+spec)) return encode({summary:'SATISFIED',edits:[]});
    }
    return generate(input);
  };
  await pipeline(opts);
  assert.equal(state().recoveries,1);
  await pipeline({...opts,command:'verify',generate:()=>assert.fail('verify must replay the split')});
  assert.equal(state().status,'awaiting human review');
});
function setup(t) {
  const root=mkdtempSync(join(tmpdir(),'qwen-e2e-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const put=(p,v)=>{mkdirSync(dirname(join(root,p)),{recursive:true});writeFileSync(join(root,p),v);};
  git(root,'init','-q');
  git(root,'config','core.autocrlf','false');
  git(root,'config','user.email','fixture@example.invalid');
  git(root,'config','user.name','Fixture');
  put(file,'const title = "old";\n');
  put(spec,'// synthetic\n');
  put('AGENTS.md','Preserve edits');
  put('tasks/prompts/06-lessons.md','Capture lessons');
  put('tasks/FEATURE.md','# Better titles\n\nAs a creator, I want a clearer title.\n\nAC1 [file](../'+file+') [test](../'+spec+')');
  git(root,'add','.');
  git(root,'commit','-qm','fixture');
  const original='// existing work\nconst title = "old";\n';
  put(file,original);
  const calls=[],checks=[];
  const opts={root,name:'FEATURE',command:'run',checkModel:async()=>{},
    async generate({stage}) {
      calls.push(stage);
      if(stage==='plan') return 'Change title';
      if(stage==='split') return encode({tasks:[entry]});
      if(stage==='review') return encode({verdict:'PASS',report:'correct title'});
      if(stage==='learn') return '- Use sample.ts for the title.';
      return encode({reads:[],summary:'title',edits:[{file,before:'const title = "old";',after:'const title = "' +
        (stage==='fix'?'fixed':'new')+'";'}]});
    },
    runCommand(cwd,args) {
      assert.notEqual(cwd,root);
      checks.push(args.join(' '));
      return {command:args.join(' '),exit:0,output:args[0]==='--version'?'9.15.4':''};
    }};
  const state=()=>json(join(root,'tasks/runs/FEATURE/state.json'));
  return {root,put,original,calls,checks,opts,state};
}
test('runs in a disposable worktree and resumes with no repeated inference',async t=>{
  const {root,original,calls,opts,state,checks}=setup(t);
  await pipeline(opts);
  assert.deepEqual(calls,['plan','split','implement','review','learn']);
  assert.equal(readFileSync(join(root,file),'utf8'),original);
  const {dir}=state();
  assert.match(readFileSync(join(dir,'final.patch'),'utf8'),/\+const title = "new";/);
  assert.match(current(root),/As a creator/);
  assert.match(current(root),/1\/1/);
  assert.equal(git(root,'worktree','list').trim().split('\n').length,1);
  assert.ok(existsSync(join(root,'tasks/lessons/FEATURE.pending.md')));
  const count=checks.length;
  await pipeline({...opts,command:'resume'});
  assert.equal(calls.length,5);
  assert.equal(checks.length,count);
  await pipeline({...opts,command:'verify'});
  assert.ok(checks.length>count);
  assert.equal(calls.length,5);
});
test('failed tests trigger bounded replacement, isolated from original edits',async t=>{
  const {opts,calls,root,original,state}=setup(t);
  const run=opts.runCommand;
  opts.runCommand=(cwd,args)=>{
    const result=run(cwd,args);
    if(args.includes('vitest')&&readFileSync(join(cwd,file),'utf8').includes('"new"')) result.exit=1;
    return result;
  };
  await pipeline(opts);
  assert.ok(calls.includes('fix'));
  assert.match(readFileSync(join(state().dir,'final.patch'),'utf8'),/fixed/);
  assert.equal(readFileSync(join(root,file),'utf8'),original);
});
test('worktree cleanup survives very long Windows paths and never masks the real outcome',async t=>{
  const {root}=setup(t);
  const base=baseline(root);
  const deep=(cwd)=>{
    // Build a path past the legacy Windows limit, as a pnpm install creates.
    let dir=cwd;
    while ((dir+'\\node_modules').length<300) dir=join(dir,'a'.repeat(24));
    const longDir='\\\\?\\'+dir;
    mkdirSync(longDir,{recursive:true});
    writeFileSync(join(longDir,'file.txt'),'x');
    return dir;
  };
  assert.equal(await isolated(root,base,async cwd=>{ deep(cwd); return 'real result'; }),'real result');
  assert.equal(git(root,'worktree','list').trim().split('\n').length,1);
  await assert.rejects(isolated(root,base,async cwd=>{ deep(cwd); throw new Error('real failure'); }),/real failure/);
  assert.equal(git(root,'worktree','list').trim().split('\n').length,1);
});
test('story lint fails fast on fixable story problems and only warns on missing AC IDs',()=>{
  const good={files:[file,spec],pins:[],criteria:['AC1']};
  assert.deepEqual(lintStory(good,isTest),[]);
  assert.throws(()=>lintStory({files:[],pins:[],criteria:[]},isTest),/Link the story/);
  assert.throws(()=>lintStory({files:[file],pins:[],criteria:['AC1']},isTest),/test for verification/);
  assert.throws(()=>lintStory({files:[file,spec],pins:[{file:'docs/x.md',find:''}],criteria:['AC1']},isTest),/not a linked/);
  assert.match(lintStory({files:[file,spec],pins:[],criteria:[]},isTest)[0],/No AC acceptance IDs/);
});
test('apply ships the reviewed patch, verifies on the real checkout and records the outcome',async t=>{
  const {root,opts,state}=setup(t);
  await pipeline(opts);
  const runChecks=[];
  const applied=await applyRun({root,name:'FEATURE',runCommand:(cwd,args)=>{
    runChecks.push(args.join(' '));
    return {command:args.join(' '),exit:0,output:args[0]==='--version'?'9.15.4':''};
  }});
  assert.equal(applied.applied,true);
  assert.match(readFileSync(join(root,file),'utf8'),/const title = "new";/);
  assert.ok(runChecks.some(c=>c.includes('vitest')));
  const record=json(join(state().dir,'applied.json'));
  assert.equal(record.ok,true);
  assert.equal(state().status,'applied');
});
test('apply reverses the patch when checks fail on the real checkout',async t=>{
  const {root,opts,original,state}=setup(t);
  await pipeline(opts);
  await assert.rejects(applyRun({root,name:'FEATURE',runCommand:(cwd,args)=>({
    command:args.join(' '),exit:args.includes('vitest')?1:0,output:args[0]==='--version'?'9.15.4':'failed'})}),
    /reversed/);
  assert.equal(readFileSync(join(root,file),'utf8'),original);
  assert.equal(json(join(state().dir,'applied.json')).reversed,true);
});
test('dependency failure blocks approval and resumes saved implementation',async t=>{
  const {opts,calls,put,state}=setup(t);
  await assert.rejects(pipeline({...opts,runCommand:()=>({exit:1,output:'offline'})}),/environment/);
  assert.equal(state().status,'blocked');
  assert.ok(!existsSync(join(state().dir,'final.patch')));
  await pipeline({...opts,command:'resume'});
  assert.equal(calls.filter(c=>c==='implement').length,1);
  put(file,'// changed externally\n');
  await assert.rejects(pipeline({...opts,command:'verify'}),/Source changed/);
});
test('an initial read of the same files is folded into implementation with dependencies preserved',()=>{
  const info={files:[file,spec],criteria:['AC1']};
  const tasks=[
    {...entry,title:'Read current handling',criteria:['Inspect the handler'],tests:[]},
    {...entry,dependsOn:[1]},
    {...entry,dependsOn:[1,2]},
    {...entry,dependsOn:[3]}
  ];
  const queue=prepareQueue({tasks},info,isTest).tasks;
  assert.equal(queue.length,3);
  assert.equal(queue[0].title,entry.title);
  assert.deepEqual(queue[0].criteria,['Inspect the handler','AC1']);
  assert.deepEqual(queue.map(t=>t.dependsOn),[[],[1],[2]]);
});
test('decomposition validates test paths, criteria and dependencies',()=>{
  const info={files:[file,spec],criteria:['AC1']};
  for(const change of [{dependsOn:[1]},{criteria:['AC9']},{files:['../x']},{tests:[]}])
    assert.throws(()=>manifest({tasks:[{...entry,...change}]},info,isTest));
  assert.throws(()=>commands([file],['arbitrary command']));
  assert.deepEqual(commands([spec],[spec]).slice(0,4).map(a=>a[1]),['@craft/tokens','@craft/ui','@craft/web','@craft/admin']);
});
test('repairs missing checks, groups dependent assertions and keeps API work manual',()=>{
  const api='apps/api/test/packs.test.mjs';
  const info={files:[file,spec],criteria:['AC1'],story:'[API](../'+api+')'};
  const tasks=[
    {...entry,done:'',tests:[]},
    {...entry,files:[spec],dependsOn:[1],done:''},
    {...entry,dependsOn:[2],done:'',tests:[]},
    {...entry,title:'Verify API behaviour',files:[api],tests:[],dependsOn:[1]}
  ];
  const output=prepareQueue({tasks},info,isTest);
  assert.equal(output.tasks.length,2);
  assert.deepEqual(output.tasks[0].files,[file,spec]);
  assert.deepEqual(output.tasks[0].tests,[spec]);
  assert.ok(output.tasks.every(task=>task.done.trim()));
  assert.deepEqual(output.tasks[1].dependsOn,[1]);
  assert.equal(output.manual[0].title,'Verify API behaviour');
  assert.throws(()=>prepareQueue({tasks:[...tasks,{...entry,dependsOn:[4]}]},info,isTest),/manual check/);
  assert.throws(()=>prepareQueue({tasks:[{...entry,files:['unlinked.ts']}]},info,isTest),/unlinked/);
  assert.throws(()=>prepareQueue({tasks:[{...entry,tests:['run anything']}]},info,isTest),/unlinked/);
});
test('extracts synopsis and bounds context and repetition',()=>{
  assert.equal(synopsis('id','# Foo\n\n## User story\n\nAs a user,\nI want this.').goal,'As a user, I want this.');
  assert.equal(fit('plan','',null,['goal'],['x'.repeat(50000)]),'goal');
  assert.throws(()=>fit('plan','',null,['x'.repeat(50000)]),/budget/);
  assert.ok(repeated('Repeating long phrase '.repeat(100)));
  assert.ok(!repeated('normal output'));
});
test('labelled IDs count and an omitted numbered check gets real regression work',()=>{
  const info={files:[file,spec],criteria:['AC1','AC2','AC3','AC4'],story:'3. AC3 Preserve mute and keyboard control.'};
  const raw={tasks:[{...entry,criteria:['AC1: scrubbing','AC2: updates','AC4: tests']}]};
  const {tasks}=prepareQueue(raw,info,isTest);
  assert.equal(tasks.length,2);
  assert.deepEqual(tasks[1].criteria,['AC3']);
  assert.match(tasks[1].done,/Preserve mute and keyboard control/);
  assert.deepEqual(tasks[1].tests,[spec]);
  assert.deepEqual(tasks[1].dependsOn,[1]);
  assert.throws(()=>manifest({tasks:[{...entry,criteria:['AC10','see AC1']}]},info,isTest),/AC1, AC2, AC3, AC4/);
  assert.throws(()=>prepareQueue(raw,{...info,story:'3. AC3 Verify API only.'},isTest),/decomposition: AC3/);
});
test('resume reuses a saved plan but replaces a rejected correction',async t=>{
  const {opts,calls}=setup(t);
  const generate=opts.generate;
  let splits=0;
  opts.generate=async input=>{
    if(input.stage==='split' && ++splits<=2) return encode({tasks:[{...entry,criteria:['AC10']}]});
    return generate(input);
  };
  await assert.rejects(pipeline({...opts,command:'split'}),/decomposition: AC1/);
  await pipeline({...opts,command:'split'});
  assert.equal(splits,3);
  assert.equal(calls.filter(c=>c==='plan').length,1);
});
test('invalid queue gets one correction, partial run skips completed task after interruption',async t=>{
  const {opts,calls,state,root}=setup(t);
  const generate=opts.generate;
  let split=0, interrupt=true;
  opts.generate=async input=>{
    if(input.stage==='split'){
      split++;
      if(split===1) return encode({tasks:[]});
      return encode({tasks:[entry,{...entry,title:'Refine title',dependsOn:[1]}]});
    }
    if(input.stage==='implement'&&input.prompt.includes('Refine title')){
      if(interrupt) throw new Error('simulated interrupt');
      assert.match(input.prompt,/const title = "new";/);
      return encode({reads:[],summary:'refined',edits:[{file,before:'const title = "new";',after:'const title = "final";'}]});
    }
    return generate(input);
  };
  await assert.rejects(pipeline(opts),/simulated interrupt/);
  assert.deepEqual(state().completed,['T01']);
  assert.equal(git(root,'worktree','list').trim().split('\n').length,1);
  interrupt=false;
  await pipeline({...opts,command:'resume'});
  assert.equal(split,2);
  assert.equal(calls.filter(c=>c==='implement').length,1);
  assert.deepEqual(state().completed,['T01','T02']);
  assert.match(readFileSync(join(state().dir,'final.patch'),'utf8'),/"final"/);
});
test('review and verification never generate missing implementations',async t=>{
  const {opts,calls}=setup(t);
  await pipeline({...opts,command:'split'});
  await assert.rejects(pipeline({...opts,command:'verify'}),/Missing saved inference/);
  await assert.rejects(pipeline({...opts,command:'review'}),/Missing saved inference/);
  assert.deepEqual(calls,['plan','split']);
});

test('live Ollama documentation patch leaves original intact',{skip:process.env.QWEN_LIVE_TEST!=='1',timeout:600000},async t=>{
  const {cpSync}=await import('node:fs');
  const {spawnSync}=await import('node:child_process');
  const {root,put}=setup(t);
  cpSync('scripts',join(root,'scripts'),{recursive:true,filter:file=>file==='scripts'||/qwen[^\\/]*\.(mjs|json)$/.test(file)});
  put('tasks/DEMO.md','# Correct collection heading\n\nAs a creator, I want a correctly spelled heading.\n\nAC1 In [guide](../docs/demo.md) change heading "# Colection" to "# Collection". Preserve all other content. One docs-only task. No tests.');
  put('docs/demo.md','# Colection\n\nAudio guide.\n');
  git(root,'add','docs/demo.md');
  git(root,'commit','-qm','Synthetic documentation');
  const res=spawnSync(process.execPath,['scripts/qwen.mjs','run','DEMO'],{cwd:root,stdio:'inherit',timeout:540000});
  assert.equal(res.status,0);
  const state=json(join(root,'tasks/runs/DEMO/state.json'));
  assert.match(readFileSync(join(state.dir,'final.patch'),'utf8'),/\+# Collection/);
  assert.equal(git(root,'diff','--','docs/demo.md'),'');
});

test('early context exhaustion narrows optional material but keeps the requirements',async t=>{
  const {opts}=setup(t);
  const generate=opts.generate;
  const inputs=[];
  opts.generate=async payload=>{
    if(payload.stage==='plan') {
      inputs.push(payload.prompt);
      if(inputs.length===1) throw Object.assign(new Error('context exceeded'),{code:'SHORT_CONTEXT'});
    }
    return generate(payload);
  };
  await pipeline({...opts,command:'split'});
  assert.equal(inputs.length,2);
  assert.ok(inputs[0].length>inputs[1].length);
  assert.match(inputs[1],/Preserve edits/);
  assert.match(inputs[1],/As a creator/);
});

test('a permission failure cannot trigger another model request',async t=>{
  const {opts}=setup(t);
  let requests=0;
  await assert.rejects(pipeline({...opts,command:'split',generate:async()=>{
    requests++;
    throw new Error('EACCES permission denied');
  }}),/EACCES/);
  assert.equal(requests,1);
});

test('a redundant read cannot consume a second generation when an edit is present',async()=>{
  const {pendingReads}=await import('./qwen-implement.mjs');
  const snapshots=new Map([['docs/demo.md',{shown:['# Colection\n\nAudio guide.']}]]);
  const request={file:'docs/demo.md',find:'# Colection'};
  const mixed={reads:[request],edits:[{file:'docs/demo.md',before:'# Colection',after:'# Collection'}]};
  const shown='docs/demo.md from line 1\n# Colection\n\nAudio guide.';
  assert.deepEqual(pendingReads(mixed,snapshots,shown),[]);
  assert.deepEqual(pendingReads(mixed,snapshots,'different excerpt'),[request]);
  assert.deepEqual(pendingReads({...mixed,edits:[]},snapshots,shown),[request]);
  assert.equal(pendingReads({...mixed,reads:[{...request,file:'docs/another.md'}]},snapshots,shown).length,1);
  assert.equal(pendingReads({...mixed,reads:[{...request,find:'@lines 5-7'}]},snapshots,shown).length,1);
});
