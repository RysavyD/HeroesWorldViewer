// Vite plugin (jen dev server): `POST /__snapshot?name=m4/tráva-před.png` uloží tělo požadavku do `local/out/<name>`.
// Pro referenční snímky „před / po“ (T46, T66) přímo z prohlížeče: `await hwv.snapshot('m4/x.png')`.
// Zapisuje jen pod `local/out/` (ignorováno gitem), jméno bez `..`.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';

export function snapshotPlugin(root = resolve(import.meta.dirname, '..', 'local', 'out')): Plugin {
  return {
    name: 'hwv-snapshot',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__snapshot', (req, res) => {
        const name = new URL(req.url ?? '', 'http://x').searchParams.get('name') ?? '';
        const file = resolve(root, name);
        if (req.method !== 'POST' || !name || !file.startsWith(root + sep) || !/\.(png|jpe?g|json|txt)$/i.test(name)) {
          res.statusCode = 400;
          res.end('POST /__snapshot?name=<podsložka/soubor.png> (jen pod local/out/)');
          return;
        }
        const parts: Buffer[] = [];
        req.on('data', (c: Buffer) => parts.push(c));
        req.on('end', () => {
          mkdirSync(dirname(file), { recursive: true });
          writeFileSync(file, Buffer.concat(parts));
          res.end(file);
        });
      });
    },
  };
}
