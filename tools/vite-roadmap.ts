// Vite plugin: virtuální modul `virtual:roadmap` = roadmapa z docs/*.md převedená při buildu na JSON.
// Stránka /roadmap.html je tak vždy v souladu s dokumenty v repu (žádný ručně kopírovaný seznam).
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { buildRoadmap } from '../src/roadmap/parse.ts';

const VIRTUAL_ID = 'virtual:roadmap';
const RESOLVED_ID = '\0' + VIRTUAL_ID;

export function roadmapPlugin(docsDir = resolve(import.meta.dirname, '../docs')): Plugin {
  const roadmapFile = resolve(docsDir, 'ROADMAP.md');
  const taskFile = (id: string) => resolve(docsDir, `${id}_TASKS.md`);

  return {
    name: 'hwv-roadmap',
    resolveId(id) {
      return id === VIRTUAL_ID ? RESOLVED_ID : undefined;
    },
    load(id) {
      if (id !== RESOLVED_ID) return undefined;
      this.addWatchFile(roadmapFile);
      const roadmapMd = readFileSync(roadmapFile, 'utf8');
      const taskFiles: Record<string, string> = {};
      for (const [, mid] of roadmapMd.matchAll(/^##\s+(M\d+)\b/gm)) {
        const file = taskFile(mid);
        if (existsSync(file)) {
          this.addWatchFile(file);
          taskFiles[mid] = readFileSync(file, 'utf8');
        }
      }
      const data = { ...buildRoadmap(roadmapMd, taskFiles), builtAt: new Date().toISOString() };
      return `export default ${JSON.stringify(data)};`;
    },
    handleHotUpdate({ file, server }) {
      if (file.startsWith(docsDir) && file.endsWith('.md')) {
        const mod = server.moduleGraph.getModuleById(RESOLVED_ID);
        if (mod) server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: 'full-reload' });
      }
    },
  };
}
