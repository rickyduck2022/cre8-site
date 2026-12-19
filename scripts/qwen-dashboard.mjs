import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { latestState, put } from './qwen-checkpoints.mjs';
import { responseListener, responsePublisher, serverStatus } from './qwen-logs.mjs';
import { layout, wrapCells } from './qwen-display.mjs';
import { emitKeypressEvents } from 'node:readline';
import { hardwareMonitor } from './qwen-monitor.mjs';
import { parseResponse, responseRows } from './qwen-response.mjs';

const signalPath = root => join(root,'.cache','qwen','live.json');
export function broadcast(root, details) {
  const publish = responsePublisher(root);
  const started = Date.now();
  let first, last, chunks = 0, saved = 0;
  function update(result, ended = false) {
    const now = Date.now();
    if (!ended && saved && now-saved<500) return;
    saved = now;
    // Only numeric counters and story metadata persist between monitor sessions.
    try {
      put(signalPath(root),{...details,started,first,last,chunks,ended,finished:ended?now:undefined,
        output:result?.eval_count,input:result?.prompt_eval_count,
        speed:result?.eval_duration>0 ? result.eval_count*1e9/result.eval_duration : undefined,
        load:result?.load_duration/1e9,done:!!result});
    } catch { /* A busy monitor must not interrupt inference. */ }
  }
  update();
  return {
    output(answer) {
      first ??= Date.now();
      last=Date.now();
      chunks++;
      publish(answer);
      update();
    },
    close(answer,result) {
      if(answer) publish(answer,true);
      update(result,true);
    }
  };
}

