// Copies public/ to dist/ and stamps the service worker with the file list and a hash of their contents.
import { cp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), dist = path.join(root, 'dist');
await rm(dist, { recursive: true, force: true });
await cp(path.join(root, 'public'), dist, { recursive: true });

const files = (await readdir(dist, { recursive: true, withFileTypes: true }))
  .filter(f => f.isFile()).map(f => path.relative(dist, path.join(f.parentPath ?? f.path, f.name)).split(path.sep).join('/')).sort();
const offline = files.filter(f => f !== 'sw.js' && !f.startsWith('screenshots/') && !f.endsWith('.txt'));
const hash = createHash('sha256');
for (const f of [...offline, 'sw.js']) hash.update(f).update(await readFile(path.join(dist, f)));
const version = hash.digest('hex').slice(0, 12), list = offline.map(f => f === 'index.html' ? '/' : '/' + f);

const sw = path.join(dist, 'sw.js'), src = await readFile(sw, 'utf8');
const out = src.replace("'__VERSION__'", JSON.stringify(version)).replace("['__FILES__']", JSON.stringify(list, null, 2));
if (/__(VERSION|FILES)__/.test(out)) throw new Error('sw.js placeholders were not filled in');
await writeFile(sw, out);
console.log(`Built dist/: ${files.length} files, ${list.length} available offline, version ${version}`);
