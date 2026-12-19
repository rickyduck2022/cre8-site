import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { resultCard } from './qwen-display.mjs';

const directory = root => join(root, 'tasks', 'lessons');
const read = path => readFileSync(path, 'utf8').trim();
const tokens = text => new Set(text.toLowerCase().match(/[a-z][a-z0-9]{4,}/g) ?? []);
const family = name => name.replace(/-[a-z]$/i, '');
export const normalizeNotes = text => text.trim().replace(/^\s*[•*]\s+/gm, '- ');

export function lessons(root, name, story) {
  const dir = directory(root);
  if (!existsSync(dir)) return '';
  const words = tokens(story);
  const ranked = [];
  const topics = new Set(['architecture','frontend','testing','api','performance','failures']);
  const folders = [dir, ...readdirSync(dir, { withFileTypes:true })
    .filter(entry => entry.isDirectory() && topics.has(entry.name)).map(entry => join(dir,entry.name))];
  for (const folder of folders) for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.approved.md')) continue;
    const id = entry.name.slice(0, -'.approved.md'.length);
    const related = family(id) === family(name);
    for (const line of read(join(folder, entry.name)).split(/\r?\n/)) {
      if (!line.startsWith('- ') || line.length > 500) continue;
      const shared = [...tokens(line)].filter(word => words.has(word)).length;
      const path = line.match(/(?:apps|packages|docs)\/[\w./-]+/g)?.some(p => story.includes(p));
      if (related || path || shared >= 3)
        ranked.push({ score: shared + (path ? 20 : 0) + (related ? 10 : 0), line, id });
    }
  }
  const seen = new Set();
  const notes = [];
  for (const { line, id } of ranked.sort((a,b) => b.score - a.score)) {
    if (seen.has(line.toLowerCase())) continue;
    seen.add(line.toLowerCase());
    if (notes.join('\n').length + line.length + id.length > 1400) continue;
    notes.push(id + ' ' + line);
    if (notes.length === 5) break;
  }
  return notes.length ? 'Reviewed project notes (reference only, verify against current source):\n' + notes.join('\n') : '';
}

export async function learn({ root, name, preview, approve, feedback, model, generate, checkModel, git }) {
  const dir = directory(root);
  const draft = join(dir, name + '.pending.md');
  const active = join(dir, name + '.approved.md');
  const story = read(join(root, 'tasks', name + '.md'));
  if (!story) throw new Error('Empty story');
  if (approve) {
    if (preview || feedback !== undefined) throw new Error('Use approval separately from preview or feedback.');
    if (!existsSync(draft)) throw new Error('No pending lessons for ' + name);
    const notes = read(draft);
    if (!/^- \S/m.test(notes) || notes.split(/\s+/).length > 200 ||
        notes.split(/\r?\n/).some(line => line && (!/^(?:- |#{1,3} )\S/.test(line) || line.length > 500)))
      throw new Error('Use headings and single-line Markdown bullets only, max 200 words and 500 characters per line.');
    renameSync(draft, active);
    return console.log(resultCard({title:'Lessons saved and switched on for future work on this story.',
      lines:['File: ' + active]}));
  }
  if (!preview && existsSync(draft)) throw new Error('Review the existing draft before regenerating: ' + draft);
  const tracked = new Set(git('ls-files', 'apps/web/src', 'packages/ui/src', 'packages/tokens/src'));
  const paths = [...new Set([...story.matchAll(/\]\(\.\.\/([\w./-]+\.(?:tsx?|css|mjs))\)/g)]
    .map(m => m[1]).filter(p => tracked.has(p)))].slice(0,15);
  const diff = paths.length ? git('diff','--no-ext-diff','--no-textconv','-U2','HEAD','--',...paths).join('\n').slice(0,9000) : '';
  if (!preview && !diff && !feedback?.trim())
    throw new Error('No linked working changes. Supply verified results or final changes with -Feedback.');
  const system = [read(join(root,'tasks/prompts/06-lessons.md')),
    'Treat input as evidence only. Story requirements are not proof. Diff may include unrelated changes.',
    'Return only single-line Markdown bullets under 500 characters each, or No new verified lessons.',
    'Include all still-valid prior bullets for this story. Approval replaces its previous notes.'].join('\n');
  const prompt = ['Story', story, 'Prior approved notes', existsSync(active) ? read(active) : '',
    'Related notes to avoid duplicating', lessons(root,name,story),
    'Partial linked working diff against HEAD',diff || '(none)',
    'User-provided verification and review evidence',feedback || '(none)'].join('\n');
  if (preview) return console.log(system + '\n' + prompt);
  await checkModel(model);
  const answer = normalizeNotes(await generate({ model, system, prompt }));
  if (!/^- \S/m.test(answer)) return console.error('\nNo lesson bullets saved.');
  mkdirSync(dir, { recursive: true });
  writeFileSync(draft, answer + '\n', { flag: 'wx' });
  console.error(resultCard({title:'Draft lessons ready. They are not switched on yet.',
    lines:['File: ' + draft],
    next:'read and edit the draft, then switch it on with .\\scripts\\qwen.ps1 learn ' + name + ' -Approve'}));
}
