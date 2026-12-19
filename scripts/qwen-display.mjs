import { stripVTControlCharacters } from 'node:util';

const plain = value => stripVTControlCharacters(String(value??'')).replace(/[\p{Cc}\p{Cf}]/gu,' ');
const cells = c => /\p{Mark}/u.test(c) ? 0 :
  /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\uff01-\uff60\p{Emoji_Presentation}]/u.test(c) ? 2 : 1;
const widthOf = s => Array.from(s).reduce((n,c)=>n+cells(c),0);
export function wrapCells(text,width) {
  let line='', size=0;
  const lines=[];
  for (const c of text) {
    const n=cells(c);
    if(size+n>width) {lines.push(line); line=''; size=0;}
    if(n<=width) {line+=c; size+=n;}
  }
  lines.push(line);
  return lines;
}
const clip=(value,width)=>{
  const s=plain(value);
  if(width<=0) return '';
  if(widthOf(s)<=width) return s;
  return width===1?'…':wrapCells(s,width-1)[0]+'…';
};
const clock = ms => {
  const sec=Math.max(0,Math.floor(ms/1000));
  const pad=n=>String(n).padStart(2,'0');
  return (sec>=3600?Math.floor(sec/3600)+':':'')+pad(Math.floor(sec/60)%60)+':'+pad(sec%60);
};
const num=n=>Number(n).toLocaleString('en-US');
const paint=(code,s)=>'\x1b['+code+'m'+s+'\x1b[0m';
const colors={teal:'38;5;80',white:'1;97',muted:'38;5;246',gold:'38;5;221',blue:'38;5;111',red:'38;5;210'};

// Plain-language labels, shared by every command so a non-technical reader
// sees the same words for the same step everywhere.
const STAGES={preflight:'Getting ready',plan:'Planning the work',split:'Breaking into tasks',
  queue:'Tasks ready',task:'Working on a task',implement:'Writing changes',verify:'Checking the work',
  review:'Reviewing the work',fix:'Fixing issues',integration:'Final checks',accepted:'Task done',
  approval:'Ready for your review',learn:'Saving lessons',benchmark:'Testing speed',doctor:'Checking setup'};
export function stageLabel(stage) {
  if (!stage) return '';
  const key=String(stage).toLowerCase();
  return STAGES[key]||String(stage).replace(/^\w/,c=>c.toUpperCase());
}
const STATUSES={running:'IN PROGRESS',blocked:'NEEDS ATTENTION',interrupted:'STOPPED',
  planned:'PLAN READY','awaiting human review':'REVIEW READY',finished:'DONE',idle:'WAITING'};
export function statusLabel(status) {
  if (!status) return '';
  return STATUSES[String(status).toLowerCase()]||String(status).toUpperCase();
}
// What happened, why it matters, and the exact next step, per failure kind
// from classify() in qwen-checkpoints.mjs.
const ERRORS={
  ENVIRONMENT:{title:'Verification setup failed',next:'Check Node 22, pnpm 9.15.4 and the offline cache. Rerun preflight.'},
  SOURCE:{title:'Story source unavailable',next:'Check linked paths and pinned excerpts in the story, then rerun preflight.'},
  TASK_QUEUE:{title:'The task list could not be built',next:'Check the task or acceptance IDs named above. Use --feedback to correct the plan if the saved queue is incomplete.'},
  INTERRUPTED:{title:'Stopped before finishing',next:'Run resume to carry on from the last saved point.'},
  CONTEXT:{title:'Too much reading for one step',next:'Narrow the story, or split it into smaller tasks, then run resume.'},
  PERMISSION:{title:'A file could not be read or written',next:'Check file permissions, then run resume.'},
  OUTPUT_LIMIT:{title:'The reply ran out of room',next:'Narrow the story scope, then run resume.'},
  REPETITION:{title:'The model started repeating itself',next:'Run resume to try that step again.'},
  CONNECTION:{title:'The local model could not be reached',next:'Start Ollama, then run resume.'},
  STALE_SOURCE:{title:'Files changed while working',next:'Run resume so the work is checked against the new files.'},
  PATCH:{title:'A change could not be applied cleanly',next:'Run resume to try that step again.'},
  FORMAT:{title:'The model reply was not in the expected shape',next:'Run resume to try that step again.'},
  VERIFICATION:{title:'Checks did not pass',next:'Open the saved test report, fix the cause, then run resume.'},
  BLOCKED:{title:'Work stopped and needs a person',next:'Read the detail below, then run resume when ready.'}};
