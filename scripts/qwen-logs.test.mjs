import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { liveReport, summarize } from './qwen-logs.mjs';

const slot = 'slot print_timing: id  0 | task 74 | ';
const start = slot + 'new prompt, n_ctx_slot = 65536, n_keep = 4, task.n_tokens = 1000\n';
const progress = slot + 'prompt processing, n_tokens =    200, progress = 0.80, t =  20.00 s / 10.00 tokens per second\n';
const output = slot + 'n_gen =   1034, tg =   7.50 t/s, tg_3s = 7.49 t/s\n';
const post = '[GIN] 2026/12/19 - 04:34:32 | 200 | 6m0s | 127.0.0.1 | POST "/api/generate"\n';

function fixture(t, existing) {
  const dir = mkdtempSync(join(tmpdir(), 'qwen-monitor-'));
  const path = join(dir, 'server.log');
  if (existing) writeFileSync(path, existing);
  let time = 0;
  const lines = [];
  const report = liveReport({ path, print: line => lines.push(line), now: () => time });
  t.after(() => { report.stop(); rmSync(dir, { recursive: true, force: true }); });
  return { path, lines, report, tick(ms, content = '') {
    time += ms;
    if (content) appendFileSync(path, content);
    report.poll();
  } };
}

test('isolates new timings, preserves partial lines and estimates cached input', t => {
  const { lines, tick } = fixture(t, start + output + post);
  tick(3000, 'private text\n' + progress);
  assert.match(lines.at(-1), /No new server timings/);
  tick(3000, start + progress.trimEnd());
  assert.match(lines.at(-1), /Starting.*1,000 input tokens/);
  tick(3000, '\n');
  assert.match(lines.at(-1), /Reading 80%.*10 tok\/s.*ETA ~20s/);
  assert.doesNotMatch(lines.join(''), /HTTP|private text|Generating/);
  tick(3000, output);
  assert.match(lines.at(-1), /Generating.*1,034 output tokens.*7.50/);
});

test('recovers missing and truncated logs and keeps streamed text clear', t => {
  const { path, lines, report, tick } = fixture(t);
  tick(3000);
  assert.match(lines.at(-1), /unavailable/);
  tick(3000, start + progress);
  writeFileSync(path, start.replace('74', '99'));
  tick(3000);
  assert.match(lines.at(-1), /Task 99/);
  report.stream();
  const size = lines.length;
  tick(60000, output);
  report.stream();
  assert.equal(lines.length, size);
  report.stop({ prompt_eval_count: 1000, eval_count: 42, eval_duration: 2000000000 });
  assert.match(lines.at(-1), /1m 09s.*Complete.*1,000 input.*42 output.*21.0 output tok\/s/);
});

test('in-place live report keeps one line and ends it cleanly', t => {
  const dir = mkdtempSync(join(tmpdir(), 'qwen-live-'));
  const path = join(dir, 'server.log');
  writeFileSync(path, start + progress);
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const printed = [], written = [];
  const report = liveReport({ path, print: line => printed.push(line), now: () => 0,
    inPlace: true, write: text => written.push(text) });
  report.poll();
  report.stop({ prompt_eval_count: 10, eval_count: 2, eval_duration: 1000000000 });
  assert.equal(printed.length, 0);
  assert.ok(written.length >= 2 && written.every(text => text.startsWith('\r\x1b[K')));
  assert.ok(written.at(-1).endsWith('\n'));
  assert.match(written.at(-1), /Complete.*10 input tokens.*2 output tokens/);
});

