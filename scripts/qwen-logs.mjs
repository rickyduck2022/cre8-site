import { constants, closeSync, existsSync, fstatSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, statSync, unlinkSync, writeSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { StringDecoder } from 'node:string_decoder';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { hardwareMonitor, latestPreview, responsePreview } from './qwen-monitor.mjs';
import { statusLabel } from './qwen-display.mjs';

// Read run history back as trends: per story, how far it got, what the models
// cost, and which failure kinds keep recurring.
export function runHistory(root) {
  const runsDir = join(root, 'tasks', 'runs');
  if (!existsSync(runsDir)) return 'No runs yet. Run a story first, then check history.';
  const rows = [];
  let totalCalls = 0, totalIn = 0, totalOut = 0;
  const allProblems = new Map();
  for (const entry of readdirSync(runsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const statePath = join(runsDir, entry.name, 'state.json');
    if (!existsSync(statePath)) continue;
    let state;
    try { state = JSON.parse(readFileSync(statePath, 'utf8')); } catch { continue; }
    const historyPath = state.dir ? join(state.dir, 'history.jsonl') : '';
    const events = historyPath && existsSync(historyPath) ? readFileSync(historyPath, 'utf8')
      .split(/\r?\n/).filter(Boolean).map(line => { try { return JSON.parse(line); } catch { return null; } }).filter(Boolean) : [];
    const calls = events.filter(e => Number.isFinite(e.ms));
    const input = calls.reduce((n, e) => n + (e.input || 0), 0);
    const output = calls.reduce((n, e) => n + (e.output || 0), 0);
    const problems = [...new Set(events.filter(e => e.code).map(e => e.code))];
    for (const code of events.filter(e => e.code).map(e => e.code)) allProblems.set(code, (allProblems.get(code) || 0) + 1);
    totalCalls += calls.length; totalIn += input; totalOut += output;
    rows.push(entry.name + ' | ' + statusLabel(state.status) + ' | ' +
      (state.completed?.length || 0) + '/' + (state.total || '?') + ' tasks | ' + calls.length + ' model calls | ' +
      'reading ' + input + ' | replies ' + output + ' | problems: ' + (problems.join(', ') || 'none') +
      ' | last update ' + (state.updated || 'unknown'));
  }
  if (!rows.length) return 'No runs yet. Run a story first, then check history.';
  const problemLine = allProblems.size ? [...allProblems.entries()].sort((a, b) => b[1] - a[1])
    .map(([code, n]) => code + ' x' + n).join(', ') : 'none';
  return ['Run history | ' + rows.length + ' stories | ' + totalCalls + ' model calls | reading ' + totalIn +
    ' tokens | replies ' + totalOut + ' tokens | problems overall: ' + problemLine, ...rows].join('\n');
}

// Each monitor owns a temporary file. No transcript is created without a listener.
const streamDir = root => join(root, '.cache', 'qwen', 'listeners');
export function responsePublisher(root) {
  const dir = streamDir(root);
  const offsets = new Map();
  let checked = 0, listeners = [];
  return (answer, done = false) => {
    if (!answer) return;
    try {
      if (done || Date.now() - checked >= 250) {
        checked = Date.now();
        listeners = existsSync(dir) ? readdirSync(dir, { withFileTypes:true }).filter(entry =>
          entry.isFile() && /^\d+-[a-f0-9-]{36}\.stream$/.test(entry.name)).map(entry => entry.name).filter(name=>{
            try { process.kill(Number(name.split('-')[0]),0); return true; }
            catch(error) { return error.code!=='ESRCH'; }
          }) : [];
      }
      for (const name of listeners) {
        let fd;
        try {
          const offset = offsets.get(name) ?? 0;
          if (!done && offset === answer.length) continue;
          // Open an existing listener only. Never recreate one after Ctrl+C.
          fd = openSync(join(dir,name), constants.O_WRONLY | constants.O_APPEND);
          const text = answer.slice(offset) + (done ? (answer.endsWith('\n') ? '\n' : '\n\n') : '');
          const bytes = Buffer.from(text);
          for (let i=0; i<bytes.length;) i += writeSync(fd,bytes,i,bytes.length-i);
          offsets.set(name,answer.length);
        } catch { /* A monitor may have closed. */ }
        finally { if (fd !== undefined) closeSync(fd); }
      }
    } catch { /* Monitoring must never interrupt a generation. */ }
  };
}

export function responseListener(root, print = text => process.stdout.write(text)) {
  const dir = streamDir(root);
  mkdirSync(dir, { recursive:true });
  const file = join(dir,process.pid+'-'+randomUUID()+'.stream');
  const fd = openSync(file,'wx+',0o600);
  const decoder = new StringDecoder('utf8');
  const buffer = Buffer.alloc(16384);
  let position=0;
  function poll() {
    let size;
    while ((size=readSync(fd,buffer,0,buffer.length,position))>0) {
      position+=size;
      print(decoder.write(buffer.subarray(0,size)));
    }
  }
  function close() {
    closeSync(fd);
    try { unlinkSync(file); } catch { /* Best effort on exit. */ }
  }
  return {poll,close};
}

export function streamResponses(root) {
  const listener=responseListener(root);
  const timer=setInterval(listener.poll,100);
  process.once('exit',listener.close);
  process.once('SIGINT',()=>{ clearInterval(timer); listener.poll(); });
}

const paths = [process.env.LOCALAPPDATA, join(homedir(), 'AppData', 'Local')]
  .filter(Boolean).map(dir => join(dir, 'Ollama', 'server.log'));
const seconds = value => {
  const n = Math.round(value);
  return n < 60 ? n + 's' : Math.floor(n / 60) + 'm ' + String(n % 60).padStart(2, '0') + 's';
};
const count = n => Number(n).toLocaleString('en-US');

// Only print recognised numeric fields. Logs may also contain private prompts.
function parseLog(text, requireStart = false) {
  let task, total, state = '', lastPost = '', cancelled = false;
  for (const line of text.split(/\r?\n/)) {
    const post = line.match(/^\[GIN\] ([\d/]+ - [\d:]+) \|\s*(\d+) \|\s*([\w.]+)\s*\|.*POST\s+"\/(api\/(?:chat|generate)|v1\/chat\/completions)"/);
    if (post) {
      lastPost = 'Last POST ' + post[1] + ' | /' + post[4] + ' | HTTP ' + post[2] + ' | ' + post[3];
      continue;
    }
    const cancel = line.match(/^srv\s+stop: cancel task, id_task = (\d+)/);
    if (cancel && cancel[1] === task) {
      cancelled = true;
      state = 'Cancelled';
    }
    const slot = line.match(/^slot [^|]+\| task (\d+) \|\s*(.*)$/);
    if (!slot) continue;
    const [, id, event] = slot;
    const start = event.match(/^new prompt, .*task\.n_tokens = (\d+)/);
    if (start) {
      task = id;
      total = Number(start[1]);
      state = 'Starting | ' + count(total) + ' input tokens';
      cancelled = false;
    }
    if ((requireStart && task === undefined) || (task !== undefined && task !== id) || cancelled) continue;
    const input = event.match(/^prompt processing, n_tokens =\s*(\d+), progress = ([\d.]+), t =\s*([\d.]+) s \/ ([\d.]+) tokens per second/);
    const output = event.match(/^n_gen =\s*(\d+), tg =\s*([\d.]+) t\/s/);
    if (input) {
      // Ollama's progress includes cached tokens, while n_tokens excludes them.
      const progress = Number(input[2]), speed = Number(input[4]);
      state = 'Reading ' + Math.round(progress * 100) + '%';
      if (total) state += ' of ' + count(total) + ' tokens';
      state += ' | ' + speed + ' tok/s';
      if (total && speed > 0 && progress < 1) state += ' | Input ETA ~' + seconds(total * (1-progress) / speed);
      if (!requireStart) state += '\n  ' + count(input[1]) + ' processed this run in ' + seconds(input[3]);
    } else if (output) {
      state = 'Generating | ' + count(output[1]) + ' output tokens | ' + output[2] + ' tok/s';
    } else if (event.startsWith('stop processing:')) {
      state = /truncated = 1/.test(event) ? 'Stopped (truncated)' : 'Stopped';
    } else continue;
    task = id;
  }
  return { task, state, lastPost };
}

export function summarize(text) {
  const { task, state, lastPost } = parseLog(text);
  return [state ? 'Task ' + task + ' | ' + state : 'No recent task timings', lastPost].filter(Boolean).join('\n');
}

// Start at EOF for each generation. A previous HTTP result is never the result
// of this request. Only the final API response provides request-specific totals.
export function liveReport({ path = paths.find(existsSync) ?? paths[0], print = console.error, now = Date.now, model, hardware, limit, inPlace = false, write } = {}) {
  const preview = model ? responsePreview(model,undefined,limit) : null;
  hardware?.refresh();
  // In-place mode keeps one live line in the run's own terminal instead of
  // scrolling a new line every few seconds. Off unless a TTY asks for it.
  const live = inPlace && typeof write === 'function';
  const frames = ['⠋','⠙','⠹','⠸','⠼','⠴','⠦','⠧','⠇','⠏'];
  let frame = 0;
  const emit = live ? line => write('\r\x1b[K' + frames[frame++ % frames.length] + ' ' + String(line).slice(0,116)) : print;
  const started = now();
  let offset = 0, inode, previous = '', lastPrint = started, streaming = false;
  try {
    const stat = statSync(path);
    offset = stat.size;
    inode = stat.ino;
  } catch { /* Ollama may create its log after startup. */ }
  const elapsed = () => '[' + seconds((now() - started) / 1000) + '] ';
  emit('Starting | Reading your request first. Writing starts after that, so the first words can take a while.');
  function poll() {
    hardware?.refresh();
    if (streaming) return;
    let status = 'No new server timings yet';
    let fd;
    try {
      fd = openSync(path, 'r');
      const { size, ino } = fstatSync(fd);
      if (size < offset || inode !== ino) offset = 0;
      inode = ino;
      const buffer = Buffer.alloc(Math.min(size - offset, 1024 * 1024));
      const n = readSync(fd, buffer, 0, buffer.length, size - buffer.length);
      const text = buffer.toString('utf8', 0, n);
      const { task, state } = parseLog(text.slice(0, text.lastIndexOf('\n') + 1), true);
      if (state) status = 'Task ' + task + ' | ' + state;
    } catch {
      status = 'Server log unavailable | Request still open';
    } finally {
      if (fd !== undefined) closeSync(fd);
    }
    const age = now() - lastPrint;
    const tail = preview?.latest();
    if (tail && !status.includes('Generating')) status = 'Generating reply';
    if (status === previous && age < (hardware ? 15000 : 30000)) return;
    if (status.includes('Generating') && previous.includes('Generating') && age < 10000) return;
    if (live) emit(elapsed() + status + (hardware ? ' | ' + hardware.line() : ''));
    else {
      print(elapsed() + status + (previous === status ? ' (no update)' : ''));
      if (hardware) print('  ' + hardware.line());
      if (tail) print('  Latest | ' + tail);
    }
    previous = status;
    lastPrint = now();
  }
  const timer = setInterval(poll, 3000);
  return {
    poll,
    output(chunk) { preview?.add(chunk); },
    stream() {
      if (streaming) return;
      streaming = true;
      emit(elapsed() + 'Writing reply');
    },
    stop(result) {
      clearInterval(timer);
      preview?.close();
      const fields = [result ? 'Complete' : 'Request ended without a complete answer'];
      if (result?.prompt_eval_count != null) fields.push(count(result.prompt_eval_count) + ' input tokens');
      if (result?.eval_count != null) fields.push(count(result.eval_count) + ' output tokens');
      if (result?.eval_duration > 0 && result.eval_count)
        fields.push((result.eval_count * 1e9 / result.eval_duration).toFixed(1) + ' output tok/s');
      if (live) write('\r\x1b[K' + elapsed() + fields.join(' | ') + '\n');
      else {
        print((streaming ? '\n' : '') + elapsed() + fields.join(' | '));
        if (hardware) print('  ' + hardware.line());
      }
    }
  };
}

export function serverStatus() {
  let stamp, summary = '';
  function readStatus() {
    const path = paths.find(existsSync);
    if (!path) throw new Error('Ollama server.log not found. Start Ollama first.');
    // Reopen on each poll to tolerate rotation and avoid locking the log.
    const fd = openSync(path, 'r');
    try {
      const { size, mtime } = fstatSync(fd);
      const key = size + '-' + mtime.getTime();
      if (key === stamp) return summary;
      const data = Buffer.alloc(Math.min(size, 1024 * 1024));
      const count = readSync(fd, data, 0, data.length, size - data.length);
      summary = 'Log updated ' + mtime.toLocaleTimeString() + '\n' + summarize(data.toString('utf8', 0, count));
      stamp = key;
      return summary;
    } finally {
      closeSync(fd);
    }
  }
  return () => {
    try { return readStatus(); }
    catch { stamp=undefined; return 'Server log unavailable'; }
  };
}

export async function watchLogs(once, storyStatus = () => '') {
  const hardware = hardwareMonitor();
  const statusLine = serverStatus();
  let previous, lastPrint = 0;
  async function poll() {
    await hardware.refresh();
    const status = statusLine();
    const preview = latestPreview();
    const pipeline = storyStatus();
    const current = pipeline + status + preview;
    if (previous === current && Date.now() - lastPrint < 15000) return;
    console.log([pipeline, status, hardware.line(), preview].filter(Boolean).join('\n') + '\n');
    previous = current;
    lastPrint = Date.now();
  }
  await poll();
  if (once) return;
  console.log('Watching for changes. Ctrl+C stops only this monitor.');
  async function next() {
    await poll();
    setTimeout(next, 3000);
  }
  setTimeout(next, 3000);
}
