import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { lessons } from './qwen-lessons.mjs';

export const config = JSON.parse(readFileSync(new URL('./qwen-config.json',import.meta.url)));
export const estimate = s => Math.ceil(Buffer.byteLength(s,'utf8')/3);
export function budget(stage,settings=config) {
  const [input,output] = settings.budgets[stage];
  if (![input,output,settings.context,settings.reserve].every(i=>Number.isSafeInteger(i)&&i>0) ||
      input+Math.ceil(output*1.5)+settings.reserve>settings.context) throw new Error('Invalid context budget for '+stage);
  return {input,output};
}
export function fit(stage,system,format,required,optional=[]) {
  const {input} = budget(stage);
  const overhead = estimate(system+JSON.stringify(format??{}))+100;
  let text = required.filter(Boolean).join('\n');
  if (estimate(text)+overhead>input) throw new Error('Required '+stage+' context exceeds budget. Split this task or shorten its evidence.');
  for (const part of optional.filter(Boolean)) {
    if (estimate(text+'\n'+part)+overhead<=input) text+='\n'+part;
  }
  return text;
}

const clean = t => t.replace(/<!--[\s\S]*?-->/g,'').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1')
  .replace(/[*#_>\x60\x00-\x1f]+/g,' ').replace(/\s+/g,' ').trim();
export function synopsis(name,story) {
  const title = clean(story.match(/^# (.+)$/m)?.[1]??name).slice(0,150);
  const parts = story.split(/\r?\n\s*\r?\n/).map(clean);
  const goal = parts.find(p=>/^As an? /i.test(p)) || parts.find(p=>p!==title&&p.length>40) || title;
  return {name,title,goal:goal.length>300?goal.slice(0,297)+'...':goal};
}
export const banner = ({name,title,goal}) => name+' | '+title+(goal===title?'':'\nGoal | '+goal);
export function storyInfo(root,name,story,paths) {
  const files = [...new Set([...story.matchAll(/(?:\.\.\/|qwen-source: |\x60)((?:apps\/web\/src|packages\/(?:ui|tokens)\/src|docs)\/[\w./-]+)/g)]
    .map(m=>m[1]).filter(p=>paths.includes(p)))];
  const pins = [...story.matchAll(/^<!-- qwen-source: (\S+) (.+) -->\r?$/gm)].map(([,file,find])=>({file,find}));
  const stripped = story.replace(/^<!-- qwen-source: .* -->\r?$/gm,'').trim();
  const criteria = [...new Set(stripped.match(/\bAC\d+\b/g)??[])];
  const rules = readFileSync(join(root,'AGENTS.md'),'utf8').trim();
  return { ...synopsis(name,story), files, pins, criteria, story:stripped, rules, notes:lessons(root,name,story) };
}

// Fail in seconds, before any model tokens are spent, on story problems a
// person can fix. Missing acceptance IDs only warn: unnumbered criteria are
// still usable in the task queue.
export function lintStory(info,isTest) {
  const issues=[];
  if (!info.files.length) issues.push('Link the story to tracked source or docs files.');
  const code=info.files.some(f=>!f.startsWith('docs/'));
  if (code && !info.files.some(isTest)) issues.push('Link a tracked packages/ui/src test for verification.');
  for (const pin of info.pins) {
    if (!info.files.includes(pin.file)) issues.push('Pinned source is not a linked tracked file: '+pin.file);
    if (!pin.find?.trim()) issues.push('Pinned source needs a search text: '+pin.file);
  }
  if (issues.length) throw new Error('Story check failed:\n- '+issues.join('\n- '));
  const warnings=[];
  if (!info.criteria.length) warnings.push('No AC acceptance IDs found. The plan will use short task descriptions instead.');
  return warnings;
}

const str={type:'string'};
const list=items=>({type:'array',items});
export const object=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
export const schema=object({tasks:list(object({title:str,criteria:list(str),files:list(str),tests:list(str),
  dependsOn:list({type:'integer'}),done:str}))});

// Recover omitted metadata from the story before applying the strict manifest checks.
// Never turn a proposed path or shell command into a newly permitted test.
export function prepareQueue(raw,info,isTest) {
  const queueError=message=>{throw new Error('Task queue: '+message);};
  if (!Array.isArray(raw?.tasks)||!raw.tasks.length||raw.tasks.length>16)
    queueError('expected 1-16 tasks.');
  const tasks=[], manual=[], mapped=new Map();
  const linked=info.files.filter(isTest);
  for(const [i,original] of raw.tasks.entries()) {
    const n=i+1;
    const fail=why=>queueError('task '+n+' '+why);
    if(!original||![original.files,original.tests,original.criteria,original.dependsOn].every(Array.isArray))
      fail('requires files, tests, criteria and dependsOn arrays.');
    const t=structuredClone(original);
    if(!t.dependsOn.every(d=>Number.isInteger(d)&&d>0&&d<n)) fail('must depend only on earlier tasks.');
    if(!t.criteria.length||!t.criteria.every(c=>typeof c==='string'&&c.trim()&&c.length<=200))
      fail('needs nonempty acceptance criteria of at most 200 characters each.');
    if(typeof t.title!=='string'||!t.title.trim()||t.title.length>500) fail('needs a valid title.');
    if(t.done==null||typeof t.done==='string'&&!t.done.trim()) t.done=t.criteria.join(' / ').slice(0,500);
    if(typeof t.done!=='string'||t.done.length>500) fail('has an invalid completion condition.');
    const paths=[...t.files,...t.tests];
    const api=info.story?.includes('apps/api/') &&
      (paths.length ? paths.every(p=>typeof p==='string'&&/^apps\/api\/(src|test)\/[\w./-]+$/.test(p)&&!p.includes('..')&&info.story.includes(p))
                    : /\bAPI\b/i.test(t.title+' '+t.done));
    if(api) {
      manual.push({title:t.title,criteria:t.criteria,done:t.done});
      continue;
    }
    if(t.dependsOn.some(d=>!mapped.has(d))) fail('depends on a manual check. Resolve it before automation.');
    if(!t.files.length) fail('has no linked source files.');
    for(const file of paths) if(!info.files.includes(file)) fail('references an unlinked path: '+file);
    if(!t.tests.every(isTest)) fail('contains an unsupported test path.');
    t.dependsOn=[...new Set(t.dependsOn.map(d=>mapped.get(d)))];
    const code=t.files.some(f=>!f.startsWith('docs/'));
    const missing=code&&!t.tests.length;
    if(missing) {
      const own=t.files.filter(isTest);
      t.tests=own.length?own:[...linked];
      if(!t.tests.length||t.tests.length>6) fail('needs 1-6 focused test paths from the linked UI tests.');
    }
    // A dependent assertion change must land before we run the new behaviour.
    const parent=tasks.at(-1);
    if(parent?.inferred && t.files.every(isTest) && t.dependsOn.length===1 &&
       t.dependsOn[0]===tasks.length && t.files.every(f=>parent.tests.includes(f)) &&
       new Set([...parent.files,...t.files]).size<=6) {
      parent.files=[...new Set([...parent.files,...t.files])];
      parent.criteria=[...new Set([...parent.criteria,...t.criteria])];
      parent.done+=' / '+t.done;
      if(parent.done.length>500) parent.done='Meet all listed acceptance criteria and pass the linked focused tests.';
    } else tasks.push({...t,inferred:missing});
    mapped.set(n,tasks.length);
  }
  if(!tasks.length) queueError('all work requires manual verification.');
  const criteria=info.criteria.filter(id=>!manual.some(item=>item.criteria.some(c=>c===id||c.startsWith(id+':'))));
  return {tasks:manifest({tasks},{...info,criteria},isTest),manual};
}
export function manifest(raw,info,isTest) {
  if (!Array.isArray(raw?.tasks)||!raw.tasks.length||raw.tasks.length>16) throw new Error('Expected 1-16 tasks.');
  const tasks = raw.tasks.map((t,i)=>{
    if (![t.title,t.done].every(s=>typeof s==='string'&&s.trim()&&s.length<=500) ||
        ![t.criteria,t.files,t.tests,t.dependsOn].every(Array.isArray) ||
        !t.criteria.length || !t.criteria.every(c=>typeof c==='string'&&c.trim()&&c.length<=200) ||
        !t.files.length || t.files.length>6 || t.tests.length>6 ||
        ![...t.files,...t.tests].every(f=>info.files.includes(f)) ||
        !t.tests.every(isTest) || (!t.tests.length && t.files.some(f=>!f.startsWith('docs/'))) ||
        !t.dependsOn.every(n=>Number.isInteger(n)&&n>0&&n<=i))
      throw new Error('Invalid task '+(i+1)+'. Use linked files, focused tests and earlier dependencies.');
    return {id:'T'+String(i+1).padStart(2,'0'),title:t.title,criteria:t.criteria,files:[...new Set(t.files)],
      tests:[...new Set(t.tests)],dependsOn:t.dependsOn,done:t.done,budget:budget('implement')};
  });
  if (info.criteria.some(ac=>!tasks.some(t=>t.criteria.includes(ac)))) throw new Error('Missing acceptance ID in decomposition.');
  return tasks;
}
