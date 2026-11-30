// Copy teaching modules (python/*.py) and their expected outputs (python/expected/*.txt)
// into public/py/ so PyRunner can fetch them at `${BASE_URL}py/<name>.py`.
// Idempotent: creates the target directory and overwrites existing copies.
import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public', 'py');

const sources = [
  { dir: join(root, 'python'), ext: '.py' },
  { dir: join(root, 'python', 'expected'), ext: '.txt' },
];

mkdirSync(outDir, { recursive: true });

let count = 0;
for (const { dir, ext } of sources) {
  const files = readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith(ext) && e.name !== 'conftest.py')
    .map((e) => e.name)
    .sort();
  for (const name of files) {
    copyFileSync(join(dir, name), join(outDir, name));
    count += 1;
  }
}

console.log(`copy-python: ${count} files -> ${outDir}`);
