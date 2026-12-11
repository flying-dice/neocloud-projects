import { observeWorkspaceBreakpointFocus } from './uikit.js';
import './vendor/markdown-it.min.js';

const markdown = window.markdownit({ html: false, breaks: true });
const statuses = { todo: 'To Do', doing: 'In Progress', done: 'Done' };
const priorities = { high: 'High', medium: 'Medium', low: 'Low' };
const priorityOrder = Object.keys(priorities);
const types = { task: 'Task', bug: 'Bug', story: 'Story' };
const statusIcons = { todo: 'circle-dashed', doing: 'clock', done: 'check-circle' };
const priorityIcons = { high: 'arrow-up', medium: 'minus', low: 'arrow-down' };
const typeIcons = { task: 'check-square', bug: 'bug', story: 'file-text' };
const tabs = ['Board', 'Issues', 'Pages'];
const state = { projects: [], issues: [], pages: [], project: null, tab: 'Board', error: '', loaded: false };
const root = document.querySelector('#app');
const workspace = document.querySelector('#workspace');
const library = document.querySelector('#project-list');
const editorDialog = document.querySelector('#editor');
const promptDialog = document.querySelector('#prompt');
const wide = matchMedia('(min-width: 900px)');
const overlayWidth = matchMedia('(min-width: 700px)');
let editor = null;
let dragging = null;
let refreshId = 0;
let toastTimer;

const escape = text => String(text ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[c]);
const find = (records, id) => records.find(record => record.id === id);
const projectIssues = id => state.issues.filter(issue => issue.project_id === id);
const projectPages = id => state.pages.filter(page => page.project_id === id);
const date = value => value ? new Date(value).toLocaleDateString() : '';
const byTestId = id => (id ? document.querySelector(`[data-testid="${CSS.escape(id)}"]`) : null);

