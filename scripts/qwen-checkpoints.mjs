import { existsSync, readFileSync, writeFileSync, renameSync, mkdirSync, appendFileSync, unlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { hash } from './qwen-workspace.mjs';
import { banner, budget, config, estimate, fit } from './qwen-context.mjs';
import { stageLabel, statusLabel, stepper } from './qwen-display.mjs';

export function put(path,data) {
  mkdirSync(dirname(path),{recursive:true});
  const tmp=path+'.'+process.pid+'.tmp';
  writeFileSync(tmp,typeof data==='string'?data:JSON.stringify(data,null,2),{mode:0o600});
  renameSync(tmp,path);
}
export const json=path=>JSON.parse(readFileSync(path,'utf8'));
export function summary(state) {
  const done=state.completed.length;
  const remaining=state.total-done;
  const eta=done && remaining>0 && state.status==='running' ?
    ' | about '+Math.ceil(state.taskMs/done*remaining/60000)+' min left':'';
  const elapsed=state.started ? ' | '+Math.max(0,Math.floor(((state.status==='running'?Date.now():Date.parse(state.updated))-state.started)/1000))+'s so far':'';
  const percent=state.total ? ' ('+Math.floor(100*done/state.total)+'%)' : '';
  return [banner(state.story),
    statusLabel(state.status)+' | '+done+'/'+(state.total||'?')+' tasks done'+percent+' | '+stageLabel(state.stage)+elapsed+eta,
    state.blockedTasks?.length ? 'Blocked | '+state.blockedTasks.map(t=>t.id+' '+t.code).join(', ') : '',
    state.deferred?.length ? 'Deferred | '+state.deferred.join(', ') : '',
    state.recoveries ? 'Recovery attempts | '+state.recoveries : '',
    state.current ? 'Now: '+state.current : '',
    state.status==='running' && state.model && ('Detail: model '+state.model+' | reading about '+state.inputEstimate+
      ' tokens | reply limit '+state.outputLimit+' of '+config.context+' | try '+(1+(state.retry??0))+' of 2'),
    state.error ? 'Problem: '+state.error : '',
    'Saved work | '+state.dir+'  (resume picks up from here)'].filter(Boolean).join('\n');
}
export function current(root,name) {
  const state=latestState(root,name);
  return state?summary(state):name?'No checkpoint for '+name:'';
}
export function latestState(root,name) {
  const runs=join(root,'tasks','runs');
  if (!name && !existsSync(join(runs,'latest.json'))) return null;
  const id=name??json(join(runs,'latest.json')).name;
  if (!/^[\w-][\w.-]*$/.test(id)) throw new Error('Invalid run identifier');
  const path=join(runs,id,'state.json');
  if (!existsSync(path)) return null;
  const state=json(path);
  if (state.status==='running' && Number.isInteger(state.pid)) {
    try { process.kill(state.pid,0); }
    catch (error) { if (error.code==='ESRCH') state.status='interrupted'; }
  }
  return state;
}
export function acquire(runs) {
  mkdirSync(runs,{recursive:true});
  const path=join(runs,'active.lock');
  if (existsSync(path)) {
    const pid=Number(readFileSync(path,'utf8'));
    try { process.kill(pid,0); throw new Error('Another Qwen pipeline is active: '+pid); }
    catch(e) { if(e.code!=='ESRCH') throw e; }
    unlinkSync(path);
  }
  writeFileSync(path,String(process.pid),{flag:'wx'});
  return ()=>unlinkSync(path);
}

export function classify(error) {
  const message=error.message;
  if (/^Verification environment unavailable \||pnpm 9\.15\.4 unavailable/i.test(message)) return 'ENVIRONMENT';
  if (/^Missing or untracked|^Story check failed|^Missing source pin/i.test(message)) return 'SOURCE';
  if (/^Pre-existing failure/i.test(message)) return 'VERIFICATION';
  if (/^Task queue:|^Invalid task |^Missing acceptance ID/.test(message)) return 'TASK_QUEUE';
  if (error.code==='USER_CANCELLED') return 'INTERRUPTED';
  if (error.code==='SHORT_CONTEXT') return 'CONTEXT';
  if (/permission|access denied|EPERM|EACCES/i.test(message)) return 'PERMISSION';
  if (/length limit|output limit/i.test(message)) return 'OUTPUT_LIMIT';
  if (/context|budget/i.test(message)) return 'CONTEXT';
  if (/repetition/i.test(message)) return 'REPETITION';
  if (/offline|ECONN|socket|timeout|ollama http 5|aborted|No complete response/i.test(message)) return 'CONNECTION';
  if (/source changed|file changed during generation|new baseline/i.test(message)) return 'STALE_SOURCE';
  if (/\bpatch\b|anchor|replacement|overlapping|\bedits\b/i.test(message)) return 'PATCH';
  if (/test|build|verification/i.test(message)) return 'VERIFICATION';
  if (/json|empty model response/i.test(message)) return 'FORMAT';
  return 'BLOCKED';
}
export function session({root,info,base,settings,generate,feedback,checkModel,command}) {
  const runs=join(root,'tasks','runs'), home=join(runs,info.name);
  const signature=hash(JSON.stringify([info.story,info.pins,info.rules,info.notes,base.id,settings]));
  const prior=existsSync(join(home,'state.json'))?json(join(home,'state.json')):null;
  if (!prior && ['resume','fix','verify','review'].includes(command)) throw new Error('No checkpoint. Run qwen:run first.');
  if (prior && prior.signature!==signature && ['review','verify','fix'].includes(command))
    throw new Error('Source changed. Use resume to revalidate the pipeline.');
  const directions=feedback??(prior?.signature===signature?prior.feedback:'')??'';
  const dir=join(home,hash(signature+directions).slice(0,20));
  const state={signature,dir,story:{name:info.name,title:info.title,goal:info.goal},feedback:directions,
    base:base.id,status:'running',pid:process.pid,started:Date.now(),stage:'preflight',total:0,completed:[],taskMs:0};
  const record=(stage,props={})=>{
    if(!props.model && props.retry===undefined) delete state.model;
    Object.assign(state,props,{stage,updated:new Date().toISOString()});
    put(join(dir,'state.json'),state);
    put(join(home,'state.json'),state);
    put(join(runs,'latest.json'),{name:info.name});
    const progress='['+state.completed.length+'/'+(state.total||'?')+' tasks] '+stepper(stage)+
      '\n  Now: '+stageLabel(stage)+' | '+(state.current||info.name);
    const colour=!!process.stderr.isTTY&&!('NO_COLOR' in process.env)&&process.env.TERM!=='dumb';
    console.error(stage==='preflight'||state.status!=='running'?summary(state):
      colour?'\x1b[38;5;80m'+progress+'\x1b[0m':progress);
  };
  if(prior && prior.signature!==signature) console.error('Inputs changed. Earlier checkpoints retained separately.');
  record('preflight');
  const log=data=>appendFileSync(join(dir,'history.jsonl'),JSON.stringify({time:new Date().toISOString(),...data})+'\n');
  const checked=new Set();
  async function ask(stage,system,format,required,optional=[],refresh=false,cacheable=()=>true) {
    const model=['plan','split'].includes(stage)?settings.planner:stage==='review'?settings.reviewer:settings.coder;
    const {output}=budget(stage);
    let prompt=fit(stage,system,format,required,optional);
    const scoped=['implement','fix','review'].includes(stage)&&state.fingerprint;
    const key=hash(JSON.stringify([model,stage,system,format,prompt,output,...(scoped?[scoped,settings]:[])]));
    const cache=join(dir,'responses',key+'.json');
    const shared=scoped?join(home,'task-cache',key+'.json'):null;
    for (const path of refresh?[]:[cache,shared].filter(Boolean)) {
      if (!existsSync(path)) continue;
      let cached;
      try { cached=json(path); } catch { continue; }
      if (cached?.value!=null && cached.digest===hash(JSON.stringify(cached.value)) && cacheable(cached.value)) {
        if (path!==cache) put(cache,cached);
        console.error('Reusing the saved '+stageLabel(stage).toLowerCase()+' result. No new model call needed.');
        return cached.value;
      }
    }
    if (command==='verify'||(command==='review' && stage!=='review'))
      throw new Error('Missing saved inference. Resume the story before verification.');
    record(stage,{model,inputEstimate:estimate(system+prompt+JSON.stringify(format??{})),outputLimit:output,retry:0});
    let correction='';
    for(let attempt=0;attempt<2;attempt++) {
      const start=Date.now();
      try {
        if(!checked.has(model)) { await checkModel(model); checked.add(model); }
        const answer=await generate({model,system:system+correction,prompt,format,stage,
          limit:output,context:config.context,metrics:stats=>log({stage,model,...stats})});
        if(!answer?.trim()) throw new Error('Empty model response.');
        const value=format?JSON.parse(answer):answer.trim();
        if(cacheable(value)) {
          const entry={value,digest:hash(JSON.stringify(value))};
          put(cache,entry);
          if(shared) put(shared,entry);
        }
        log({stage,model,ms:Date.now()-start,chars:answer.length,attempt});
        return value;
      } catch(error) {
        const code=classify(error);
        log({stage,model,code,attempt});
        if (attempt) throw error;
        if (code==='CONTEXT') {
          const smaller=fit(stage,system,format,required,optional.slice(0,1));
          if(smaller.length>=prompt.length) throw error;
          prompt=smaller;
        } else if (!['FORMAT','CONNECTION','REPETITION'].includes(code)) throw error;
        if (code==='CONNECTION') await new Promise(resolve=>setTimeout(resolve,1500));
        correction='\nReturn a concise complete response matching the required format. Do not repeat passages.';
        record(stage,{retry:1,recoveries:(state.recoveries||0)+1});
        console.error('That step did not work ('+code+'). Trying once more.');
      }
    }
  }
  return {dir,state,record,log,ask};
}