test('run history summarises stories, cost and recurring problems', async t => {
  const {runHistory}=await import('./qwen-logs.mjs');
  const {mkdirSync}=await import('node:fs');
  const root=mkdtempSync(join(tmpdir(),'qwen-history-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  assert.match(runHistory(root),/No runs yet/);
  const dir=join(root,'tasks','runs','DEMO','abc');
  mkdirSync(dir,{recursive:true});
  writeFileSync(join(root,'tasks','runs','DEMO','state.json'),
    JSON.stringify({dir,status:'blocked',completed:['T01'],total:2,updated:'2026-12-19T00:00:00.000Z'}));
  writeFileSync(join(dir,'history.jsonl'),
    JSON.stringify({stage:'plan',model:'m',ms:1000,input:100,output:10})+'\n'+
    JSON.stringify({stage:'implement',code:'PATCH',attempt:0})+'\n');
  const text=runHistory(root);
  assert.match(text,/Run history \| 1 stories \| 1 model calls/);
  assert.match(text,/DEMO \| NEEDS ATTENTION \| 1\/2 tasks/);
  assert.match(text,/PATCH x1/);
});

test('standalone snapshot distinguishes cancellations from previous HTTP results', () => {
  const log = post + start + 'srv stop: cancel task, id_task = 74\n' + slot + 'stop processing: truncated = 0';
  assert.match(summarize(log), /Task 74 \| Cancelled\nLast POST .*HTTP 200/);
});

test('stream replays a late join, sends Unicode once and follows multiple requests', async t=>{
  const {responseListener,responsePublisher}=await import('./qwen-logs.mjs');
  const root=mkdtempSync(join(tmpdir(),'qwen-stream-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  let text='';
  const first=responsePublisher(root);
  first('before');
  const watcher=responseListener(root,chunk=>{text+=chunk;});
  const answer='before '+String.fromCodePoint(0x1F3B5).repeat(5000);
  first(answer,true);
  watcher.poll();
  watcher.poll();
  assert.equal(text,answer+'\n\n');
  const next=responsePublisher(root);
  next('code');
  watcher.poll();
  assert.ok(text.endsWith('code'));
  next('code example');
  next('code example',true);
  watcher.poll();
  assert.equal(text,answer+'\n\ncode example\n\n');
  watcher.close();
  next('more output');
});

test('dashboard highlights fenced code and structured responses without injecting control sequences',async()=>{
  const {responsePane,counters}=await import('./qwen-dashboard.mjs');
  const pane=responsePane();
  const fence=String.fromCharCode(96).repeat(3);
  pane.add('Intro\n'+fence+'ts\ncon');
  pane.add('st x = 42;\n'+fence+'\n{"query":"hello"}\n\x1b[2J');
  const lines=pane.render(80,12);
  assert.equal(lines[0],'Intro');
  assert.match(lines[2],/\x1b\[95mconst/);
  assert.match(lines[4],/\x1b\[96m"query"/);
  assert.ok(!lines.join('').includes('\x1b[2J'));
  assert.equal(pane.render(80,12,false)[2],'const x = 42;');
  assert.match(counters({model:'qwen',started:0,limit:100,chunks:10,first:1,last:1001},2000),/10% budget/);
});

test('monitor separates prompt processing, task completion and output allowance',async()=>{
  const {layout}=await import('./qwen-display.mjs');
  const state={story:{name:'DEMO',title:'Improve monitor',goal:'As a creator, I want progress.'},
    stage:'implement',status:'running',completed:['T01'],total:4,started:1000,taskMs:15000};
  const data={pipeline:true,started:2000,limit:4000,context:32768,chunks:0,model:'coder'};
  const base={state,data,server:'Task 2 | Reading 70% of 2,936 tokens | 13.44 tok/s | Input ETA ~1m 06s',
    now:20000,hardware:'CPU 18% | RAM 20/64 GB | CPU temp N/A | CPU fan N/A'};
  const normal=layout(base);
  const text=normal.top.join('\n');
  assert.match(text,/1\/4 tasks  25%/);
  assert.match(text,/Prompt.*70%.*ETA/);
  assert.match(text,/Input 2,936/);
  assert.doesNotMatch(text,/Budget/);
  const streaming=layout({...base,data:{...data,first:3000,last:18000,chunks:500}});
  assert.match(streaming.top.join('\n'),/Budget.*13%.*500\/4,000/);
  assert.doesNotMatch(streaming.top.join('\n'),/Reading 70%/);
  assert.ok(layout({...base,compact:true}).available>normal.available);
  const stopped=layout({...base,state:{...state,status:'blocked',error:'Invalid task',updated:new Date().toISOString()}});
  assert.match(stopped.top.join('\n'),/resume DEMO/);
  for (const width of [34,55,79,120]) {
    const {top,foot,available}=layout({...base,width,height:20});
    assert.ok([...top,...foot].every(line=>line.length<=width));
    assert.equal(top.length+foot.length+available,20);
  }
});

test('shared display uses plain labels, wraps long paths and stays clean without colour',async()=>{
  const {stageLabel,statusLabel,errorAdvice,resultCard,errorCard,stepper,roadmap}=await import('./qwen-display.mjs');
  assert.match(stepper('verify'),/✓ Plan.*✓ Tasks.*✓ Write.*● Check/);
  assert.match(roadmap(),/Steps: Plan.*Final checks.*Done/);
  const {classify}=await import('./qwen-checkpoints.mjs');
  assert.equal(stageLabel('implement'),'Writing changes');
  assert.equal(stageLabel('verify'),'Checking the work');
  assert.equal(statusLabel('awaiting human review'),'REVIEW READY');
  assert.match(errorAdvice('CONNECTION').next,/Start Ollama/);
  const path='File: C:\\Users\\PATCHES\\cre8-site\\tasks\\runs\\STORY\\'+'a'.repeat(60)+'\\final.patch';
  const card=resultCard({title:'Patch ready',lines:[path],next:'review it'});
  assert.ok(card.includes('final.patch'));
  assert.ok(!card.includes('…'));
  assert.ok(!/\x1b/.test(card));
  assert.match(errorCard('CONNECTION','socket closed'),/local model could not be reached/);
  // A folder named PATCHES in the path must not be misread as a patch failure.
  assert.notEqual(classify(new Error('Command failed: git worktree remove C:\\Users\\PATCHES\\tree')),'PATCH');
  assert.equal(classify(new Error('Verification environment unavailable. See tests.json')),'VERIFICATION');
});

test('Qwen edits render progressively across escaped strings, Unicode and multiline code',async()=>{
  const {responsePane}=await import('./qwen-dashboard.mjs');
  const pane=responsePane();
  const proposal=JSON.stringify({summary:'Fix the title',reads:[{file:'ui.ts',find:'title'}],
    edits:[{file:'ui.ts',before:'const title = "old";',after:'const title = "new";\nreturn title;'}]});
  const split=proposal.indexOf('\\n')+1;
  pane.add(proposal.slice(0,split));
  const preview=pane.render(100,30,false).join('\n');
  assert.match(preview,/Streaming preview/);
  assert.match(preview,/const title = "new";/);
  pane.add(proposal.slice(split)+'\n\n');
  const text=pane.render(100,30,false).join('\n');
  assert.match(text,/Read request   ui.ts\nFind   title/);
  assert.match(text,/Before\nconst title = "old";/);
  assert.match(text,/After\nconst title = "new";\nreturn title;/);
  assert.doesNotMatch(text,/Streaming preview|"edits"|\\n/);
  assert.match(pane.render(100,30,true).join('\n'),/\x1b\[95mconst/);
  pane.add('{"report":"\\u26');
  assert.match(pane.render(100,30,false).join('\n'),/Streaming preview/);
  pane.add('03","verdict":"PASS"}');
  assert.match(pane.render(100,30,false).join('\n'),/Review   PASS\n\u2603/);
});

test('multiline tasks, invalid data and adjacent responses remain distinct',async()=>{
  const {responsePane}=await import('./qwen-dashboard.mjs');
  const pane=responsePane();
  const queue={tasks:[{title:'Test edits',criteria:['AC1'],files:['App.tsx'],tests:['App.test.tsx'],dependsOn:[1],done:'Tests pass'}]};
  for(const char of JSON.stringify(queue,null,2)) pane.add(char);
  pane.add('\n\n{broken}\n\n{"verdict":"FIX","report":"Check \\u001b[2J"}\n');
  const text=pane.render(100,35,false).join('\n');
  assert.match(text,/T01   Test edits/);
  assert.match(text,/Test   App.test.tsx/);
  assert.match(text,/Depends on   1/);
  assert.match(text,/Done when   Tests pass/);
  assert.match(text,/\{broken\}/);
  assert.match(text,/Review   FIX/);
  assert.doesNotMatch(text,/\x1b/);
});
