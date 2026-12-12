import { tick } from 'svelte';
import { observeWorkspaceBreakpointFocus } from 'uikit-lit/foundation';
import { find, limits, oversized, shortened, statuses, tabs } from './project.js';

const wide = matchMedia('(width >= 900px)');
const overlayWidth = matchMedia('(width >= 700px)');

export const app = $state({
  projects: [], issues: [], pages: [], project: null, tab: 'Board', error: '', loaded: false,
  sidebarOpen: false, overlay: overlayWidth.matches, toast: null, prompt: null, editor: null, reader: null, dragging: null,
});

let refreshId = 0;
let toastTimer;
let readerTrigger = null;

export const byTestId = id => (id ? document.querySelector(`[data-testid="${CSS.escape(id)}"]`) : null);
export const current = () => find(app.projects, app.project);
export const projectIssues = id => app.issues.filter(issue => issue.project_id === id);
export const projectPages = id => app.pages.filter(page => page.project_id === id);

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

export function toast(text, undo) {
  clearTimeout(toastTimer);
  app.toast = { text, undo };
  toastTimer = setTimeout(() => { app.toast = null; }, 10000);
}

export function undoToast() {
  const undo = app.toast?.undo;
  if (!undo) return;
  app.toast.undo = null;
  undo();
}

/** The project list: docked from 900, an overlay from 700, its own screen below. */
export async function setLibrary(open, focus = true) {
  app.sidebarOpen = open && !wide.matches;
  if (!focus) return;
  await tick();
  byTestId(app.sidebarOpen ? 'sidebar-back' : 'sidebar-toggle')?.focus();
}

export async function chooseProject(id) {
  app.project = id;
  app.tab = 'Board';
  setLibrary(false, false);
  await tick();
  byTestId('project-title')?.focus({ preventScroll: true });
}

export function setTab(index) {
  app.tab = tabs[index] ?? 'Board';
}

export async function refresh({ renderError = true } = {}) {
  const id = ++refreshId;
  try {
    const next = await api('workspace');
    if (id !== refreshId) return;
    const changed = !['projects', 'issues', 'pages'].every(key => JSON.stringify(next[key]) === JSON.stringify(app[key]));
    if (changed || app.error || !app.loaded) {
      Object.assign(app, { projects: next.projects, issues: next.issues, pages: next.pages, error: '', loaded: true });
      if (!current()) {
        app.project = app.projects[0]?.id ?? null;
        app.tab = 'Board';
      }
    }
    const editor = app.editor;
    if (editor?.page) {
      const page = find(app.pages, editor.page.id);
      if (!page) editor.message = { text: 'This page was deleted elsewhere. You can copy your draft.' };
      else if (page.revision !== editor.revision && !editor.saving) {
        editor.message = { text: 'This page changed elsewhere. Saving replaces its text with your draft.' };
        editor.revision = page.revision;
        editor.stale = true;
      }
    } else if (editor?.issue && !find(app.issues, editor.issue.id) && !editor.saving) {
      closeEditor();
      toast('This issue was deleted elsewhere.');
    } else if (app.reader !== null && !find(app.pages, app.reader)) {
      closeReader();
    }
  } catch (failure) {
    if (id !== refreshId || !renderError) return;
    app.error = failure.message;
  }
}

// ── Dialogs: native <dialog> keeps platform focus, Escape and modal semantics ──

const dialog = id => document.getElementById(id);

function restoreFocus(trigger) {
  if (trigger?.isConnected && trigger.getClientRects().length) trigger.focus();
  else byTestId(trigger?.dataset?.testid)?.focus();
}

function closeDialog(id, trigger) {
  dialog(id).close();
  restoreFocus(trigger);
}

export async function confirmAction(title, message, actions) {
  const trigger = document.activeElement;
  app.prompt = { title, message, actions, trigger };
  await tick();
  const prompt = dialog('prompt');
  if (!prompt.open) prompt.showModal();
  (byTestId('dialog-cancel') ?? prompt.querySelector('button'))?.focus();
}

export function choose(action) {
  closeDialog('prompt', app.prompt?.trigger);
  app.prompt = null;
  action.run?.();
}

export function dismissPrompt() {
  closeDialog('prompt', app.prompt?.trigger);
  app.prompt = null;
}

// ── Forms ──

export const dirty = editor => JSON.stringify(editor.values) !== editor.initial;
const pageChanged = editor => editor.page && find(app.pages, editor.page.id)?.revision !== editor.revision;
export const problem = editor => oversized(editor.values, editor.limits) || editor.validate(editor.values);
export const canSave = editor => !editor.saving && dirty(editor) && !problem(editor);
export function notice(editor) {
  if (editor.message) return editor.message;
  const text = problem(editor);
  return text ? { text } : null;
}

/** A field changed: a failure or a stale warning gives way to the form's own validation. */
export function edited() {
  const editor = app.editor;
  if (editor && !editor.stale && !pageChanged(editor)) editor.message = null;
}

