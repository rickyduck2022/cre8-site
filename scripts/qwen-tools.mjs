import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { git, pnpm } from './qwen-workspace.mjs';
import { acquire, put } from './qwen-checkpoints.mjs';
import { config, budget } from './qwen-context.mjs';
import { headerCard, resultCard } from './qwen-display.mjs';

export function repeated(text) {
  if(text.length<800) return false;
  const tail=text.slice(-2000);
  for(let size=12;size<=250;size++){
    const sample=tail.slice(-size);
    if (sample.trim().length>6 && tail.endsWith(sample.repeat(Math.max(5,Math.ceil(700/size))))) return true;
  }
  return false;
}

export async function tools({command,root,checkModel,generate,settings,preview}) {
  const models=[...new Set([settings.planner,settings.coder,settings.reviewer])];
  if(preview) return console.log(command+' | '+models.join(', '));
  const runs=join(root,'tasks','runs');
  if(command==='doctor') {
    console.log(headerCard({name:'SETUP CHECK',title:'Is everything ready to run?',status:'running',stage:'doctor'}));
    const issues=[];
    const report=(label,ok,detail)=>{
      console.log((ok?'✓ Pass':'✗ Needs attention')+' | '+label+' | '+detail);
      if(!ok) issues.push(label);
    };
    report('Node',process.versions.node.startsWith('22.'),process.version);
    report('Git',true,git(root,'--version').trim());
    const version=pnpm(root,['--version']);
    report('pnpm',version.exit===0&&version.output.split(/\r?\n/).includes('9.15.4'),version.output.slice(-160));
    for (const path of ['AGENTS.md','pnpm-lock.yaml','tasks/prompts/06-lessons.md'])
      report(path,existsSync(join(root,path)),path);
    for (const key of Object.keys(config.budgets)) budget(key);
    for(const model of models) {
      try { await checkModel(model); report('Ollama',true,model); }
      catch(error) { report(model,false,error.message); }
    }
    if (issues.length) throw new Error('Check prerequisites: '+issues.join(', '));
    console.log(resultCard({title:'All checks passed. You are ready to run a story.',
      next:'node scripts\\qwen.mjs run <STORY>'}));
    return;
  }
  const release=acquire(runs);
  try {
    const results=[];
    for (const model of models) {
      await checkModel(model);
      for (const phase of ['initial','warm']) {
        const start=Date.now();
        let timings;
        await generate({model,stage:'benchmark',context:config.context,limit:budget('benchmark').output,
          system:'Output code only, at most 50 tokens.',prompt:'Write one TypeScript function to return nonempty trimmed strings from string[].',
          metrics:m=>{timings=m;}});
        const sample={model,phase,elapsedMs:Date.now()-start,...timings};
        console.log('Speed test | '+model+' | '+(phase==='initial'?'first run (cold)':'second run (warm)')+
          ' | took '+(sample.elapsedMs/1000).toFixed(1)+'s'+(sample.tokSec!=null?' | about '+sample.tokSec+' tokens per second':''));
        results.push(sample);
        put(join(runs,'benchmark.json'),results);
      }
    }
    const warm=results.filter(r=>r.phase==='warm'&&Number.isFinite(r.tokSec)).sort((a,b)=>b.tokSec-a.tokSec);
    if (warm.length>1) console.log('Fastest warm model: '+warm[0].model+' at about '+warm[0].tokSec+
      ' tokens per second. For routine work, prefer it when quality allows. Full results saved in tasks/runs/benchmark.json.');
  } finally { release(); }
}