const clean = s => s.replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f]/g,' ');
const tint=(n,s)=>'\x1b['+n+'m'+s+'\x1b[0m';
const tokens = /\/\/.*|# .*|"(?:\\.|[^"\\])*"?|'(?:\\.|[^'\\])*'?|\b(?:const|let|var|async|await|function|return|import|export|from|class|extends|interface|type|if|else|for|while|def|in|try|catch|throw|new|true|false|null|undefined|public|private|void|switch|case|break|as|of|yield)\b|\b\d+(?:\.\d+)?\b|[{}()[\],:;]|[\w$]+(?=\s*\()/g;
export function highlight(line) {
  return clean(line).replace(tokens,(word,index,source)=>{
    if(word.startsWith('//') || word.startsWith('#')) return tint(90,word);
    if(/^["']/.test(word)) return tint(/^\s*:/.test(source.slice(index+word.length))?96:92,word);
    if(/^\d|^(true|false|null|undefined)$/.test(word)) return tint(93,word);
    if(/^[{}()[\],:;]/.test(word)) return tint(37,word);
    return tint(/^\s*\(/.test(source.slice(index+word.length))?94:95,word);
  });
}

// Keep only enough lines for the visible scrolling pane, including unfinished tokens.
export function responsePane() {
  let fence=false, partial='', pending='', jsonFence=false;
  const rows=[];
  function describe(text) {
    const marker=/^\s*(?:```|~~~)/.test(text);
    return {text,marker,code:!marker && (fence || /^\s*[{[]/.test(text))};
  }
  return {
    add(chunk) {
      const lines=(partial+clean(chunk.replaceAll('\t','  ').replaceAll('\r',''))).split('\n');
      partial=lines.pop().slice(-262144);
      for(const line of lines) {
        if(pending || ((!fence || jsonFence) && /^\s*[\[{]/.test(line))) {
          const text=pending+line;
          const parsed=parseResponse(text);
          if(parsed?.complete) {
            for(const row of responseRows(parsed)) rows.push(row);
            pending='';
            continue;
          }
          if(parsed && line.trim() && text.length<262144) {
            pending=text+'\n';
            continue;
          }
          if(pending) {
            for(const raw of pending.trimEnd().split('\n')) rows.push(describe(raw));
            pending='';
          }
        }
        const row=describe(line);
        rows.push(row);
        if(row.marker) {
          fence=!fence;
          jsonFence=fence && /json\s*$/i.test(line);
        }
      }
      if(rows.length>300) rows.splice(0,rows.length-300);
    },
    render(width,height,color=true) {
      const view=[];
      const text=pending+partial;
      const parsed=(!fence||jsonFence) && parseResponse(text);
      const tail=parsed?responseRows(parsed):text.split('\n').map(describe);
      for(const row of [...rows,...tail].reverse()) {
        if(view.length>=height) break;
        const wrapped=wrapCells(row.text,width);
        for(let i=wrapped.length-1;i>=0&&view.length<height;i--) {
          const part=wrapped[i];
          view.unshift(!color?part:row.tone?tint(row.tone,part):row.marker?tint(96,part):row.code?highlight(part):part);
        }
      }
      return view;
    }
  };
}

export function counters(data,now=Date.now()) {
  if(!data) return 'Waiting for work to start';
  const {started,first,last,ended,limit,context,output,chunks}=data;
  const speed=data.speed??(first?chunks*1000/Math.max(1000,last-first):0);
  const used=output??chunks;
  const label=ended?(data.done?'Finished':'Stopped'):first?'Writing reply':'Reading your story';
  return [
    [label,Math.floor(((ended?data.finished??last??started:now)-started)/1000)+'s',
      last&&!ended?'last words '+Math.floor((now-last)/1000)+'s ago':'',
      data.load!=null?'model loaded in '+data.load.toFixed(1)+'s':''].filter(Boolean).join(' | '),
    ['Reading '+(data.input??'~'+data.estimated)+(context?' of '+context+' allowed':''),
      'Reply '+(output==null?'~':'')+used+'/'+limit+' ('+Math.round(100*used/limit)+'% budget)',
      'speed '+(data.speed==null?'~':'')+speed.toFixed(1)+' tokens per second'].filter(Boolean).join(' | '),
    data.model?'Model (detail) '+data.model+(data.stage?' | step '+data.stage:''):''
  ].filter(Boolean).join('\n');
}

export function dashboard(root,once=false) {
  const out=process.stdout, hardware=hardwareMonitor(), server=serverStatus();
  const interactive=out.isTTY && !once && process.env.TERM!=='dumb';
  const color=interactive && !('NO_COLOR' in process.env);
  const pane=responsePane();
  const input=process.stdin;
  const keys=interactive && !!input.isTTY && typeof input.setRawMode==='function';
  const wasRaw=input.isRaw;
  let previous=[], dirty=true, closed=false, compact=false, frozen=null, offset=0;
  let stats={}, page=10;
  const listener=once?null:responseListener(root,chunk=>{
    if(!interactive) out.write(chunk);
    else { pane.add(chunk); dirty=true; }
  });
  function refresh() {
    let data,state;
    try { data=JSON.parse(readFileSync(signalPath(root),'utf8')); } catch {}
    try { state=latestState(root); } catch { state=stats.state; }
    stats={state,data,server:server(),hardware:hardware.line()};
    dirty=true;
  }
  function draw() {
    if(closed) return;
    listener?.poll();
    if(!dirty || !interactive) return;
    dirty=false;
    const width=Math.max(1,out.columns-1), height=Math.max(1,out.rows-1);
    const {top,foot,available,empty}=layout({...stats,width,height,color,compact,keys,paused:!!frozen,offset});
    page=Math.max(1,available-1);
    const shown=frozen||pane.render(width,available,color);
    offset=Math.min(offset,Math.max(0,shown.length-available));
    const end=shown.length-offset;
    const body=shown.slice(Math.max(0,end-available),end);
    if(!body.some(Boolean)&&available) body[0]=color?tint(90,empty.slice(0,width)):empty.slice(0,width);
    while(body.length<available) body.push('');
    const rows=[...top,...body,...foot].slice(0,height);
    // Write the changed rows together to avoid flickering on Windows terminals.
    let frame='';
    for(let i=0;i<rows.length;i++) {
      if(previous[i]===rows[i]) continue;
      frame+='\x1b['+(i+1)+';1H'+rows[i]+'\x1b[K';
    }
    if(frame) out.write(frame);
    previous=rows;
  }
  if(once) return hardware.refresh().then(()=>{
    refresh();
    const {top,foot}=layout({...stats,width:out.columns||100,height:32});
    console.log([...top.slice(0,-1),...foot.slice(0,-1)].join('\n'));
  });
  const timers=[];
  function close() {
    if(closed) return;
    closed=true;
    timers.forEach(clearInterval);
    listener.close();
    if(keys) {
      input.off('keypress',keypress);
      input.setRawMode(wasRaw);
      input.pause();
      input.unref?.();
    }
    if(interactive) {
      out.off('resize',resize);
      out.write('\x1b[0m\x1b[?25h\x1b[?1049l');
    }
  }
  function follow() { frozen=null; offset=0; }
  function pause() { frozen=pane.render(Math.max(1,out.columns-1),1000,color); }
  function keypress(_,key={}) {
    if(key.name==='q'||(key.ctrl&&key.name==='c')) {
      close();
      // Windows can retain an outstanding console read after leaving raw mode.
      out.write('',()=>process.exit(0));
      return;
    }
    if(key.name==='c') compact=!compact;
    if(key.name==='space') frozen?follow():pause();
    if(key.name==='end') follow();
    if(['up','down','pageup','pagedown'].includes(key.name)) {
      if(!frozen) pause();
      const amount=key.name.startsWith('page')?page:1;
      offset=Math.max(0,Math.min(Math.max(0,frozen.length-page-1),offset+(key.name.endsWith('up')?amount:-amount)));
    }
    dirty=true;
  }
  function resize() { previous=[]; follow(); dirty=true; out.write('\x1b[2J'); }
  process.once('exit',close);
  process.once('SIGINT',close);
  if(interactive) {
    out.write('\x1b[?1049h\x1b[?25l\x1b[2J');
    out.on('resize',resize);
    if(keys) {
      emitKeypressEvents(input);
      input.setRawMode(true);
      input.on('keypress',keypress);
      input.resume();
    }
    refresh();
    hardware.refresh();
    timers.push(setInterval(()=>{ hardware.refresh(); refresh(); },1000));
  }
  timers.push(setInterval(draw,100));
}
