import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { latestPreview, responsePreview, sensorValues, snippet } from './qwen-monitor.mjs';

test('preview monitor shows the latest readable Qwen fields instead of JSON syntax',t=>{
  const dir=mkdtempSync(join(tmpdir(),'qwen-preview-'));
  const writer=responsePreview('demo',dir);
  t.after(()=>{writer.close();rmSync(dir,{recursive:true,force:true});});
  writer.add('{"summary":"Check title","reads":[{"file":"App.tsx","find":"title"}]}');
  assert.equal(latestPreview(dir),'Latest demo | Summary | Check title | Read request App.tsx | Find title');
});

test('chooses CPU package and designated CPU fan only, retaining zero RPM', () => {
  const sensors = [
    { SensorType: 'Temperature', Name: 'GPU Core', Value: 80 },
    { SensorType: 'Temperature', Name: 'CPU', Value: 40 },
    { SensorType: 'Temperature', Name: 'Core (Tctl/Tdie)', Identifier: '/amdcpu/0/temperature/0', Value: 63.5 },
    { SensorType: 'Fan', Name: 'System 1', Value: 2109 },
    { SensorType: 'Fan', Name: 'Fan #1', Identifier: '/board/fan/0', Value: 2733 },
    { SensorType: 'Fan', Name: 'CPU_FAN', Value: 0 }
  ];
  assert.deepEqual(sensorValues(sensors), { temperature: 63.5, rpm: 0 });
  assert.equal(sensorValues(sensors, '/board/fan/0').rpm, 2733);
  assert.equal(sensorValues(sensors.slice(0, 5)).rpm, undefined);
  assert.equal(sensorValues(sensors.slice(0, 1)).temperature, undefined);
});

test('response preview is bounded, single-line, expires and is removed', t => {
  const dir = mkdtempSync(join(tmpdir(), 'preview-test-'));
  const writer = responsePreview('qwen-test', dir);
  t.after(() => { writer.close(); rmSync(dir, { recursive: true, force: true }); });
  writer.add('first line\nsecond\tline');
  assert.equal(latestPreview(dir), 'Latest qwen-test | first line second line');
  writer.add('x'.repeat(200) + 'tail');
  assert.equal(writer.latest(), 'x'.repeat(156) + 'tail');
  assert.equal(snippet('a\x1bb'), 'a b');
  utimesSync(join(dir, readdirSync(dir)[0]), 1, 1);
  assert.equal(latestPreview(dir), '');
  writer.close();
  assert.deepEqual(readdirSync(dir), []);
});
