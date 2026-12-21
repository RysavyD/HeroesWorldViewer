import data from 'virtual:roadmap';
import { itemProgress, milestoneProgress, overallProgress, type Milestone, type Progress, type Roadmap } from './parse.ts';

const roadmap = data as Roadmap & { builtAt: string };

const REPO_DOCS = 'https://github.com/RysavyD/HeroesWorldViewer/blob/main/docs/';

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** Minimální inline markdown: `kód`, **tučně**, [odkaz](cíl). */
function inline(md: string): string {
  return escapeHtml(md)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text: string, href: string) => {
      const url = /^https?:/.test(href) ? href : REPO_DOCS + href;
      return `<a href="${url}" target="_blank" rel="noopener">${text}</a>`;
    });
}

function bar(p: Progress, label: string): string {
  const cls = p.percent === 100 ? 'done' : p.percent > 0 ? 'active' : 'todo';
  return `<div class="progress ${cls}" title="${p.done} z ${p.total}">
    <div class="track"><div class="fill" style="width:${p.percent}%"></div></div>
    <span class="pct">${p.percent} %</span><span class="count">${p.total ? `${escapeHtml(label)} ${p.done}/${p.total}` : ''}</span>
  </div>`;
}

function status(m: Milestone, p: Progress): { cls: string; text: string } {
  if (m.done || p.percent === 100) return { cls: 'done', text: m.doneDate ? `Hotovo ${m.doneDate}` : 'Hotovo' };
  if (p.done > 0) return { cls: 'active', text: 'Rozpracováno' };
  return { cls: 'todo', text: 'Nezačato' };
}

function renderMilestone(m: Milestone): string {
  const p = milestoneProgress(m);
  const st = status(m, p);
  const items = m.items.length
    ? `<h3>Cíle milníku</h3>
       ${m.tasks.length ? bar(itemProgress(m), 'položek') : ''}
       <ul class="items">${m.items
         .map(
           (i) => `<li class="${i.done ? 'done' : ''}"><span class="check">${i.done ? '✔' : ''}</span>
             <span>${inline(i.text)}${i.added ? ` <span class="badge new">nové ${i.added}</span>` : ''}</span></li>`,
         )
         .join('')}</ul>`
    : '';
  const tasks = m.tasks.length
    ? `<h3>Tasky</h3>
       <table class="tasks"><thead><tr><th></th><th>#</th><th>Task</th><th>Data</th><th>Závisí na</th><th>Vel.</th></tr></thead>
       <tbody>${m.tasks
         .map(
           (t) => `<tr class="${t.done ? 'done' : ''}"><td><span class="check">${t.done ? '✔' : ''}</span></td><td>${t.id}</td>
             <td>${inline(t.title)}</td><td>${inline(t.data)}</td><td>${inline(t.dependsOn)}</td><td>${inline(t.size)}</td></tr>`,
         )
         .join('')}</tbody></table>`
    : '';
  return `<details class="milestone ${st.cls}" id="${m.id}">
    <summary>
      <span class="mid">${m.id}</span>
      <span class="mtitle">${inline(m.title)}${m.added ? ` <span class="badge new">nové ${m.added}</span>` : ''}</span>
      <span class="status ${st.cls}">${st.text}</span>
      ${bar(p, m.tasks.length ? 'tasků' : 'položek')}
    </summary>
    <div class="body">
      ${m.goal ? `<p class="goal">${inline(m.goal.charAt(0).toUpperCase() + m.goal.slice(1))}</p>` : ''}
      ${tasks}
      ${items}
      ${m.doneWhen ? `<p class="donewhen"><strong>Hotovo, když:</strong> ${inline(m.doneWhen)}</p>` : ''}
    </div>
  </details>`;
}

const overall = overallProgress(roadmap);
const current = roadmap.milestones.find((m) => milestoneProgress(m).percent < 100);
document.getElementById('srcLink')!.setAttribute('href', REPO_DOCS + 'ROADMAP.md');
document.getElementById('overall')!.innerHTML = `
  ${bar(overall, 'celkem')}
  ${current ? `<p class="current">Aktuální milník: <a href="#${current.id}">${current.id} — ${inline(current.title)}</a></p>` : ''}`;
document.getElementById('milestones')!.innerHTML = roadmap.milestones.map(renderMilestone).join('');
document.getElementById('footer')!.innerHTML =
  `Vygenerováno ${new Date(roadmap.builtAt).toLocaleString('cs-CZ')}. · Kontakt: <a href="mailto:sqwert@seznam.cz">sqwert@seznam.cz</a>`;
// Rozbalený je jen jeden milník: ten z odkazu #M5, jinak aktuální (první nedokončený).
function openMilestone(id: string | undefined): void {
  const el = id ? document.getElementById(id) : null;
  if (el instanceof HTMLDetailsElement) el.open = true;
}
openMilestone(location.hash.slice(1) || current?.id);
window.addEventListener('hashchange', () => openMilestone(location.hash.slice(1)));