export function errorAdvice(code) {
  return ERRORS[code]||ERRORS.BLOCKED;
}
export function describeError(code,detail='') {
  const {title,next}=errorAdvice(code);
  return {title,next,detail:String(detail||'').slice(0,450)};
}

const mark={ok:'✓',warn:'!',bad:'✗',info:'•',next:'→'};
export function card({title='',ok=null,lines=[],next='',width=80,color=false}={}) {
  const w=Math.max(20,width||80);
  const rule='─'.repeat(Math.min(w,72));
  const tone=ok===false?'red':ok===true?'teal':'blue';
  const symbol=ok===false?mark.bad:ok===true?mark.ok:mark.info;
  const head=(symbol+' '+title).trim();
  // Body lines wrap instead of clipping: a saved file path must stay readable.
  const body=[...lines.filter(Boolean),...(next?[mark.next+' Next: '+next]:[])]
    .flatMap(line=>wrapCells(line,w-2).map(part=>'  '+part));
  const out=[color?paint(colors[tone],rule):rule,
    color?paint(colors[tone],clip(head,w)):clip(head,w),...body];
  return out.join('\n');
}
export function resultCard(options={}) { return card({...options,ok:options.ok??true}); }
export function errorCard(code,detail='',options={}) {
  const {title,next}=describeError(code,detail);
  return card({title,ok:false,lines:detail?[detail]:[],next,...options});
}
// One roadmap for the whole pipeline. Internal stages fold into these steps:
// fixes are part of Writing, task bookkeeping is part of Tasks.
const ROADMAP=[['plan','Plan'],['split','Tasks'],['implement','Write'],['verify','Check'],['review','Review'],['integration','Final checks'],['approval','Done']];
const ROADMAP_INDEX={preflight:0,plan:0,split:1,queue:1,task:2,implement:2,fix:2,verify:3,review:4,accepted:4,integration:5,learn:6,approval:6};
export function stepper(stage) {
  const current=ROADMAP_INDEX[String(stage||'').toLowerCase()]??0;
  return ROADMAP.map(([,label],i)=> (i<current?'✓ ':i===current?'● ':'○ ')+label).join('  →  ');
}
export function roadmap() {
  return 'Steps: '+ROADMAP.map(([,label])=>label).join('  →  ');
}

export function headerCard({name='',title='',goal='',status='',stage='',width=80,color=false}={}) {
  const w=Math.max(20,width||80);
  const badge=statusLabel(status);
  const top='QWEN'+(name?'  /  '+name:'')+(badge?'   '+badge:'');
  return [color?paint(colors.teal,clip(top,w)):clip(top,w),
    ...(title?[color?paint(colors.white,clip(title,w)):clip(title,w)]:[]),
    ...(goal&&goal!==title?[color?paint(colors.muted,clip(goal,w)):clip(goal,w)]:[]),
    ...(stage?['Now: '+stageLabel(stage)]:[])].join('\n');
}