async function openForm({ focus, ...form }) {
  const trigger = form.trigger || document.activeElement;
  app.reader = null;
  app.editor = { submit: 'Save', back: 'Cancel', validate: () => '', limits: {}, ...form, trigger,
    initial: JSON.stringify(form.values), revision: form.page?.revision, saving: false, stale: false, message: null };
  await tick();
  const sheet = dialog('editor');
  if (!sheet.open) sheet.showModal();
  (focus ? byTestId(focus) : sheet.querySelector('form [name]'))?.focus();
}

export function closeEditor() {
  const prior = app.editor;
  app.editor = null;
  closeDialog('editor', prior?.trigger);
  prior?.returnTo?.();
}

export function leaveEditor() {
  const editor = app.editor;
  if (!editor || editor.saving) return;
  if (!dirty(editor)) {
    closeEditor();
    return;
  }
  confirmAction('You have unsaved changes', '', [
    { label: 'Keep Editing' },
    { label: 'Discard Changes', test: 'discard-changes', danger: true, run: closeEditor },
  ]);
}

export async function submitEditor() {
  const editor = app.editor;
  if (!editor || !canSave(editor)) return;
  editor.saving = true;
  try {
    const saved = await editor.save($state.snapshot(editor.values), editor);
    editor.returnTo = null;
    closeEditor();
    await refresh();
    editor.onSaved?.(saved);
  } catch (failure) {
    editor.saving = false;
    editor.message = { text: failure.message, failed: true };
    if (failure.status === 409 && editor.page) {
      await refresh();
      const latest = find(app.pages, editor.page.id);
      if (latest) {
        editor.message = { text: 'This page changed elsewhere. Review this draft before choosing Save again.', failed: true };
        editor.revision = latest.revision;
        editor.stale = true;
      }
    }
  }
}

export function projectForm(trigger) {
  openForm({
    kind: 'project', title: 'New Project', submit: 'Add', trigger, values: { name: '', key: '' }, customKey: false,
    limits: { name: limits.name, key: limits.key },
    validate: ({ name, key }) => !name.trim() ? 'A project needs a name.'
      : /^[A-Z][A-Z0-9]{1,4}$/.test(key) ? '' : 'A key is two to five letters or digits, a letter first, like WEB.',
    async save(body) {
      const project = await api('projects', 'POST', body);
      app.project = project.id;
      app.tab = 'Board';
      setLibrary(false, false);
      return project;
    },
    onSaved: async () => { await tick(); byTestId('project-title')?.focus(); },
  });
}

/** The key follows the name until it is typed itself. */
export function nameProject(name) {
  const editor = app.editor;
  editor.values.name = name;
  if (!editor.customKey) editor.values.key = name.toUpperCase().trim().replace(/^[^A-Z]+|[^A-Z0-9]/g, '').slice(0, 5);
}

export function keyProject(key) {
  app.editor.customKey = true;
  app.editor.values.key = key.toUpperCase();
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
        if (app.editor) app.editor.message = { text: failure.message, failed: true };
        else toast(failure.message);
      }
    } },
  ]);
}

/** The project's menu (story 003), opened from its row in the sidebar: the card draws no More button. */
export function projectMenu(project = current()) {
  if (!project) return;
  confirmAction('Project actions', '', [
    { label: 'Delete Project', test: 'delete-project', danger: true, run: () => removeRecord(`projects/${project.id}`,
      project.name, 'Its issues and its pages are deleted with it.') },
    { label: 'Cancel' },
  ]);
}

export function issueForm(issue, trigger) {
  if (!app.project) return;
  const previousStatus = issue?.status;
  openForm({
    kind: 'issue', title: issue ? issue.key : 'New Issue', submit: issue ? 'Save' : 'Add', back: issue ? app.tab : 'Cancel',
    trigger, issue, updated: issue?.updated,
    values: { title: issue?.title ?? '', status: issue?.status ?? 'todo', type: issue?.type ?? 'task',
      priority: issue?.priority ?? 'medium', description: issue?.description ?? '' },
    limits: { title: limits.title, description: limits.description },
    validate: ({ title }) => title.trim() ? '' : 'An issue needs a title.',
    save: body => api(issue ? `issues/${issue.id}` : `projects/${app.project}/issues`, issue ? 'PATCH' : 'POST', body),
    remove: issue && (() => removeRecord(`issues/${issue.id}`, issue.title, 'It cannot be brought back.', closeEditor)),
    onSaved: saved => {
      if (previousStatus && saved.status !== previousStatus) announceMove(issue, saved.status);
      else toast(issue ? 'Issue saved' : 'Issue added');
    },
  });
}

export function removeIssue() {
  if (!app.editor?.saving) app.editor?.remove?.();
}

// ── Pages ──

export async function showReader(page, trigger = readerTrigger || document.activeElement) {
  app.editor = null;
  app.reader = page.id;
  readerTrigger = trigger;
  await tick();
  const sheet = dialog('editor');
  if (!sheet.open) sheet.showModal();
  byTestId('reader-back')?.focus();
}

export function closeReader() {
  app.reader = null;
  closeDialog('editor', readerTrigger);
}

/** Back from a page: to the page above it, or out to the list. */
export function readerBack() {
  const page = find(app.pages, app.reader);
  const parent = page && find(app.pages, page.parent_id);
  if (parent) showReader(parent);
  else closeReader();
}

