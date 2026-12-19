import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { withRecovery, OutputLimit } from './qwen-recovery.mjs';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(),'qwen-limit-'));
  t.after(() => rmSync(root,{recursive:true,force:true}));
  return root;
}

test('retains raw partial and returns only the complete replacement', async t => {
  const root = fixture(t);
  const limits = [];
  const result = await withRecovery(root,'A',{system:'edit',format:{properties:{edits:{}}}},async req => {
    limits.push(req.limit);
    if (limits.length === 1) throw new OutputLimit('{"partial"', req.limit);
    assert.match(req.system,/Start over/);
    return '{}';
  });
  assert.equal(result,'{}');
  assert.deepEqual(limits,[6000,9000]);
  const dir = join(root,'.cache','qwen');
  assert.equal(readFileSync(join(dir,readdirSync(dir)[0]),'utf8'),'{"partial"');
});

test('stops after one retry and does not retry early context exhaustion',async t => {
  const root = fixture(t);
  for (const count of [undefined,10]) {
    let attempts = 0;
    await assert.rejects(withRecovery(root,'A',{system:'plan'},async req => {
      attempts++;
      throw new OutputLimit('partial',count ?? req.limit);
    }),/Narrow/);
    assert.equal(attempts,count ? 1 : 2);
  }
  assert.equal(readdirSync(join(root,'.cache','qwen')).length,3);
});

test('unrelated errors propagate without retry', async t => {
  let calls = 0;
  await assert.rejects(withRecovery(fixture(t),'A',{},async () => {
    calls++;
    throw new Error('offline');
  }),/offline/);
  assert.equal(calls,1);
});
