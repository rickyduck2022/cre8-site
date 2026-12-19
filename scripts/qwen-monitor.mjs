import { execFile } from 'node:child_process';
import { parseResponse, responseRows } from './qwen-response.mjs';
import { cpus, tmpdir, freemem, totalmem } from 'node:os';
import { join } from 'node:path';
import { readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';

const sensorQuery = String.raw`
foreach ($provider in 'LibreHardwareMonitor','OpenHardwareMonitor') {
  try {
    $sensors = @(Get-CimInstance -Namespace "root\$provider" -ClassName Sensor -ErrorAction Stop |
      Where-Object { $_.SensorType -in 'Temperature','Fan' -and $null -ne $_.Value } |
      Select-Object Name,Identifier,SensorType,Value)
    if ($sensors.Count) { ConvertTo-Json -InputObject $sensors -Compress; break }
  } catch {}
}`;

export function sensorValues(rows, fanId) {
  const valid = rows.filter(s => Number.isFinite(s?.Value));
  const temps = valid.filter(s => s.SensorType === 'Temperature' &&
    /cpu/i.test(s.Identifier + ' ' + s.Name) && !/gpu|distance|critical|limit/i.test(s.Name));
  const temp = temps.find(s => /tctl|tdie|package/i.test(s.Name)) ??
    temps.find(s => /^cpu( core| die)?$/i.test(s.Name));
  // Other headers may drive chassis fans or pumps. Never assume Fan #1 is CPU_FAN.
  const fan = valid.find(s => s.SensorType === 'Fan' && (fanId ? s.Identifier === fanId :
    /^(cpu[ _-]*fan([ _#-]*1)?|cpu)$/i.test(s.Name)));
  return { temperature: temp?.Value, rpm: fan?.Value };
}

export function readSensors() {
  if (process.platform !== 'win32') return Promise.resolve({});
  return new Promise(resolve => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', sensorQuery],
      { windowsHide: true, timeout: 6000 }, (error, output) => {
        try { resolve(error || !output.trim() ? {} : sensorValues(JSON.parse(output), process.env.QWEN_CPU_FAN_ID)); }
        catch { resolve({}); }
      });
  });
}

function ticks() {
  const result = { idle: 0, total: 0 };
  for (const { times } of cpus()) {
    result.idle += times.idle;
    result.total += Object.values(times).reduce((a, b) => a + b, 0);
  }
  return result;
}

export function hardwareMonitor() {
  let previous = ticks(), sensors = {}, last = 0, pending;
  return {
    async refresh() {
      if (!pending && Date.now() - last >= 15000) {
        last = Date.now();
        pending = readSensors().then(value => { sensors = value; pending = undefined; });
      }
      await pending;
    },
    line() {
      const current = ticks();
      const total = current.total - previous.total;
      const busy = total > 0 ? Math.round(100 * (1 - (current.idle - previous.idle) / total)) : null;
      previous = current;
      const { temperature, rpm } = sensors;
      return [
        busy === null ? 'CPU' : 'CPU ' + busy + '%',
        'RAM ' + ((totalmem()-freemem())/2**30).toFixed(1) + '/' + Math.round(totalmem()/2**30) + ' GB',
        'CPU temp ' + (temperature == null ? 'N/A' : temperature.toFixed(1) + ' C'),
        'CPU fan ' + (rpm == null ? 'N/A' : Math.round(rpm) + ' RPM')
      ].join(' | ');
    }
  };
}

// Only share the response tail, never prompts, reasoning fields or whole responses.
export function snippet(value) {
  return Array.from(value.slice(-1200).replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim()).slice(-160).join('');
}

const filePattern = /^cre8-qwen-\d+-\d+\.json$/;
export function responsePreview(model, dir = tmpdir(), limit) {
  const file = join(dir, 'cre8-qwen-' + process.pid + '-' + Date.now() + '.json');
  let tail = '', last = 0, chunks = 0, first = 0;
  let structured='';
  function latest() {
    const parsed=structured && parseResponse(structured);
    return parsed ? snippet(responseRows(parsed).map(row=>row.text).join(' | ')) : snippet(tail);
  }
  const close = () => {
    process.off('exit', close);
    try { unlinkSync(file); } catch { /* No preview written. */ }
  };
  process.once('exit', close);
  return {
    add(chunk) {
      chunks++;
      first ||= Date.now();
      tail = (tail + chunk).slice(-1200);
      if(structured!==null) {
        structured+=chunk;
        if(structured.length>262144 || /^\s*[^\s[{]/.test(structured)) structured=null;
      }
      if (Date.now() - last < 1000) return;
      last = Date.now();
      try {
        writeFileSync(file, JSON.stringify({ model, text: latest(),
          stats:limit?{limit,chunks,first}:undefined }), { mode: 0o600 });
      } catch { /* Optional monitor must not break generation. */ }
    },
    latest,
    close
  };
}

export function latestPreview(dir = tmpdir()) {
  try {
    const recent = [];
    for (const name of readdirSync(dir)) {
      if (!filePattern.test(name)) continue;
      const file = join(dir, name);
      const { mtimeMs, size } = statSync(file);
      if (Date.now() - mtimeMs < 30000 && size <= 4096) recent.push({ file, mtimeMs });
    }
    const current = recent.sort((a, b) => b.mtimeMs - a.mtimeMs)[0];
    if (!current) return '';
    const { model, text, stats } = JSON.parse(readFileSync(current.file, 'utf8'));
    const speed = stats ? stats.chunks*1000/Math.max(1000,current.mtimeMs-stats.first) : 0;
    const detail = stats ? '\nOutput | ~'+stats.chunks+'/'+stats.limit+' tokens | ~'+speed.toFixed(1)+
      ' tok/s | last update '+Math.floor((Date.now()-current.mtimeMs)/1000)+'s ago' : '';
    return 'Latest ' + snippet(model) + ' | ' + snippet(text)+detail;
  } catch { return ''; }
}
