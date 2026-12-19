import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { makePatch, propose } from './qwen-implement.mjs';

const file = 'apps/web/src/App.tsx';
const raw = '// existing user edit\r\nconst title = "Dubs";\r\n';
test('no-op edits are rejected clearly or skipped alongside real changes under autocrlf', t=>{
  const {root,git}=fixture(t);
  const snapshots=new Map([[file,{raw,shown:[raw]}]]);
  const same={file,before:raw,after:raw.replaceAll('\r\n','\n')};
  assert.throws(()=>makePatch(root,snapshots,[same]),/No effective patch.*identical/);
  const patch=makePatch(root,snapshots,[same,{file,before:'Dubs',after:'Tracks'}]);
  assert.match(patch,/\+const title = "Tracks"/);
  assert.equal(git('config','core.autocrlf').trim(),'true');
  assert.equal(readFileSync(join(root,file),'utf8'),raw);
});
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'qwen-fixture-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
  const put = (path, value) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), value);
  };
  git('init', '-q');
  git('config', 'core.autocrlf', 'true');
  put(file, 'const title = "Dubs";\r\n');
  git('add', file);
  put(file, raw);
  put('AGENTS.md', 'Keep current edits');
  put('tasks/demo.md', 'Update title');
  put('tasks/prompts/01-development.md', '## 3. Tests\n## 5. Verify');
  return { root, put, git };
}

test('read and edit rounds produce an applicable patch without changing working files', async t => {
  const { root, git } = fixture(t);
  let calls = 0;
  await propose({ root, name: 'demo', file: 'demo-plan.md', plan: 'Use the new label',
    model: 'fixture', checkModel: async () => {}, generate: async ({ prompt }) => {
      if (++calls === 1) return JSON.stringify({ reads: [{ file, find: 'title' }, { file: '../outside', find: '' }], edits: [] });
      assert.match(prompt, /existing user edit/);
      assert.match(prompt, /Unavailable path/);
      return JSON.stringify({ summary: 'Change label', reads: [], edits: [{ file, before: '"Dubs"', after: '"Upload a dub"' }] });
    } });
  assert.equal(calls, 2);
  const dir = join(root, 'tasks/implementations');
  const patch = join(dir, readdirSync(dir).find(f => f.endsWith('.patch')));
  assert.equal(readFileSync(join(root, file), 'utf8'), raw);
  git('apply', '--whitespace=error', patch);
  assert.equal(readFileSync(join(root, file), 'utf8'), raw.replace('Dubs', 'Upload a dub'));
});

test('supplies pinned JSX before generation and supports targeted follow-up reads', async t => {
  const { root, put } = fixture(t);
  const lines = Array.from({ length: 110 }, (_, i) => 'line ' + (i + 1));
  lines[0] = 'import { Heading } from "./Heading";';
  lines[40] = '<Heading>Media</Heading>';
  lines[99] = '<Heading>Archive</Heading>';
  put(file, lines.join('\n'));
  put('tasks/demo.md', 'Update title\n<!-- qwen-source: ' + file + ' Heading -->');
  let calls = 0;
  await propose({ root, name: 'demo', file: 'demo-plan.md', plan: 'Update heading',
    model: 'fixture', checkModel: async () => {}, generate: async ({ prompt }) => {
      if (++calls === 1) {
        assert.match(prompt, /<Heading>Media/);
        assert.doesNotMatch(prompt, /qwen-source|<Heading>Archive/);
        return JSON.stringify({ reads: ['@3:Heading', '@lines 60-65', '@lines 1-110', 'Heading'].map(find => ({ file, find })) });
      }
      assert.match(prompt, /<Heading>Archive/);
      assert.match(prompt, /line 60\nline 61/);
      assert.match(prompt, /invalid range/);
      assert.match(prompt, /already supplied/);
      return JSON.stringify({ summary: 'Label', reads: [], edits: [{ file, before: '>Media<', after: '>Music<' }] });
    } });
  assert.equal(calls, 2);
});

test('reject unseen, ambiguous, overlapping and stale edits', t => {
  const { root, put } = fixture(t);
  const snapshots = new Map([[file, { raw, shown: [raw] }]]);
  const edit = { file, before: 'title', after: 'label' };
  const patch = (...edits) => makePatch(root, snapshots, edits);
  assert.throws(() => patch({ ...edit, file: '../outside' }), /previously shown/);
  assert.throws(() => patch({ ...edit, before: 'e' }), /Ambiguous/);
  assert.throws(() => patch(edit, edit), /Overlapping/);
  put(file, raw + '// newer change');
  assert.throws(() => patch(edit), /changed during generation/);
});