export function layout({state,data,server='',hardware='',now=Date.now(),width=80,height=24,color=false,compact=false,paused=false,keys=false,offset=0}) {
  width=Math.max(1,width);
  const ink=(key,s)=>color?paint(colors[key]||key,s):s;
  const lines=[];
  const row=(s,key='white')=>lines.push(ink(key,clip(s,width)));
  function meter(label,percent,detail,key) {
    const p=Math.min(100,Math.max(0,percent));
    const value=Math.round(percent)+'%';
    const size=Math.min(34,width-label.length-value.length-detail.length-7);
    if(size<5) return row(label+' '+value+'  '+detail,key);
    const used=Math.floor(size*p/100);
    lines.push(ink('muted',label)+'  '+ink(key,'━'.repeat(used))+ink('muted','─'.repeat(size-used))+
      '  '+ink('white',value)+'  '+ink(key,detail));
  }
  const pair=(a,b,key='white',accent='teal')=>{
    const right=clip(b,Math.max(0,width-8));
    const left=clip(a,width-widthOf(right)-1);
    return ink(key,left)+' '.repeat(Math.max(0,width-widthOf(right)-widthOf(left)))+ink(accent,right);
  };
  const standalone=data&&!data.pipeline&&(!data.ended||now-data.finished<30000);
  if(standalone) state=null;
  else if(state && (data?.started<state.started || !data?.pipeline)) data=null;
  const [title,goal]=data?.story?.split('\n')||[];
  const story=state?.story||{title,goal:goal?.replace(/^Goal \| /,'')};
  const status=state?.status||(data&&!data.ended?'running':data?.done?'finished':'idle');
  const running=status==='running';
  const issue=['blocked','interrupted'].includes(status);
  const start=state?.started??data?.started;
  const end=running?now:Date.parse(state?.updated)||data?.finished||now;
  const elapsed=start?clock(end-start):'--:--';
  const badge=statusLabel(status);
  const stage=stageLabel(state?.stage||data?.stage||'');
  const name=story.name||data?.model||'LOCAL';
  const short=compact||height<17;
  const narrow=width<64;
  const right=badge+'  '+elapsed;
  lines.push(pair(' QWEN   /   '+name,right+' ','1;38;5;80',issue?'red':running?'teal':'gold'));
  if(!short&&story.title) {
    row(story.title.replace(/^SCRUM-\d+\s+\w+\s+[—-]\s+/,''));
    if(story.goal&&story.goal!==story.title){
      let rest=plain(story.goal);
      if(height>=22&&widthOf(rest)>width){
        const first=wrapCells(rest,width)[0];
        const split=first.lastIndexOf(' ');
        const size=split>width/2?split:first.length;
        row(rest.slice(0,size),'muted');
        rest=rest.slice(size).trimStart();
      }
      row(rest,'muted');
    }
  }
  const done=state?.completed?.length||0, total=state?.total||0;
  const remaining=Math.max(0,total-done);
  const eta=running&&done&&remaining&&state.taskMs?'  ETA ~'+clock(state.taskMs/done*remaining):'';
  const pct=total?Math.floor(done*100/total):null;
  const label=total?done+'/'+total+' tasks  '+pct+'%':'Tasks pending';
  const step=stage+(!narrow?eta:'')+(state?.retry?'  trying again ('+state.retry+')':'');
  const barSize=Math.min(32,width-label.length-step.length-5);
  if(total&&barSize>=6){
    const filled=Math.min(barSize,Math.floor(pct*barSize/100));
    lines.push(ink('teal','━'.repeat(filled))+ink('muted','─'.repeat(barSize-filled))+
      '  '+pairInSpace(width-barSize-2,label,step));
  } else if(state||stage) lines.push(pair(label,step));
  function pairInSpace(space,left,right){
    return ink('white',left)+' '.repeat(Math.max(1,space-left.length-right.length))+ink('blue',right);
  }
  if(state?.current) row(state.current.replace(' | ','   '),'blue');
  if(issue&&state.error) row(state.error,'red');
  if(issue||status==='planned') {
    const action=/pnpm|node version/i.test(state?.error||'')?'doctor':'resume '+name;
    row('Next step   node scripts\\qwen.mjs '+action,'gold');
  }
  if(status==='awaiting human review'&&!short) row('Your review   '+state.dir+'\\final.patch','gold');
  const active=running&&data&&!data.ended;
  const phase=active?(data.first?'Writing reply':'Reading your story'):(data?.done?'Last request finished':running?'Working':'Waiting');
  let serverStep=server.split('\n').find(l=>/^Task \d+ \|/.test(l))?.replace(/^Task \d+ \| /,'')||'';
  if(active&&!data.first&&!/^(Reading|Starting)/.test(serverStep)) serverStep='';
  if(active&&data.first&&!serverStep.startsWith('Generating')) serverStep='';
  if(data && (!short||active)){
    const age=data.last&&active?Math.floor((now-data.last)/1000):0;
    const duration=clock((active?now:data.finished||data.last||data.started)-data.started);
    const phaseLabel=phase+'  '+duration+(age>4?'  '+age+'s quiet':'');
    lines.push(pair(data.model,phaseLabel,'blue',age>15?'gold':'teal'));
    const tokens=data.output??data.chunks??0;
    const speed=data.speed??(data.first?tokens*1000/Math.max(1000,data.last-data.first):0);
    const observed=serverStep.match(/([\d,]+) (?:input )?tokens/)?.[1];
    const input=data.input!=null?num(data.input):observed||('~'+num(data.estimated||0));
    const rate=speed?(data.speed==null?'~':'')+speed.toFixed(1)+' tok/s':'';
    const output=(data.output==null?'~':'')+num(tokens)+'/'+num(data.limit);
    const prompt=serverStep.match(/^Reading (\d+)%/);
    if(!short) lines.push(pair('Input '+input+(data.context?'   Context '+num(data.context):'')+
      (data.load!=null?'   Load '+data.load.toFixed(1)+'s':''),rate,'muted','teal'));
    if(active&&!data.first&&prompt) meter('Prompt',Number(prompt[1]),serverStep.split(' | ').slice(1).join('  ').replace('Input ETA','ETA'),'blue');
    else if(active&&!data.first&&serverStep) row(serverStep,'gold');
    else if(data.limit && (tokens||data.first)) meter('Budget',100*tokens/data.limit,
      output+(short&&rate?'  '+rate:' tokens'),tokens/data.limit>=0.85?'gold':'teal');
  }
  const foot=[];
  if(hardware&&height>=10) {
    const hw=hardware.replace('CPU temp','Temp').replace('CPU fan','Fan').replaceAll(' | ','   ');
    if(widthOf(hw)>width&&height>=15){
      const [cpu,ram,temp,fan]=hw.split('   ');
      foot.push(pair(cpu,ram||'','muted','muted'),pair(temp||'',fan||'','muted','muted'));
    } else foot.push(ink('muted',clip(hw,width)));
  }
  if(height>=6) foot.push(ink('muted',clip(keys?
    (narrow?'Space pause   ↑↓ scroll   C view   Q quit':
      'Space '+(paused?'follow':'pause')+'    ↑↓ scroll    End latest    C '+(compact?'expand':'compact')+'    Q quit'):'Ctrl+C closes monitor',width)));
  const divider=paused?' PAUSED '+(offset?' ↑'+offset:'')+' ':' REPLY SO FAR ';
  const hint=paused?'':active&&data.first?' LIVE ':running?' WORKING ':'';
  const separator=divider+'─'.repeat(Math.max(0,width-divider.length-hint.length))+hint;
  const top=lines.slice(0,Math.max(0,height-foot.length-4));
  top.push(ink(paused?'gold':'teal',clip(separator,width)));
  return {top,foot,available:Math.max(0,height-top.length-foot.length),
    empty:issue?'This run stopped. See the message above for what to do next.':active?'Waiting for the reply…':running?'Waiting for the next step…':'Waiting for work to start. Run a Qwen command in another window.'};
}
