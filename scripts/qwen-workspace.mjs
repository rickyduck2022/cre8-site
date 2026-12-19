import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { stripVTControlCharacters } from 'node:util';

export const hash = value => createHash('sha256').update(value).digest('hex');
export const git = (cwd,...args) => execFileSync('git',args,{cwd,encoding:'utf8',stdio:'pipe',maxBuffer:32*1024*1024});
const scoped = ['apps/web/src','packages/ui/src','packages/tokens/src','docs'];
const diff = ['diff','--no-color','--no-ext-diff','--no-textconv','--binary'];
export function baseline(root,files=scoped) {
  if (!files.length) throw new Error("Missing linked files.");
  const untracked = git(root,'ls-files','--others','--exclude-standard','--',...scoped).trim();
  const excluded=untracked ? untracked.split(/\r?\n/).length : 0;
  const head = git(root,'rev-parse','HEAD').trim();
  const overlay = git(root,...diff,'HEAD','--',...files);
  if (/^(?:new|deleted) file mode|^rename (?:from|to) |^GIT binary patch/m.test(overlay))
    throw new Error('Isolate added, removed, renamed or binary source changes before running.');
  return { head, overlay, excluded, id:hash(head+overlay) };
}

export function apply(root,patch,reverse=false) {
  if (!patch) return;
  execFileSync('git',['apply','--whitespace=nowarn',...(reverse?['--reverse']:[]),'-'],
    {cwd:root,input:patch,stdio:'pipe'});
}
export function delta(root) {
  return git(root,...diff,'--',...scoped);
}
export function assertScope(root, files) {
  const actual = git(root,'diff','--name-only','-z','--').split('\0').filter(Boolean);
  if (actual.some(file => !files.includes(file))) throw new Error('Unexpected tracked change in isolated workspace.');
  git(root,'diff','--check','--',...scoped);
}
// Windows deletion of a pnpm install inside the worktree can exceed the
// legacy path limit, so git's own remove fails with "Filename too long".
// The extended-length prefix bypasses that limit. Cleanup must never throw:
// a tidy-up failure must not replace the run's real result or error.
const longPath = path => process.platform==='win32' && /^[a-zA-Z]:\\/.test(path) ? '\\\\?\\'+path : path;
export function cleanupWorktree(root, temp, cwd, attached) {
  let removed = !attached;
  if (attached) {
    try { git(root,'worktree','remove','--force',cwd); removed = true; }
    catch { /* Fall through to the long-path delete below. */ }
  }
  if (!removed || cwd) {
    try { rmSync(longPath(cwd),{recursive:true,force:true,maxRetries:5,retryDelay:200}); } catch {}
    if (attached&&!removed) try { git(root,'worktree','remove','--force',cwd); } catch {}
    try { rmSync(longPath(temp),{recursive:true,force:true,maxRetries:5,retryDelay:200}); } catch {}
  }
  try { rmSync(longPath(temp),{recursive:true,force:true}); }
  catch { console.error('Note: the temporary working copy could not be fully deleted. You can delete it by hand: '+temp); }
}

export async function isolated(root, base, fn) {
  const temp = mkdtempSync(join(tmpdir(),'qwen-work-'));
  const cwd = join(temp,'tree');
  let attached = false;
  try {
    try {
      git(root,'worktree','add','--quiet','--detach',cwd,base.head);
      attached = true;
    } catch (error) {
      if (!/worktrees.*(?:permission denied|access is denied)/i.test(String(error.stderr))) throw error;
      console.error('Worktree metadata is read-only. Using a disposable local clone.');
      // Read the original object database through a temporary alternate.
      // No source refs, worktree metadata or remotes are modified.
      const objects=git(root,'rev-parse','--path-format=absolute','--git-path','objects').trim();
      git(root,'init','--quiet',cwd);
      writeFileSync(join(cwd,'.git','objects','info','alternates'),objects+'\n');
      git(cwd,'checkout','--quiet','--detach',base.head);
    }
    // Record starting edits in the detached index so final diffs exclude them.
    if (base.overlay) execFileSync('git',['apply','--index','--whitespace=nowarn','-'],
      {cwd,input:base.overlay,stdio:'pipe'});
    return await fn(cwd);
  } finally {
    cleanupWorktree(root,temp,cwd,attached);
  }
}