async function api(path, method = 'GET', body) {
  const response = await fetch(new URL(`api/${path}`, location.href), {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (response.status === 204) return;
  const answer = await response.json().catch(() => null);
  if (!response.ok || !answer) {
    throw Object.assign(new Error(answer?.error || 'Projects did not answer.'), { status: response.status });
  }
  return answer;
}

function icon(name, size = 18) {
  return `<ui-image-view image="${name}" point-size="${size}" aria-hidden="true"></ui-image-view>`;
}

function control({ label, action, test = action, image, id, classes = '', text = label }) {
  return `<ui-button configuration="plain" class="${classes}" ${image ? `image="${image}"` : ''}
    data-action="${action}" data-testid="${test}" ${id === undefined ? '' : `data-id="${id}"`}
    aria-label="${escape(label)}">${escape(text)}</ui-button>`;
}

function toast(text, undo) {
  const notice = document.querySelector('.toast');
  clearTimeout(toastTimer);
  notice.replaceChildren(document.createTextNode(text));
  notice.hidden = false;
  if (undo) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Undo';
    button.dataset.testid = 'undo-move';
    button.onclick = () => {
      button.remove();
      undo();
    };
    notice.append(button);
  }
  toastTimer = setTimeout(() => { notice.hidden = true; }, 10000);
}

function setLibrary(open, focus = true) {
  if (wide.matches) open = false;
  root.classList.toggle('show-primary', open);
  const toggle = byTestId('sidebar-toggle');
  toggle.setAttribute('aria-expanded', String(open));
  const overlay = open && overlayWidth.matches;
  root.querySelector('.workspace-pane').inert = overlay;
  if (focus) (open ? byTestId('sidebar-back') : toggle).focus();
}

function describeProject(project) {
  return ['squares-four', 'stack', 'user-square'][(project.id - 1) % 3];
}

function badge(kind, value, glyph, text) {
  return `<span class="badge ${kind}-${value}">${icon(glyph, 14)}${text}</span>`;
}

function issueCard(issue) {
  const label = escape(`${issue.key}, ${issue.title}, ${priorities[issue.priority]}, ${types[issue.type]}, ${statuses[issue.status]}`);
  return `<article class="issue-card" draggable="true" data-issue="${issue.id}" data-testid="issue-card-${escape(issue.key)}">
    <button class="issue-main" data-action="issue" data-id="${issue.id}" data-testid="open-issue-${escape(issue.key)}" aria-label="${label}">
      <span class="issue-key">${escape(issue.key)}</span>
      <span class="issue-name">${escape(issue.title)}</span>
      <span class="issue-tags">
        ${badge('priority', issue.priority, priorityIcons[issue.priority], priorities[issue.priority])}
        ${badge('type', issue.type, typeIcons[issue.type], types[issue.type])}
      </span>
    </button>
    ${control({ label: `Move ${issue.key}`, action: 'move', id: issue.id, test: `issue-actions-${escape(issue.key)}`,
      image: 'dots-three', text: '', classes: 'issue-actions' })}
  </article>`;
}

function board(issues) {
  return `<section class="board" aria-label="Issue board" data-testid="project-board">${Object.entries(statuses).map(([status, title]) => {
    const column = issues.filter(issue => issue.status === status)
      .sort((a, b) => priorityOrder.indexOf(a.priority) - priorityOrder.indexOf(b.priority) || a.id - b.id);
    return `<section class="lane" data-status="${status}" aria-label="${title}" data-testid="lane-${status}">
      <div class="lane-header"><h2>${icon(statusIcons[status], 19)}${title}</h2><span class="lane-count">${column.length}</span></div>
      ${column.length ? column.map(issueCard).join('') : '<p class="meta lane-empty">No Issues</p>'}</section>`;
  }).join('')}</section>`;
}

function listing(issues) {
  return `<section class="listing" data-testid="project-issues">
    <p class="meta">${issues.length} issues, oldest first</p>
    ${issues.length ? `<ul class="rows">${issues.map(issue => `<li><button class="row" data-action="issue" data-id="${issue.id}" data-testid="list-issue-${escape(issue.key)}">
      ${icon(typeIcons[issue.type])}<span class="row-title"><strong>${escape(issue.title)}</strong><small>${escape(issue.key)} · ${statuses[issue.status]}</small></span>
      ${badge('priority', issue.priority, priorityIcons[issue.priority], priorities[issue.priority])}</button></li>`).join('')}</ul>`
    : '<h2>No Issues</h2><p>Use Add Issue to create one.</p>'}</section>`;
}

function pageTree(project) {
  const pages = projectPages(project);
  function branch(parent, parents = []) {
    return pages.filter(page => page.parent_id === parent).map(page => {
      const children = pages.filter(node => node.parent_id === page.id).length;
      const trail = parents.length ? `<small>In ${escape([...parents, page.title].join(' › '))}</small>` : '';
      return `<li><button class="row" style="--indent:${Math.min(parents.length, 8) * 10}px" data-action="page" data-id="${page.id}" data-testid="page-${page.id}">
        ${icon('file-text')}<span class="row-title"><strong>${escape(page.title)}</strong>${trail}
        <small>${escape(page.body.split('\n')[0])}</small><small>${date(page.updated)}${children ? ` · ${children} subpages` : ''}</small></span></button></li>
        ${branch(page.id, [...parents, page.title])}`;
    }).join('');
  }
  return `<section class="listing" data-testid="project-pages">
    ${pages.length ? `<p class="meta">${pages.length} pages</p><ul class="rows">${branch(null)}</ul>` : '<h2>No Pages</h2><p>Name a new page, and write it.</p>'}</section>`;
}

function render({ restoreFocus = true } = {}) {
  const focused = document.activeElement?.dataset.testid;
  const focusedTab = document.activeElement?.shadowRoot?.activeElement?.dataset.index;
  const oldScroll = workspace.querySelector('.board')?.scrollLeft || 0;
  const project = find(state.projects, state.project);
  const compactAdd = byTestId('compact-add');
  const pages = state.tab === 'Pages';
  compactAdd.hidden = !project;
  compactAdd.dataset.action = pages ? 'new-page' : 'new-issue';
  compactAdd.setAttribute('aria-label', pages ? 'New page' : 'Add issue');
  root.querySelector('.library-count').textContent = `${state.projects.length} ${state.projects.length === 1 ? 'project' : 'projects'}`;
  library.innerHTML = state.error && !state.projects.length
    ? '<p class="library-empty">Projects Didn’t Load</p><button class="plain-action" data-action="reload" data-testid="retry-projects">Try Again</button>'
    : `<ul class="ui-list">${state.projects.map(project => {
      const count = projectIssues(project.id).filter(issue => issue.status !== 'done').length;
      const current = state.project === project.id;
      return `<li><button class="ui-list-row ui-list-row--sidebar project-row ${current ? 'selected' : ''}" data-action="project" data-id="${project.id}"
        data-testid="project-${escape(project.key)}" aria-current="${current}" aria-label="${escape(`${project.name}, ${project.key}, ${count} open`)}">
        <span class="project-glyph" data-color="${(project.id - 1) % 8}">${icon(describeProject(project))}</span>
        <span class="project-name">${escape(project.name)}</span><span class="meta">${count}</span>
      </button></li>`;
    }).join('')}</ul>`;

  const warning = state.error ? `<div class="warning" role="alert" data-testid="workspace-error">${escape(state.error)}
    <button data-action="reload" data-testid="retry-workspace">Try Again</button></div>` : '';
  if (!state.loaded && !state.error) {
    workspace.innerHTML = '<p class="empty" role="status">Loading projects…</p>';
  } else if (!project) {
    workspace.innerHTML = `${warning}<section class="empty">
      <h1>${state.error ? 'Projects Didn’t Load' : 'No Projects'}</h1>
      ${control({ label: 'New Project', action: 'new-project', test: 'new-project-empty', classes: 'primary' })}</section>`;
  } else {
    const issues = projectIssues(project.id);
    const open = issues.filter(issue => issue.status !== 'done').length;
    const action = pages ? 'new-page' : 'new-issue';
    const name = pages ? 'New Page' : 'Add Issue';
    workspace.innerHTML = `${warning}<section class="project-header">
      <div class="project-heading">
        <span class="project-tile" data-color="${(project.id - 1) % 8}">${icon(describeProject(project) === 'squares-four' ? 'squares-four-fill' : describeProject(project), 26)}</span>
        <div class="heading-copy"><h1 tabindex="-1" data-testid="project-title">${escape(project.name)}</h1>
          <p class="meta">${escape(project.key)} · ${open} open · ${issues.length - open} done</p></div>
        ${control({ label: name, action, test: 'wide-add', image: 'plus', classes: 'primary wide-add' })}
        ${control({ label: 'Project actions', action: 'project-menu', image: 'dots-three', text: '', classes: 'project-actions' })}
      </div>
      <ui-segmented-control items="Board,Issues,Pages" selected-segment-index="${tabs.indexOf(state.tab)}" aria-label="Project view" data-testid="project-tabs"></ui-segmented-control>
    </section>${state.tab === 'Board' ? board(issues) : state.tab === 'Issues' ? listing(issues) : pageTree(project.id)}`;
    const segment = byTestId('project-tabs');
    segment.addEventListener('valueChanged', event => {
      state.tab = tabs[event.detail.selectedSegmentIndex];
      render({ restoreFocus: false });
      focusTab(tabs.indexOf(state.tab));
    });
    segment.updateComplete.then(() => {
      const buttons = [...segment.shadowRoot.querySelectorAll('[role="tab"]')];
      const rules = document.createElement('style');
      rules.textContent = '.seg:focus-visible { outline: 2px solid var(--accent); outline-offset: -4px; border-radius: 99px }';
      segment.shadowRoot.append(rules);
      buttons.forEach((button, index) => {
        button.dataset.testid = `project-view-${tabs[index].toLowerCase()}`;
        button.tabIndex = state.tab === tabs[index] ? 0 : -1;
        button.addEventListener('click', event => { if (event.detail === 0) segment.select(index); });
        button.addEventListener('keydown', event => {
          const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
          if (step) {
            event.preventDefault();
            segment.select((index + step + tabs.length) % tabs.length);
          }
        });
      });
    });
    if (workspace.querySelector('.board')) workspace.querySelector('.board').scrollLeft = oldScroll;
  }
  if (restoreFocus) {
    if (focusedTab !== undefined) focusTab(Number(focusedTab));
    else if (focused && !editor && !promptDialog.open) byTestId(focused)?.focus({ preventScroll: true });
  }
}

async function focusTab(index) {
  const segment = byTestId('project-tabs');
  if (!segment) return;
  await segment.updateComplete;
  segment.shadowRoot.querySelector(`[data-index="${index}"]`)?.focus({ preventScroll: true });
}

async function refresh({ renderError = true } = {}) {
  const id = ++refreshId;
  try {
    const next = await api('workspace');
    if (id !== refreshId) return;
    const changed = !['projects', 'issues', 'pages'].every(key => JSON.stringify(next[key]) === JSON.stringify(state[key]));
    if (changed || state.error || !state.loaded) {
      Object.assign(state, next, { error: '', loaded: true });
      if (!find(state.projects, state.project)) {
        state.project = state.projects[0]?.id ?? null;
        state.tab = 'Board';
      }
      render();
    }
    if (editor?.page) {
      const current = find(state.pages, editor.page.id);
      if (!current) editor.notice('This page was deleted elsewhere. You can copy your draft.');
      else if (current.revision !== editor.revision && !editor.saving) {
        editor.notice('This page changed elsewhere. Saving replaces its text with your draft.');
        editor.revision = current.revision;
        editor.stale = true;
      }
    } else if (editor?.issue && !find(state.issues, editor.issue.id) && !editor.saving) {
      closeEditor();
      toast('This issue was deleted elsewhere.');
    } else if (readerPage !== null) {
      const current = find(state.pages, readerPage);
      if (current) renderReader(current);
      else closeReader();
    }
  } catch (failure) {
    if (id !== refreshId || !renderError) return;
    state.error = failure.message;
    render();
  }
}

let readerPage = null;
let readerTrigger = null;

function closeDialog(dialog, trigger) {
  dialog.close();
  if (trigger?.isConnected && trigger.getClientRects().length) trigger.focus();
  else byTestId(trigger?.dataset.testid)?.focus();
}

function confirmAction(title, message, actions) {
  const trigger = document.activeElement;
  promptDialog.innerHTML = `<header class="dialog-header"><h2 id="prompt-title">${escape(title)}</h2></header>
    ${message ? `<p class="dialog-message">${escape(message)}</p>` : ''}
    <div class="dialog-actions">${actions.map(({ label, danger, test }, i) => `<button type="button" class="${danger ? 'danger' : 'plain-action'}"
      data-choice="${i}" data-testid="${test || 'dialog-cancel'}">${escape(label)}</button>`).join('')}</div>`;
  for (const button of promptDialog.querySelectorAll('[data-choice]')) {
    button.onclick = () => {
      const action = actions[Number(button.dataset.choice)];
      closeDialog(promptDialog, trigger);
      action.run?.();
    };
  }
  promptDialog.oncancel = event => {
    event.preventDefault();
    closeDialog(promptDialog, trigger);
  };
  promptDialog.showModal();
  (promptDialog.querySelector('[data-testid="dialog-cancel"]') || promptDialog.querySelector('button')).focus();
}

function field(label, name, value = '', { length, area = false, placeholder = '', options } = {}) {
  const attributes = `name="${name}" data-testid="field-${name}" aria-describedby="editor-notice"
    ${length ? `data-limit="${length}"` : ''} ${placeholder ? `placeholder="${escape(placeholder)}"` : ''}`;
  const element = area
    ? `<textarea ${attributes}>${escape(value)}</textarea>`
    : options
      ? `<select ${attributes}>${Object.entries(options).map(([key, name]) => `<option value="${key}" ${value === key ? 'selected' : ''}>${name}</option>`).join('')}</select>`
      : `<input ${attributes} value="${escape(value)}" ${name === 'key' ? 'autocapitalize="characters" spellcheck="false" maxlength="5"' : ''}>`;
  return `<label class="field field-${name}"><span>${label}</span>${element}</label>`;
}

function closeEditor() {
  const prior = editor;
  editor = null;
  closeDialog(editorDialog, prior.trigger);
  prior.returnTo?.();
}

function leaveEditor() {
  if (!editor || editor.saving) return;
  if (!editor.dirty()) {
    closeEditor();
    return;
  }
  confirmAction('You have unsaved changes', '', [
    { label: 'Keep Editing' },
    { label: 'Discard Changes', test: 'discard-changes', danger: true, run: closeEditor },
  ]);
}

function openForm(title, fields, save, { submit = 'Save', page, trigger, returnTo, onSaved, remove, back = 'Cancel',
  configure, issue, validate = () => '' } = {}) {
  trigger ||= document.activeElement;
  editorDialog.className = page ? 'page-editor' : 'form-dialog';
  editorDialog.innerHTML = `<header class="dialog-header">
    <button type="button" class="plain-action editor-cancel" data-testid="editor-cancel">${escape(back)}</button>
    <h2 id="editor-title">${escape(title)}</h2></header>
    <form novalidate class="editor-form">${fields}
      <p id="editor-notice" role="status" data-testid="editor-notice" hidden></p>
      <div class="dialog-actions">${remove ? '<button type="button" class="danger" data-testid="editor-delete">Delete</button>' : ''}
      <button type="submit" class="primary-action" data-testid="editor-save">${escape(submit)}</button></div>
    </form>`;
  const form = editorDialog.querySelector('form');
  const inputs = [...form.querySelectorAll('[name]')];
  const values = () => Object.fromEntries(new FormData(form));
  const initial = JSON.stringify(values());
  const action = byTestId('editor-save');
  const notice = (text, failed = false) => {
    const node = byTestId('editor-notice');
    node.textContent = text;
    node.hidden = !text;
    node.classList.toggle('failure', failed);
  };
  const currentEditor = { page, issue, revision: page?.revision, trigger, returnTo, saving: false, stale: false, notice,
    dirty: () => JSON.stringify(values()) !== initial };
  editor = currentEditor;
  const validation = () => {
    const oversized = inputs.find(input => input.dataset.limit && Array.from(input.value).length > Number(input.dataset.limit));
    if (oversized) {
      const name = oversized.name === 'body' ? 'Text' : oversized.name === 'description' ? 'Description' : oversized.name === 'name' ? 'A name' : 'A title';
      return `${name} is at most ${oversized.dataset.limit} characters.`;
    }
    return validate(values());
  };
  function update() {
    const problem = validation();
    action.disabled = currentEditor.saving || !currentEditor.dirty() || !!problem;
    const stale = currentEditor.page && find(state.pages, currentEditor.page.id)?.revision !== currentEditor.revision;
    if (!stale && !currentEditor.stale) notice(problem);
  }
  form.addEventListener('input', update);
  configure?.(form, update);
  byTestId('editor-cancel').onclick = leaveEditor;
  if (remove) byTestId('editor-delete').onclick = () => { if (!currentEditor.saving) remove(); };
  editorDialog.oncancel = event => {
    event.preventDefault();
    leaveEditor();
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (action.disabled) return;
    currentEditor.saving = true;
    action.disabled = true;
    try {
      const saved = await save(values(), currentEditor);
      currentEditor.returnTo = null;
      closeEditor();
      await refresh();
      onSaved?.(saved);
    } catch (failure) {
      currentEditor.saving = false;
      update();
      notice(failure.message, true);
      if (failure.status === 409 && page) {
        await refresh();
        const latest = find(state.pages, page.id);
        if (latest) {
          notice('This page changed elsewhere. Review this draft before choosing Save again.', true);
          currentEditor.revision = latest.revision;
          currentEditor.stale = true;
        }
      }
    }
  };
  update();
  if (!editorDialog.open) editorDialog.showModal();
  inputs[0]?.focus();
}

function projectForm(trigger) {
  openForm('New Project',
    field('Name', 'name', '', { length: 60, placeholder: 'Website' }) +
    field('Key', 'key', '', { length: 5, placeholder: 'WEB' }),
    async body => {
      const project = await api('projects', 'POST', body);
      state.project = project.id;
      state.tab = 'Board';
      setLibrary(false, false);
      return project;
    }, {
      trigger, submit: 'Add',
      validate: ({ name, key }) => !name.trim() ? 'A project needs a name.'
        : /^[A-Z][A-Z0-9]{1,4}$/.test(key) ? '' : 'A key is two to five letters or digits, a letter first, like WEB.',
      configure(form, update) {
        const { name, key } = form.elements;
        let customKey = false;
        key.oninput = () => { customKey = true; key.value = key.value.toUpperCase(); };
        name.oninput = () => {
          if (!customKey) key.value = name.value.toUpperCase().trim().replace(/^[^A-Z]+|[^A-Z0-9]/g, '').slice(0, 5);
          update();
        };
      },
      onSaved: () => byTestId('project-title')?.focus(),
    });
}

function shortened(value) {
  const chars = Array.from(value);
  return chars.length <= 75 ? value : chars.slice(0, 37).join('') + '…' + chars.slice(-35).join('');
}

function removeRecord(path, name, message, onDeleted) {
  confirmAction(`Delete “${shortened(name)}”?`, message, [
    { label: 'Cancel' },
    { label: 'Delete', test: 'confirm-delete', danger: true, run: async () => {
      try {
        await api(path, 'DELETE');
        onDeleted?.();
        await refresh();
        toast('Deleted');
      } catch (failure) {
        if (editor) editor.notice(failure.message, true);
        else toast(failure.message);
      }
    } },
  ]);
}

function issueForm(issue, trigger) {
  const previousStatus = issue?.status;
  openForm(issue ? issue.key : 'New Issue',
    field('Title', 'title', issue?.title, { length: 200, placeholder: 'Fix the footer links' }) +
    field('Status', 'status', issue?.status, { options: statuses }) +
    field('Type', 'type', issue?.type, { options: types }) +
    field('Priority', 'priority', issue?.priority || 'medium', { options: priorities }) +
    field('Description', 'description', issue?.description, { length: 5000, area: true }) +
    (issue ? `<p class="meta">Updated ${date(issue.updated)}</p>` : ''),
    body => api(issue ? `issues/${issue.id}` : `projects/${state.project}/issues`, issue ? 'PATCH' : 'POST', body), {
      trigger, issue, back: issue ? state.tab : 'Cancel', submit: issue ? 'Save' : 'Add',
      validate: ({ title }) => title.trim() ? '' : 'An issue needs a title.',
      remove: issue && (() => removeRecord(`issues/${issue.id}`, issue.title, 'It cannot be brought back.', closeEditor)),
      onSaved: saved => {
        if (previousStatus && saved.status !== previousStatus) announceMove(issue, saved.status);
        else toast(issue ? 'Issue saved' : 'Issue added');
      },
    });
}

function closeReader() {
  readerPage = null;
  closeDialog(editorDialog, readerTrigger);
}

function showReader(page, trigger = readerTrigger || document.activeElement) {
  readerPage = page.id;
  readerTrigger = trigger;
  renderReader(page);
  if (!editorDialog.open) editorDialog.showModal();
  byTestId('reader-back')?.focus();
}

function renderReader(page) {
  const children = state.pages.filter(node => node.parent_id === page.id);
  const parent = find(state.pages, page.parent_id);
  const version = JSON.stringify([page.id, page.revision, parent?.title, children.map(child => [child.id, child.title])]);
  if (editorDialog.dataset.pageVersion === version && editorDialog.querySelector('.page-reading')) return;
  const focused = editorDialog.contains(document.activeElement) && document.activeElement.dataset.testid;
  editorDialog.dataset.pageVersion = version;
  editorDialog.className = 'page-reader';
  editorDialog.innerHTML = `<header class="dialog-header">
    <button class="plain-action" data-testid="reader-back">${escape(parent?.title || 'Pages')}</button>
    <h2 id="editor-title">Page</h2>
    <button class="plain-action" data-testid="edit-page">Edit</button>
    <button class="plain-action" data-testid="page-actions" aria-label="Page actions">${icon('dots-three')}</button>
    </header><article class="page-reading">
    <h1>${escape(page.title)}</h1><p class="meta">Updated ${date(page.updated)}</p>
    <div class="markdown" data-testid="page-body">${markdown.render(page.body)}</div>
    <section class="children">
      <h2>Pages Under It</h2>
      ${children.map(child => `<button class="row" data-page="${child.id}" data-testid="child-page-${child.id}">${icon('file-text')}<span class="row-title">${escape(child.title)}</span></button>`).join('')}
      <button class="plain-action" data-testid="new-subpage">New Page Under It</button>
    </section></article>`;
  const back = () => parent ? showReader(parent) : closeReader();
  byTestId('reader-back').onclick = back;
  editorDialog.oncancel = event => { event.preventDefault(); back(); };
  byTestId('edit-page').onclick = () => editPage(page);
  byTestId('new-subpage').onclick = () => newPage(page);
  byTestId('page-actions').onclick = () => confirmAction('Page actions', '', [
    { label: 'Delete Page', test: 'delete-page', danger: true, run: () => removeRecord(`pages/${page.id}`, page.title,
      children.length ? 'It cannot be brought back. The pages under it are deleted with it.' : 'It cannot be brought back.', back) },
    { label: 'Cancel' },
  ]);
  for (const button of editorDialog.querySelectorAll('[data-page]')) {
    button.onclick = () => showReader(find(state.pages, Number(button.dataset.page)));
  }
  if (focused) (byTestId(focused) || byTestId('reader-back'))?.focus();
}

function newPage(parent, trigger = document.activeElement) {
  readerPage = null;
  openForm('New Page', field('Title', 'title', '', { length: 120, placeholder: 'Design' }),
    body => api(`projects/${state.project}/pages`, 'POST', { ...body, parent_id: parent?.id || 0 }), {
      submit: 'Add', trigger, validate: ({ title }) => title.trim() ? '' : 'A page needs a title.',
      returnTo: parent && (() => showReader(parent)),
      onSaved: page => {
        if (!parent) readerTrigger = byTestId(`page-${page.id}`) || trigger;
        editPage(page, true);
      },
    });
}

function editPage(page, created = false) {
  readerPage = null;
  openForm(created ? 'New Page' : 'Edit Page',
    field('Title', 'title', page.title, { length: 120, area: true }) +
    field('Text', 'body', page.body, { length: 20000, area: true, placeholder: 'Start writing' }),
    (body, popup) => api(`pages/${page.id}`, 'PATCH', { ...body, revision: popup.revision }), {
      page, returnTo: () => { const current = find(state.pages, page.id); if (current) showReader(current); },
      validate: ({ title }) => title.trim() ? '' : 'A page needs a title.',
      onSaved: latest => { showReader(latest); toast('Page saved'); },
    });
  if (created) byTestId('field-body').focus();
}

function announceMove(issue, status, undo = false) {
  toast(`Moved to ${statuses[status]}`, undo ? undefined : () => moveIssue({ ...issue, status }, issue.status, true));
}

async function moveIssue(issue, status, undo = false) {
  if (issue.status === status) return;
  try {
    await api('agent/move', 'POST', { key: issue.key, status });
    await refresh();
    announceMove(issue, status, undo);
  } catch (failure) {
    state.error = failure.message;
    render();
  }
}

function cardMenu(issue) {
  confirmAction(`Move ${issue.key}`, '', [
    ...Object.entries(statuses).filter(([key]) => key !== issue.status).map(([key, name]) => ({
      label: `Move to ${name}`, test: `move-to-${key}`, run: () => moveIssue(issue, key),
    })),
    { label: 'Cancel' },
  ]);
}

function handleAction(button) {
  const id = Number(button.dataset.id);
  const issue = find(state.issues, id);
  switch (button.dataset.action) {
    case 'sidebar-open': setLibrary(true); break;
    case 'sidebar-close': setLibrary(false); break;
    case 'reload': refresh(); break;
    case 'project':
      state.project = id;
      state.tab = 'Board';
      setLibrary(false, false);
      render({ restoreFocus: false });
      byTestId('project-title')?.focus({ preventScroll: true });
      break;
    case 'new-project': projectForm(button); break;
    case 'project-menu': {
      const project = find(state.projects, state.project);
      confirmAction('Project actions', '', [
        { label: 'Delete Project', test: 'delete-project', danger: true, run: () => removeRecord(`projects/${project.id}`,
          project.name, 'Its issues and its pages are deleted with it.') },
        { label: 'Cancel' },
      ]);
      break;
    }
    case 'new-issue': if (state.project) issueForm(null, button); break;
    case 'issue': if (issue) issueForm(issue, button); break;
    case 'move': if (issue) cardMenu(issue); break;
    case 'new-page': newPage(null, button); break;
    case 'page': {
      const page = find(state.pages, id);
      if (page) showReader(page, button);
      break;
    }
  }
}

document.addEventListener('click', event => {
  const button = event.target.closest?.('[data-action]');
  if (button) handleAction(button);
});
document.addEventListener('keydown', event => {
  const control = event.target.closest?.('ui-button[data-action]');
  if (control && !event.repeat && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault();
    handleAction(control);
    return;
  }
  if (promptDialog.open || event.defaultPrevented) return;
  if (event.key === 'Escape' && root.classList.contains('show-primary') && !editorDialog.open) {
    setLibrary(false);
  } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's' && editor) {
    event.preventDefault();
    editorDialog.querySelector('form').requestSubmit();
  } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'e' && readerPage !== null) {
    event.preventDefault();
    editPage(find(state.pages, readerPage));
  }
});
observeWorkspaceBreakpointFocus(root, {
  breakpoints: [wide, overlayWidth],
  onChange(breakpoint) {
    setLibrary(breakpoint !== wide && root.classList.contains('show-primary'), false);
  },
  fallback(previousFocus) {
    const toggle = byTestId('sidebar-toggle');
    const heading = byTestId('projects-sidebar-title');
    if (root.classList.contains('show-primary')) return heading;
    if (!wide.matches) return toggle;
    if (previousFocus === toggle || byTestId('projects-sidebar').contains(previousFocus)) return heading;
    return byTestId('project-title') || heading;
  },
});
window.addEventListener('beforeunload', event => {
  if (editor?.dirty()) event.preventDefault();
});