export function pageMenu() {
  const page = find(app.pages, app.reader);
  if (!page) return;
  const children = app.pages.some(node => node.parent_id === page.id);
  confirmAction('Page actions', '', [
    { label: 'Delete Page', test: 'delete-page', danger: true, run: () => removeRecord(`pages/${page.id}`, page.title,
      children ? 'It cannot be brought back. The pages under it are deleted with it.' : 'It cannot be brought back.', readerBack) },
    { label: 'Cancel' },
  ]);
}

export function newPage(parent, trigger = document.activeElement) {
  openForm({
    kind: 'new-page', title: 'New Page', submit: 'Add', trigger, values: { title: '' }, limits: { title: limits.pageTitle },
    validate: ({ title }) => title.trim() ? '' : 'A page needs a title.',
    save: body => api(`projects/${app.project}/pages`, 'POST', { ...body, parent_id: parent?.id || 0 }),
    returnTo: parent && (() => showReader(parent)),
    onSaved: async page => {
      if (!parent) {
        await tick();
        readerTrigger = byTestId(`page-${page.id}`) || trigger;
      }
      editPage(page, true);
    },
  });
}

export function editPage(page, created = false) {
  if (!page) return;
  openForm({
    kind: 'page', title: created ? 'New Page' : 'Edit Page', page, focus: created ? 'field-body' : undefined,
    values: { title: page.title, body: page.body }, limits: { title: limits.pageTitle, body: limits.body },
    validate: ({ title }) => title.trim() ? '' : 'A page needs a title.',
    save: (body, editor) => api(`pages/${page.id}`, 'PATCH', { ...body, revision: editor.revision }),
    returnTo: () => { const latest = find(app.pages, page.id); if (latest) showReader(latest); },
    onSaved: latest => { showReader(latest); toast('Page saved'); },
  });
}

// ── Moving issues: the card's menu, its Status picker, dragging, and Undo ──

function announceMove(issue, status, undo = false) {
  toast(`Moved to ${statuses[status]}`, undo ? undefined : () => moveIssue({ ...issue, status }, issue.status, true));
}

export async function moveIssue(issue, status, undo = false) {
  if (issue.status === status) return;
  try {
    await api('agent/move', 'POST', { key: issue.key, status });
    await refresh();
    announceMove(issue, status, undo);
  } catch (failure) {
    app.error = failure.message;
  }
}

/** The card's actions menu (story 006, the prototype's card menu): the moves to the other columns and Delete Issue. */
export function cardMenu(issue) {
  confirmAction(`${issue.key} actions`, '', [
    ...Object.entries(statuses).filter(([key]) => key !== issue.status).map(([key, name]) => ({
      label: `Move to ${name}`, test: `move-to-${key}`, run: () => moveIssue(issue, key),
    })),
    { label: 'Delete Issue', test: 'delete-issue', danger: true,
      run: () => removeRecord(`issues/${issue.id}`, issue.title, 'It cannot be brought back.',
        () => byTestId('project-title')?.focus({ preventScroll: true })) },
    { label: 'Cancel' },
  ]);
}

export function drop(status) {
  const issue = app.dragging;
  app.dragging = null;
  if (issue) moveIssue(issue, status);
}

// ── Start ──

export function start() {
  const root = document.getElementById('app');
  const stopObserving = observeWorkspaceBreakpointFocus(root, {
    breakpoints: [wide, overlayWidth],
    onChange(breakpoint) {
      app.overlay = overlayWidth.matches;
      setLibrary(breakpoint !== wide && app.sidebarOpen, false);
    },
    fallback(previousFocus) {
      const toggle = byTestId('sidebar-toggle');
      const heading = byTestId('projects-sidebar-title');
      if (app.sidebarOpen) return heading;
      if (!wide.matches) return toggle;
      if (previousFocus === toggle || byTestId('projects-sidebar').contains(previousFocus)) return heading;
      return byTestId('project-title') || heading;
    },
  });
  const keys = event => {
    if (dialog('prompt').open || event.defaultPrevented) return;
    const command = event.metaKey || event.ctrlKey;
    if (event.key === 'Escape' && app.sidebarOpen && !dialog('editor').open) {
      setLibrary(false);
    } else if (command && event.key.toLowerCase() === 's' && app.editor) {
      event.preventDefault();
      submitEditor();
    } else if (command && event.key.toLowerCase() === 'e' && app.reader !== null) {
      event.preventDefault();
      editPage(find(app.pages, app.reader));
    }
  };
  const unload = event => { if (app.editor && dirty(app.editor)) event.preventDefault(); };
  const online = () => refresh();
  document.addEventListener('keydown', keys);
  window.addEventListener('beforeunload', unload);
  window.addEventListener('online', online);
  const timer = setInterval(() => { if (!document.hidden && !app.dragging) refresh({ renderError: false }); }, 5000);
  refresh();
  return () => {
    stopObserving();
    clearInterval(timer);
    document.removeEventListener('keydown', keys);
    window.removeEventListener('beforeunload', unload);
    window.removeEventListener('online', online);
  };
}
