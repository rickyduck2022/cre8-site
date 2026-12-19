import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

export class OutputLimit extends Error {
  constructor(answer, count) {
    super('Ollama stopped at a length limit.');
    this.answer = answer;
    this.count = count;
  }
}

export async function withRecovery(root, name, options, request) {
  const stage = options.stage ?? (options.format?.properties?.edits ? 'implementation'
    : options.format ? 'review' : 'text');
  const limits = options.limit ? [options.limit, Math.ceil(options.limit*1.5)] :
    stage === 'implementation' ? [6000, 9000] : [2048, 3072];
  const system = options.system;
  for (const [index, limit] of limits.entries()) {
    console.error('Working on ' + stage + ' (reply limit ' + limit + ' tokens).');
    try {
      return await request({ ...options, limit, system: index === 0 ? system : system +
        '\nThe prior response was truncated. Start over with a complete compact answer. ' +
        'Avoid repetition and full files. For edits use the shortest unique exact anchors. ' +
        'If the scope cannot fit, explain the blocker within the requested format.' });
    } catch (error) {
      if (!(error instanceof OutputLimit)) throw error;
      const dir = join(root, '.cache', 'qwen');
      mkdirSync(dir, { recursive: true });
      const file = join(dir, [name, stage, Date.now(), randomUUID()].join('-') + '.partial.txt');
      writeFileSync(file, error.answer, { flag: 'wx', mode: 0o600 });
      console.error('Truncated ' + stage + ' (' + (error.count ?? 'unknown') +
        ' generated tokens). Diagnostic only: ' + file);
      if (index || (Number.isFinite(error.count) && error.count < limit)) {
        const failure = new Error('Length limit reached. Narrow the source excerpts or story scope. Incomplete output was excluded.');
        if (!index) failure.code='SHORT_CONTEXT';
        throw failure;
      }
      console.error('Retrying only this request once with a larger output budget.');
    }
  }
}