workspace.addEventListener('contextmenu', event => {
  const card = event.target.closest('[data-issue]');
  if (!card) return;
  event.preventDefault();
  const issue = find(state.issues, Number(card.dataset.issue));
  if (issue) cardMenu(issue);
});
workspace.addEventListener('dragstart', event => {
  const card = event.target.closest('[data-issue]');
  if (!card) return;
  dragging = find(state.issues, Number(card.dataset.issue));
  event.dataTransfer.setData('text/plain', dragging.key);
  event.dataTransfer.effectAllowed = 'move';
  card.classList.add('dragging');
});
function clearDrag() {
  dragging = null;
  workspace.querySelectorAll('.dragging, .target').forEach(node => node.classList.remove('dragging', 'target'));
}
workspace.addEventListener('dragend', clearDrag);
workspace.addEventListener('dragover', event => {
  const lane = event.target.closest('[data-status]');
  workspace.querySelector('.target')?.classList.remove('target');
  if (!lane || !dragging || lane.dataset.status === dragging.status) return;
  event.preventDefault();
  lane.classList.add('target');
});
workspace.addEventListener('dragleave', event => {
  if (!workspace.contains(event.relatedTarget)) workspace.querySelector('.target')?.classList.remove('target');
});
workspace.addEventListener('drop', event => {
  const lane = event.target.closest('[data-status]');
  if (!lane || !dragging) return;
  event.preventDefault();
  const issue = dragging;
  clearDrag();
  moveIssue(issue, lane.dataset.status);
});
window.addEventListener('online', () => refresh());
setInterval(() => { if (!document.hidden && !dragging) refresh({ renderError: false }); }, 5000);
render();
refresh();
