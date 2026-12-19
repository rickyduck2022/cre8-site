import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { learn, lessons, normalizeNotes } from './qwen-lessons.mjs';

test('normalizes alternate Ollama bullets before saving a pending note', () => {
  assert.equal(normalizeNotes('• First\n* Second\n- Third'), '- First\n- Second\n- Third');
});

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'qwen-notes-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root,'tasks/prompts'), { recursive: true });
  writeFileSync(join(root,'tasks/prompts/06-lessons.md'), 'Only verified lessons');
  writeFileSync(join(root,'tasks/STORY-2.2-A.md'), 'Check [service](../apps/web/src/service.ts)');
  return { root, name:'STORY-2.2-A', git: () => [], feedback:'Observed in focused test',
    checkModel: async () => {}, generate: async () => '- Verify packDraftSaveError in apps/web/src/service.ts' };
}

test('only reviewed lessons reach related stories and linked files', async t => {
  const options = fixture(t);
  const {root,name} = options;
  await learn(options);
  assert.equal(lessons(root,name,''),'');
  await assert.rejects(learn(options), /existing draft/);
  await learn({ ...options, feedback:undefined, approve:true });
  assert.match(lessons(root,'STORY-2.2-B',''), /packDraftSaveError/);
  assert.match(lessons(root,'OTHER','apps/web/src/service.ts'), /packDraftSaveError/);
  assert.equal(lessons(root,'OTHER','Messenger'),'');
});

test('requires evidence, limits diffs to tracked links and skips empty results', async t => {
  const options = fixture(t);
  options.feedback = undefined;
  await assert.rejects(learn(options), /No linked/);
  options.git = (command,...args) => {
    if (command === 'ls-files') return ['apps/web/src/service.ts','apps/web/src/unrelated.ts'];
    assert.deepEqual(args.slice(args.indexOf('--')+1), ['apps/web/src/service.ts']);
    return ['+ new source'];
  };
  await learn({...options, generate: async ({prompt}) => {
    assert.match(prompt, /new source/);
    return 'No new verified lessons.';
  }});
  assert.ok(!existsSync(join(options.root,'tasks/lessons')));
});
