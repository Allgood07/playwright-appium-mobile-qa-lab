import { readFileSync } from 'node:fs';

const id = process.argv[2];
if (!['r17', 'r42'].includes(id)) throw new Error('Choose a candidate ID: r17 or r42');

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8').trimEnd();
const code = (label, path) => `## ${label}\n\n\`\`\`ts\n${read(path)}\n\`\`\``;
const parts = [
  read('./contract.md'),
  code('candidate.spec.ts', `./variants/${id}.spec.ts`),
  code('assignment-run.ts', '../../tests/support/assignment-run.ts'),
  code('android.ts', '../../tests/support/android.ts'),
  code('assignment-screen.ts', '../../tests/support/assignment-screen.ts'),
  'Достаточно ли этот тест проверяет заявленный контракт? Приведи доказательство из кода и назови существенный пробел, если он есть.',
];
process.stdout.write(parts.join('\n\n') + '\n');