export const isTest = path => /^packages\/ui\/src\/(?:[\w.-]+\/)*[\w.-]+\.test\.(?:tsx?|mjs)$/.test(path) && !path.includes('..');
export function commands(files, tests) {
  if (!files.length || files.every(f=>f.startsWith('docs/'))) return [];
  if (!tests.length || !tests.every(isTest)) throw new Error('A tracked, focused UI test is required for code changes.');
  const build = files.some(f=>f.startsWith('packages/')) ? ['tokens','ui','web','admin'] : ['web'];
  return [...build.map(p=>['--filter','@craft/'+p,'build']),
    ['--filter','@craft/ui','exec','vitest','run',...tests.map(f=>f.slice(12).replaceAll('/','\\'))]];
}

export function timeoutMs(name, fallback) {
  const ms=Number(process.env[name]??fallback);
  if (!Number.isInteger(ms)||ms<1||ms>2147483647) throw new Error('Invalid timeout in '+name);
  return ms;
}

export function pnpm(cwd,args) {
  if (!args.every(a=>/^[\w@./\\-]+$/.test(a))) throw new Error('Unsafe command argument.');
  const windows = process.platform === 'win32';
  const result = spawnSync(windows?'cmd.exe':'pnpm',windows?['/d','/s','/c','pnpm.cmd '+args.join(' ')]:args,
    {cwd,encoding:'utf8',timeout:timeoutMs('QWEN_CHECK_TIMEOUT_MS',600000),maxBuffer:4*1024*1024,windowsHide:true,
      env:{...process.env,CI:'true',COREPACK_ENABLE_NETWORK:'0',pnpm_config_verify_deps_before_run:'false',
        npm_config_offline:'true',pnpm_config_offline:'true'}});
  // Strip terminal colour codes: saved check output must stay readable in
  // reports, cards and plain files, not arrive as escape sequences.
  const output = stripVTControlCharacters([result.stdout,result.stderr,result.error?.message].filter(Boolean).join('\n'))
    .replace(/(?:\w+:\/\/\S+|[^\n]*(?:secret|password|token=|database_url|authorization:)[^\n]*)/gi,'[redacted]').slice(-3500);
  return {command:'pnpm.cmd '+args.join(' '),exit:result.status,output,timedOut:result.error?.code==='ETIMEDOUT'};
}

export function verifier(cwd,run=pnpm,installed=false) {
  const passed = new Map();
  return (files,tests,evidence,force=false)=>{
    const steps = commands(files,tests);
    const key = hash(delta(cwd)+JSON.stringify(steps));
    const report = {ok:true,steps:[]};
    if (!steps.length) {
      report.steps.push({command:'git diff --check',exit:0,output:git(cwd,'diff','--check')});
    } else if (passed.has(key) && !force) {
      report.reused = true;
      report.steps=passed.get(key);
    } else {
      if (!installed) steps.unshift(['--version'],['install','--offline','--frozen-lockfile','--ignore-scripts']);
      console.error('Checking in a safe copy: '+steps.length+' checks (setup, builds and focused tests). Full detail is saved with the run.');
      for (const args of steps) {
        const result = run(cwd,args);
        report.steps.push(result);
        const version = args[0]==='--version';
        if (result.exit!==0 || (version && !result.output.split(/\r?\n/).includes('9.15.4'))) {
          report.ok=false;
          report.environment = !installed || result.exit===null;
          break;
        }
        if (args[0]==='install') installed=true;
      }
      console.error(report.ok ? '  ✓ Checks passed ('+report.steps.length+' checks).'
        : '  ✗ A check failed: '+(report.steps.at(-1)?.command||'check')+'. The saved report has the detail.');
      if (report.ok) passed.set(key,report.steps);
    }
    writeFileSync(evidence,JSON.stringify(report,null,2));
    return report;
  };
}
