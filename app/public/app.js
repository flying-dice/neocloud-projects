const app = new Framework7({
  el: '#app',
  name: 'Projects',
  theme: 'ios',
  darkMode: 'auto',
  panel: { visibleBreakpoint: 900 },
});
app.views.create('.view-main');

const statuses = { todo: 'To Do', doing: 'In Progress', done: 'Done' };
const priorities = { high: 0, medium: 1, low: 2 };
const tags = { high: '↑ High', medium: '− Medium', low: '↓ Low', task: 'Task', bug: 'Bug', story: 'Story' };
const state = { projects: [], issues: [], pages: [], project: null, tab: 'Board', error: '' };
const workspace = document.querySelector('#workspace');
const library = document.querySelector('#project-list');
let editor = null;
let dragging = null;
let deferredAgentRefresh = false;

const escape = (text) => String(text ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[c]);

async function api(path, method = 'GET', body) {
  const response = await fetch(`api/${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (response.status === 204) return;
  const answer = await response.json();
  if (!response.ok) throw Object.assign(new Error(answer.error || 'Projects did not answer.'), { status: response.status });
  return answer;
}

function toast(text, undo) {
  const options = { text, closeTimeout: 5200 };
  if (undo) {
    options.closeButton = true;
    options.closeButtonText = 'Undo';
    options.on = { closeButtonClick: undo };
  }
  app.toast.create(options).open();
}

async function refresh({ renderError = true } = {}) {
  try {
    const next = await api('workspace');
    if (JSON.stringify(next) === JSON.stringify({ projects: state.projects, issues: state.issues, pages: state.pages }) && !state.error) return;
    state.error = '';
    Object.assign(state, next);
    if (!state.projects.some(project => project.id === state.project)) state.project = state.projects[0]?.id ?? null;
    render();
    if (editor?.record) {
      const current = state.pages.find(page => page.id === editor.record.id);
      const notice = editor.el.querySelector('.editor-notice');
      if (!current) {
        notice.textContent = 'This page was deleted elsewhere. You can copy your draft.';
        notice.hidden = false;
      } else if (current.revision !== editor.revision) {
        notice.textContent = 'This page changed elsewhere. Saving again replaces its text with your draft.';
        notice.hidden = false;
        editor.revision = current.revision;
      }
    } else if (editor?.issue && !state.issues.some(issue => issue.id === editor.issue.id)) {
      editor.close(true);
      toast('This issue was deleted elsewhere.');
    }
  } catch (failure) {
    if (!renderError) return;
    state.error = failure.message;
    render();
  }
}

function projectIssues(id) {
  return state.issues.filter(issue => issue.project_id === id);
}

function icon(name) {
  return `<i class="f7-icons" aria-hidden="true">${name}</i>`;
}

function issueCard(issue) {
  return `<article class="card issue-card" draggable="true" data-issue="${issue.id}">
    <div class="card-content">
      <button class="issue-main" data-action="issue" data-id="${issue.id}">
        <div class="issue-key">${escape(issue.key)}</div>
        <div class="issue-name">${escape(issue.title)}</div>
      </button>
      <div class="issue-tags">
        <span class="chip ${issue.priority}"><span class="chip-label">${tags[issue.priority]}</span></span>
        <span class="chip"><span class="chip-label">${tags[issue.type]}</span></span>
        <button class="button issue-actions" data-action="move" data-id="${issue.id}" aria-label="Move ${escape(issue.key)}">${icon('ellipsis')}</button>
      </div>
    </div>
  </article>`;
}

function render() {
  const oldScroll = workspace.querySelector('.board')?.scrollLeft || 0;
  library.innerHTML = `<ul>${state.projects.map(project => {
    const count = projectIssues(project.id).filter(issue => issue.status !== 'done').length;
    return `<li><button class="item-content list-button ${state.project === project.id ? 'project-selected' : ''}"
      data-action="project" data-id="${project.id}" aria-current="${project.id === state.project}">
      <span class="item-media project-list-mark">${icon('square_grid_2x2')}</span><span class="item-inner">
      <span class="item-title project-name">${escape(project.name)}</span><span class="item-after">${escape(project.key)} · ${count}</span></span></button></li>`;
  }).join('')}</ul>`;
  document.querySelector('.navbar .right [data-action="new-issue"]').hidden = !state.project;
  const warning = state.error ? `<div class="block block-strong" role="alert">${escape(state.error)}
    <button class="button" data-action="reload">Try Again</button></div>` : '';
  const project = state.projects.find(record => record.id === state.project);
  if (!project) {
    workspace.innerHTML = `${warning}<div class="block block-strong inset">
      <h1>${state.error ? 'Projects Didn’t Load' : 'No Projects'}</h1>
      <button class="button button-fill" data-action="new-project">New Project</button></div>`;
    return;
  }
  const issues = projectIssues(project.id);
  const open = issues.filter(issue => issue.status !== 'done').length;
  const primaryAction = state.tab === 'Pages' ? 'new-page' : 'new-issue';
  workspace.innerHTML = `${warning}<section class="project-header">
    <div class="project-title">
      <span class="project-tile">${icon('square_grid_2x2_fill')}</span>
      <div><h1>${escape(project.name)}</h1><p class="meta">${escape(project.key)} · ${open} open · ${issues.length - open} done</p></div>
      <button class="button button-fill add-wide" data-action="${primaryAction}">${icon('plus')} ${state.tab === 'Pages' ? 'New Page' : 'Add Issue'}</button>
      <button class="button" data-action="delete-project" aria-label="Delete project">${icon('ellipsis_circle')}</button>
    </div>
    <div class="segmented segmented-strong" role="group" aria-label="Project view">
      ${['Board', 'Issues', 'Pages'].map(tab => `<button class="button ${state.tab === tab ? 'button-active' : ''}"
        aria-pressed="${state.tab === tab}" data-action="tab" data-tab="${tab}">${tab}</button>`).join('')}
    </div>
    </section>${state.tab === 'Board' ? board(issues) : state.tab === 'Issues' ? listing(issues) : pageTree(project.id)}`;
  if (oldScroll && workspace.querySelector('.board')) workspace.querySelector('.board').scrollLeft = oldScroll;
}

function board(issues) {
  return `<section class="board" aria-label="Issue board">${Object.entries(statuses).map(([status, title]) => {
    const column = issues.filter(issue => issue.status === status)
      .sort((a, b) => priorities[a.priority] - priorities[b.priority] || a.id - b.id);
    return `<section class="lane" data-status="${status}" aria-label="${title}">
      <div class="lane-header"><h2>${title}</h2><span class="lane-count">${column.length}</span></div>
      ${column.length ? column.map(issueCard).join('') : '<p class="meta">No Issues</p>'}</section>`;
  }).join('')}</section>`;
}

function listing(issues) {
  return `<section class="listing"><div class="list list-strong inset"><ul>
    ${issues.map(issue => `<li><button class="item-link item-content list-button" data-action="issue" data-id="${issue.id}">
      <span class="item-inner"><span class="item-title">${escape(issue.key)} · ${escape(issue.title)}</span>
      <span class="item-after">${statuses[issue.status]}</span></span></button></li>`).join('') || '<li class="item-content">No Issues</li>'}
  </ul></div></section>`;
}

function pageTree(project) {
  const pages = state.pages.filter(page => page.project_id === project);
  function branch(parent, depth) {
    return pages.filter(page => page.parent_id === parent).map(page => {
      const children = pages.filter(node => node.parent_id === page.id).length;
      return `<li><button class="item-content list-button" style="padding-inline-start:${Math.min(depth, 10) * 16 + 16}px" data-action="page" data-id="${page.id}">
        <span class="item-media">${icon('doc_text')}</span><span class="item-inner">
        <span class="item-title"><span class="row-title">${escape(page.title)}</span><small>${escape(page.body.split('\n')[0])}</small></span>
        <span class="item-after">${children ? `${children} subpages` : new Date(page.updated).toLocaleDateString()}</span>
      </span></button></li>${branch(page.id, depth + 1)}`;
    }).join('');
  }
  return `<section class="listing"><div class="block"><button class="button button-fill" data-action="new-page">New Page</button></div>
    ${pages.length ? `<div class="list list-strong inset"><ul>${branch(null, 0)}</ul></div>` : '<div class="block"><h2>No Pages</h2><p>Name one above, and write it.</p></div>'}</section>`;
}

function openForm(title, fields, save, { remove, subpage, record, issue, initiallyEditing = true } = {}) {
  const popup = app.popup.create({
    closeByBackdropClick: false,
    closeOnEscape: false,
    content: `<div class="popup"><div class="view"><div class="page"><div class="navbar">
      <div class="navbar-inner"><div class="left"><button type="button" class="link cancel-form">Cancel</button></div>
      <div class="title">${escape(title)}</div><div class="right"></div></div></div>
      <div class="page-content">
        <div class="block block-strong inset editor-notice" role="status" hidden></div>
        <form class="editor-form">
          <div class="list list-strong list-dividers-ios inset"><ul>${fields}</ul></div>
          <div class="block buttons-row"><button class="button button-fill save-form" ${initiallyEditing ? '' : 'type="button"'}>${initiallyEditing ? 'Save' : 'Edit'}</button>
            ${subpage ? '<button type="button" class="button add-subpage">Add Subpage</button>' : ''}
            ${remove ? '<button type="button" class="button color-red delete-form">Delete</button>' : ''}
          </div>
        </form>
      </div>
      </div></div></div>`,
    on: { closed(instance) { if (editor === instance) editor = null; instance.destroy(); } },
  });
  editor = popup;
  popup.record = record;
  popup.issue = issue;
  popup.revision = record?.revision;
  const form = popup.el.querySelector('form');
  if (!initiallyEditing) {
    for (const input of form.elements) {
      if (input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement) input.readOnly = true;
    }
    popup.el.querySelector('.save-form').addEventListener('click', function beginEdit() {
      for (const input of form.elements) if (input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement) input.readOnly = false;
      this.textContent = 'Save';
      this.type = 'submit';
      this.removeEventListener('click', beginEdit);
      form.querySelector('textarea')?.focus();
    });
  }
  const initial = JSON.stringify(Array.from(new FormData(form)));
  popup.el.querySelector('.cancel-form').onclick = () => {
    if (JSON.stringify(Array.from(new FormData(form))) === initial) popup.close();
    else app.dialog.confirm('Discard changes?', () => popup.close());
  };
  if (remove) popup.el.querySelector('.delete-form').onclick = () => remove(popup);
  if (subpage) popup.el.querySelector('.add-subpage').onclick = () => { popup.close(); subpage(); };
  form.onsubmit = async event => {
    event.preventDefault();
    const action = form.querySelector('.save-form');
    const notice = popup.el.querySelector('.editor-notice');
    action.disabled = true;
    try {
      await save(Object.fromEntries(new FormData(form)), popup);
      popup.close();
      await refresh();
    } catch (failure) {
      notice.textContent = failure.message;
      notice.hidden = false;
      if (failure.status === 409 && popup.record) await refresh();
    } finally {
      action.disabled = false;
    }
  };
  popup.open();
  return popup;
}

function field(label, name, value = '', { length, area = false, placeholder = '', options } = {}) {
  const control = area
    ? `<textarea name="${name}" maxlength="${length}" placeholder="${escape(placeholder)}">${escape(value)}</textarea>`
    : options
      ? `<select name="${name}">${Object.entries(options).map(([key, label]) => `<option value="${key}" ${value === key ? 'selected' : ''}>${label}</option>`).join('')}</select>`
      : `<input name="${name}" type="text" maxlength="${length}" value="${escape(value)}" placeholder="${escape(placeholder)}" required>`;
  return `<li class="item-content item-input"><label class="item-inner"><span class="item-title item-label">${label}</span>
    <span class="item-input-wrap">${control}</span></label></li>`;
}

function removeRecord(path, description, popup) {
  app.dialog.confirm(description, async () => {
    try {
      await api(path, 'DELETE');
      popup?.close();
      await refresh();
    } catch (failure) { toast(failure.message); }
  });
}

function projectForm() {
  openForm('New Project',
    field('Name', 'name', '', { length: 60, placeholder: 'Website' }) +
    field('Key', 'key', '', { length: 5, placeholder: 'WEB' }),
    async body => {
      const project = await api('projects', 'POST', body);
      state.project = project.id;
      state.tab = 'Board';
    });
}

function issueForm(issue) {
  openForm(issue ? issue.key : 'New Issue',
    field('Title', 'title', issue?.title, { length: 200, placeholder: 'Fix the footer links' }) +
    field('Status', 'status', issue?.status, { options: statuses }) +
    field('Type', 'type', issue?.type, { options: { task: 'Task', bug: 'Bug', story: 'Story' } }) +
    field('Priority', 'priority', issue?.priority || 'medium', { options: { high: 'High', medium: 'Medium', low: 'Low' } }) +
    field('Description', 'description', issue?.description, { length: 5000, area: true }),
    body => api(issue ? `issues/${issue.id}` : `projects/${state.project}/issues`, issue ? 'PATCH' : 'POST', body),
    issue ? { issue, remove: popup => removeRecord(`issues/${issue.id}`, `Delete “${escape(issue.key)}”?`, popup) } : {});
}

function pageForm(page, parent) {
  openForm(page ? page.title : 'New Page',
    field('Title', 'title', page?.title, { length: 120, placeholder: 'Design' }) +
    field('Text', 'body', page?.body, { length: 20000, area: true, placeholder: 'Start writing' }),
    (body, popup) => api(page ? `pages/${page.id}` : `projects/${state.project}/pages`,
      page ? 'PATCH' : 'POST', { ...body, ...(page ? { revision: popup.revision } : { parent_id: parent || 0 }) }),
    page ? {
      record: page,
      initiallyEditing: false,
      subpage: () => pageForm(null, page.id),
      remove: popup => removeRecord(`pages/${page.id}`, `Delete “${escape(page.title)}”? Its subpages are deleted with it.`, popup),
    } : {});
}

async function moveIssue(issue, status, undo = false) {
  if (issue.status === status) return;
  try {
    await api('agent/move', 'POST', { key: issue.key, status });
    await refresh();
    toast(`Moved to ${statuses[status]}`, undo ? null : () => moveIssue({ ...issue, status }, issue.status, true));
  } catch (failure) {
    state.error = failure.message;
    render();
  }
}

document.addEventListener('click', event => {
  const control = event.target.closest('[data-action]');
  if (!control) return;
  const id = Number(control.dataset.id);
  const issue = state.issues.find(record => record.id === id);
  switch (control.dataset.action) {
    case 'reload': refresh(); break;
    case 'project':
      state.project = id; state.tab = 'Board'; app.panel.close(); render(); break;
    case 'tab':
      state.tab = control.dataset.tab; render(); break;
    case 'new-project': projectForm(); break;
    case 'delete-project': {
      const project = state.projects.find(record => record.id === state.project);
      app.actions.create({ buttons: [[{ text: 'Delete Project', color: 'red',
        onClick: () => removeRecord(`projects/${project.id}`, `Delete “${escape(project.name)}”? Its issues and its pages are deleted with it.`),
      }], [{ text: 'Cancel', bold: true }]] }).open();
      break;
    }
    case 'new-issue': if (state.project) issueForm(); break;
    case 'issue': if (issue) issueForm(issue); break;
    case 'move':
      if (issue) app.actions.create({ buttons: [
        Object.entries(statuses).filter(([key]) => key !== issue.status).map(([key, name]) => ({
          text: `Move to ${name}`, onClick: () => moveIssue(issue, key),
        })), [{ text: 'Cancel', bold: true }],
      ] }).open();
      break;
    case 'new-page': pageForm(); break;
    case 'page': {
      const page = state.pages.find(record => record.id === id);
      if (page) pageForm(page);
      break;
    }
  }
});

workspace.addEventListener('dragstart', event => {
  const card = event.target.closest('[data-issue]');
  if (!card) return;
  dragging = state.issues.find(issue => issue.id === Number(card.dataset.issue));
  event.dataTransfer.setData('text/plain', dragging.key);
  event.dataTransfer.effectAllowed = 'move';
  card.style.opacity = '.45';
});
workspace.addEventListener('dragend', () => {
  dragging = null;
  for (const card of workspace.querySelectorAll('[data-issue]')) card.style.opacity = '';
  for (const lane of workspace.querySelectorAll('.target')) lane.classList.remove('target');
  if (deferredAgentRefresh) { deferredAgentRefresh = false; refresh(); }
});
workspace.addEventListener('dragover', event => {
  const lane = event.target.closest('[data-status]');
  if (!lane || !dragging || lane.dataset.status === dragging.status) return;
  event.preventDefault();
  for (const prior of workspace.querySelectorAll('.target')) prior.classList.remove('target');
  lane.classList.add('target');
});
workspace.addEventListener('drop', event => {
  const lane = event.target.closest('[data-status]');
  if (!lane || !dragging) return;
  event.preventDefault();
  moveIssue(dragging, lane.dataset.status);
});
window.addEventListener('online', () => refresh());
setInterval(() => {
  if (!document.hidden) {
    if (dragging) deferredAgentRefresh = true;
    else refresh({ renderError: false });
  }
}, 5000);
refresh();
