import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runStory } from './qwen-run.mjs';

function setup(t, verdicts) {
  const root = mkdtempSync(join(tmpdir(),'story-run-'));
  t.after(() => rmSync(root,{ recursive:true, force:true }));
  const patches = [], plans = [];
  const options = {
    root, name:'TEST', context:'story requirements', model:'planner', reviewer:'coder',
    checkModel: async () => {},
    save(plan) { plans.push(plan); return {file:'plan.md',plan}; },
    async generate({model, prompt, format}) {
      assert.match(prompt,/story requirements/);
      if (!format) return 'plan ' + plans.length;
      assert.equal(model,'coder');
      assert.match(prompt,/candidate patch/);
      return JSON.stringify({verdict:verdicts.shift(),report:'review details'});
    },
    async propose(input) {
      patches.push(input);
      return {base:join(root,String(patches.length)),patch:'candidate patch'};
    }
  };
  return { options, patches, plans };
}

test('revises, reviews, fixes once and saves the second review',async t => {
  const { options, patches, plans } = setup(t,['REQUEST_CHANGES','READY_FOR_HUMAN_REVIEW']);
  await runStory(options);
  assert.equal(plans.length,2);
  assert.equal(patches[0].plan,plans[1]);
  assert.match(patches[1].feedback,/review details/);
  assert.match(readFileSync(join(options.root,'2.review.md'),'utf8'),/READY_FOR_HUMAN_REVIEW/);
});

test('resume skips first generation, blocked review stops immediately', async t => {
  const {options,patches,plans} = setup(t,['BLOCKED']);
  await assert.rejects(runStory({...options,saved:{file:'prior.md',plan:'prior'}}),/Stopped/);
  assert.equal(plans.length,1);
  assert.equal(patches.length,1);
});

test('unresolved findings cannot start an unlimited loop',async t => {
  const {options,patches} = setup(t,['REQUEST_CHANGES','REQUEST_CHANGES']);
  await assert.rejects(runStory(options),/Stopped/);
  assert.equal(patches.length,2);
});

test('preview never contacts Ollama or writes plans',async t => {
  const {options,plans} = setup(t,[]);
  await runStory({...options,preview:true,checkModel:assert.fail});
  assert.equal(plans.length,0);
});
