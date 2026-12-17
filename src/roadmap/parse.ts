// Parser roadmapy z docs/ROADMAP.md a docs/M*_TASKS.md → data pro stránku /roadmap.
// Běží při buildu (Vite plugin v tools/vite-roadmap.ts), bez závislosti na DOM i Node.

export interface RoadmapItem {
  text: string;
  done: boolean;
  /** Datum z „(přidáno RRRR-MM-DD)“ — nové úkoly od uživatele. */
  added?: string;
}

export interface RoadmapTask {
  id: string; // T1…
  title: string;
  done: boolean;
  data: string;
  dependsOn: string;
  size: string;
}

export interface Milestone {
  id: string; // M0…
  title: string;
  /** Milník je celý označený ✅ v nadpisu. */
  done: boolean;
  doneDate?: string;
  /** Milník přidaný později — „(přidáno RRRR-MM-DD)“ v nadpisu. */
  added?: string;
  goal?: string;
  doneWhen?: string;
  items: RoadmapItem[];
  tasks: RoadmapTask[];
}

export interface Progress {
  done: number;
  total: number;
  /** 0–100; milník ✅ bez položek = 100. */
  percent: number;
}

export interface Roadmap {
  milestones: Milestone[];
}

const ADDED_RE = /\(přidáno\s+(\d{4}-\d{2}-\d{2})\)/;
const MILESTONE_RE = /^##\s+(M\d+)\s+[—–-]\s+(.+?)\s*$/;
const CHECKBOX_RE = /^\s*[-*]\s+\[([ xX])\]\s+(.*)$/;
// „| T43 ✅ |“ i „| ✅ T43 |“
const TASK_ROW_RE = /^\|\s*(✅\s*)?(T\d+)(\s*✅)?\s*\|(.*)\|\s*$/;

/** Rozdělí nadpis „Kostra aplikace ✅ (2026-12-07)“ na název, stav a datum. */
function splitTitle(raw: string): { title: string; done: boolean; date?: string; added?: string } {
  const added = ADDED_RE.exec(raw);
  let title = added ? raw.replace(added[0], '').trim() : raw;
  let date: string | undefined;
  const dateMatch = /\((\d{4}-\d{2}-\d{2})\)\s*$/.exec(title);
  const done = title.includes('✅');
  if (done && dateMatch) {
    date = dateMatch[1];
    title = title.slice(0, dateMatch.index);
  }
  title = title.replace('✅', '').trim();
  return { title, done, date, added: added?.[1] };
}

function cleanLine(line: string): string {
  return line.replace(/\s+/g, ' ').trim();
}

export function parseRoadmap(roadmapMd: string): Roadmap {
  const milestones: Milestone[] = [];
  let current: Milestone | null = null;
  let lastItem: RoadmapItem | null = null;
  let section: 'goal' | 'doneWhen' | null = null;

  for (const line of roadmapMd.split(/\r?\n/)) {
    if (line.startsWith('## ')) {
      const m = MILESTONE_RE.exec(line);
      lastItem = null;
      section = null;
      if (m) {
        const { title, done, date, added } = splitTitle(m[2]);
        current = { id: m[1], title, done, doneDate: date, added, items: [], tasks: [] };
        milestones.push(current);
      } else {
        current = null; // Rozhodnutí, Otevřené otázky…
      }
      continue;
    }
    if (!current) continue;

    const cb = CHECKBOX_RE.exec(line);
    if (cb) {
      const text = cleanLine(cb[2]);
      lastItem = { text, done: cb[1] !== ' ' };
      current.items.push(lastItem);
      section = null;
      continue;
    }
    if (lastItem && /^\s{2,}\S/.test(line)) {
      lastItem.text = cleanLine(`${lastItem.text} ${line}`); // pokračování položky na dalším řádku
      continue;
    }
    lastItem = null;

    if (line.startsWith('Cíl:')) {
      current.goal = cleanLine(line.slice(4));
      section = 'goal';
    } else if (line.startsWith('**Hotovo, když:**')) {
      current.doneWhen = cleanLine(line.slice('**Hotovo, když:**'.length));
      section = 'doneWhen';
    } else if (line.trim() === '' || line.startsWith('---')) {
      section = null;
    } else if (section) {
      const key = section;
      current[key] = cleanLine(`${current[key] ?? ''} ${line}`);
    } else if (!current.goal && current.items.length === 0 && !line.startsWith('Rozpad')) {
      // M0 má místo cíle jen krátký popis
      current.goal = cleanLine(line);
    }
  }

  for (const m of milestones) {
    for (const item of m.items) {
      const added = ADDED_RE.exec(item.text);
      if (added) item.added = added[1];
    }
  }
  return { milestones };
}

/** Tasky z tabulky „Přehled a pořadí“ v M*_TASKS.md. */
export function parseTaskTable(tasksMd: string): RoadmapTask[] {
  const tasks: RoadmapTask[] = [];
  for (const line of tasksMd.split(/\r?\n/)) {
    const m = TASK_ROW_RE.exec(line);
    if (!m) continue;
    const cells = m[4].split('|').map((c) => c.trim());
    const [title = '', data = '', dependsOn = '', size = ''] = cells;
    tasks.push({ id: m[2], title, done: Boolean(m[1] || m[3]), data, dependsOn, size });
  }
  return tasks;
}

/** Celá roadmapa: milníky z ROADMAP.md, k nim tasky z `<id>_TASKS.md`. */
export function buildRoadmap(roadmapMd: string, taskFiles: Record<string, string>): Roadmap {
  const roadmap = parseRoadmap(roadmapMd);
  for (const m of roadmap.milestones) {
    const md = taskFiles[m.id];
    if (md) m.tasks = parseTaskTable(md);
  }
  return roadmap;
}

function progressOf(done: number, total: number, milestoneDone: boolean): Progress {
  if (total === 0) return { done, total, percent: milestoneDone ? 100 : 0 };
  return { done, total, percent: Math.round((done / total) * 100) };
}

/** Postup milníku: když má tasky, počítá se podle nich, jinak podle zaškrtávacích položek. */
export function milestoneProgress(m: Milestone): Progress {
  if (m.done) {
    const total = m.tasks.length || m.items.length;
    return { done: total, total, percent: 100 };
  }
  const list: { done: boolean }[] = m.tasks.length ? m.tasks : m.items;
  return progressOf(list.filter((i) => i.done).length, list.length, m.done);
}

export function itemProgress(m: Milestone): Progress {
  return progressOf(m.items.filter((i) => i.done).length, m.items.length, m.done);
}

export function overallProgress(r: Roadmap): Progress {
  let done = 0;
  let total = 0;
  for (const m of r.milestones) {
    const p = milestoneProgress(m);
    // milník bez položek (M0) počítáme jako jednu jednotku práce
    done += p.total ? p.done : p.percent === 100 ? 1 : 0;
    total += p.total || 1;
  }
  return progressOf(done, total, false);
}
