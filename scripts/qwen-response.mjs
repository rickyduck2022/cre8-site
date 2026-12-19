// Presentation only. Never pass a reconstructed preview to the patch or review runner.
const MAX = 256 * 1024;
const clean = value => String(value ?? '').replace(/\r\n?/g,'\n').replace(/\t/g,'  ')
  .replace(/[\p{Cc}\p{Cf}]/gu, c=>c==='\n' ? c : ' ');

// Close only the display copy at its last readable value. JSON.parse still validates
// the syntax, including escaped quotes, nested containers and Unicode escapes.
function prefix(text) {
  const stack=[];
  let end=0;
  for(let i=0;i<text.length;i++) {
    const c=text[i];
    if(c==='{'||c==='[') {
      if(stack.length>=48) return;
      stack.push(c==='{'?'}':']');
      end=i+1;
    } else if(c==='}'||c===']') {
      if(stack.pop()!==c || !stack.length) return;
      end=i+1;
    } else if(c==='"') {
      const key=stack.at(-1)==='}' && text[end-1]!==':';
      let closed=false;
      for(i++;i<text.length;i++) {
        if(text[i]==='"') {closed=true;break;}
        if(text[i]==='\\') {
          const size=text[i+1]==='u'?6:2;
          if(i+size>text.length) break;
          i+=size-1;
        }
      }
      if(!key) {
        if(!closed) return text.slice(0,i)+'"'+stack.reverse().join('');
        end=i+1;
      }
    } else if(c===':') {
      // Exclude a pending key and colon until its value arrives.
      const previous=end;
      end=i+1;
      if(!text.slice(end).trimStart().match(/^[\[{"\d\-tfn]/)) {end=previous;break;}
    } else if(c===',') {
      // Preserve the prior complete value.
    } else if(!/\s/.test(c)) {
      const token=/^(?:true|false|null|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/.exec(text.slice(i));
      if(!token) return;
      i+=token[0].length-1;
      end=i+1;
    }
  }
  if(stack.length) return text.slice(0,end)+stack.reverse().join('');
}

export function parseResponse(text) {
  if(text.length>MAX || !/^\s*[\[{]/.test(text)) return null;
  try { return {value:JSON.parse(text),complete:true}; }
  catch {
    const copy=prefix(text);
    if(!copy) return null;
    try { return {value:JSON.parse(copy),complete:false}; } catch {return null;}
  }
}

export function responseRows({value,complete}) {
  const rows=[];
  const add=(text,tone,code=false)=> {
    for(const line of clean(text).split('\n')) rows.push({text:line,tone,code});
  };
  const list=v=>Array.isArray(v)?v:[];
  const heading=(title,path='')=>add(title+(path?'   '+path:''),'1;96');
  const code=(label,text,tone)=>{
    if(typeof text!=='string') return;
    add(label,tone);
    add(text||'(empty)',null,true);
  };
  if(value && !Array.isArray(value)) {
    if(typeof value.summary==='string') {
      heading('Summary');
      add(value.summary);
    }
    for(const item of list(value.reads)) {
      if(!item?.file) continue;
      heading('Read request',item.file);
      if(item.find) add('Find   '+item.find);
    }
    for(const [i,item] of list(value.edits).entries()) {
      if(!item?.file) continue;
      heading('Proposed edit '+(i+1),item.file);
      code('− Before',item.before,91);
      code('+ After',item.after,92);
    }
    for(const [i,task] of list(value.tasks).entries()) {
      if(!task?.title) continue;
      heading('T'+String(i+1).padStart(2,'0'),task.title);
      for(const criterion of list(task.criteria)) add('  • '+criterion);
      for(const path of list(task.files)) add('  File   '+path,94);
      for(const path of list(task.tests)) add('  Test   '+path,92);
      if(task.dependsOn?.length) add('  Depends on   '+list(task.dependsOn).join(', '));
      if(task.done) add('  Done when   '+task.done);
    }
    if(typeof value.verdict==='string') add('Review   '+value.verdict,
      complete && /^(PASS|READY_FOR_HUMAN_REVIEW)$/.test(value.verdict)?92:93);
    if(typeof value.report==='string') add(value.report);
  }
  if(!rows.length) {
    if(!complete) add('Receiving structured response…',90);
    else {
      const compact=JSON.stringify(value);
      add(compact.length<=70?compact:JSON.stringify(value,null,2),null,true);
    }
  } else if(!complete) rows.unshift({text:'Streaming preview',tone:90});
  return rows;
}

