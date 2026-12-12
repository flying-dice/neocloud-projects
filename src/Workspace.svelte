<script>
  import { app, current, issueForm, newPage, projectForm, projectIssues, projectMenu, refresh, setLibrary, setTab } from './projects.svelte.js';
  import { projectColour, projectTileGlyph, tabs } from './project.js';
  import { viewTabs } from './segmented.js';
  import Board from './Board.svelte';
  import IssueList from './IssueList.svelte';
  import PageList from './PageList.svelte';

  let project = $derived(current());
  let issues = $derived(project ? projectIssues(project.id) : []);
  let open = $derived(issues.filter(issue => issue.status !== 'done').length);
  let pages = $derived(app.tab === 'Pages');
  const add = trigger => (pages ? newPage(null, trigger) : issueForm(null, trigger));
</script>

<section class="ui-workspace-list ui-workspace-list--plain ui-workspace-pane" aria-label="Project workspace"
  inert={app.sidebarOpen && app.overlay}>
  <header class="ui-title-bar compact-bar ui-workspace-toggle">
    <button class="ui-toolbar-icon ui-toolbar-icon--glass" type="button" aria-label="Project list" aria-controls="projects-sidebar"
      aria-expanded={app.sidebarOpen} data-testid="sidebar-toggle" onclick={() => setLibrary(true)}>
      <ui-image-view image="sidebar.left" point-size="19" aria-hidden="true"></ui-image-view>
    </button>
    <h2 class="ui-title-bar-title ui-title-bar-title--inline compact-title">Projects</h2>
    <button class="ui-toolbar-icon ui-toolbar-icon--glass" type="button" hidden={!project} aria-label={pages ? 'New page' : 'Add issue'}
      data-testid="compact-add" onclick={event => add(event.currentTarget)}>
      <ui-image-view image="plus" point-size="19" aria-hidden="true"></ui-image-view>
    </button>
  </header>
  <div id="workspace" class="ui-workspace-scroll">
    {#if app.error && app.projects.length}
      <p class="ui-section-footer ui-section-footer--error warning" role="alert" data-testid="workspace-error">{app.error}
        <button class="ui-toolbar-back" type="button" data-testid="retry-workspace" onclick={() => refresh()}>Try Again</button></p>
    {/if}
    {#if !app.loaded && !app.error}
      <ui-content-unavailable-view layout="compact" configuration="loading" text="Loading projects…" role="status"></ui-content-unavailable-view>
    {:else if !project}
      <ui-content-unavailable-view layout="compact" heading-level="1" image={app.error ? 'exclamationmark.triangle' : 'square.grid.2x2'}
        text={app.error ? 'Projects Didn’t Load' : 'No Projects'} secondary-text={app.error}>
        {#if app.error}
          <ui-button configuration="filled" title="Try Again" data-testid="retry-workspace" onprimaryActionTriggered={() => refresh()}></ui-button>
        {:else}
          <ui-button configuration="filled" title="New Project" data-testid="new-project-empty"
            onprimaryActionTriggered={event => projectForm(event.currentTarget)}></ui-button>
        {/if}
      </ui-content-unavailable-view>
    {:else}
      <header class="project-header">
        <div class="project-heading">
          <span class="ui-list-icon-tile ui-list-icon-tile--tinted" style:--ui-tone={projectColour(project)} aria-hidden="true">
            <ui-image-view image={projectTileGlyph(project)} point-size="22" tint-color="currentColor"></ui-image-view>
          </span>
          <div class="ui-list-content">
            <h1 class="ui-title-bar-title" tabindex="-1" data-testid="project-title">{project.name}</h1>
            <p class="ui-list-subtitle ui-list-secondary">{project.key} · {open} open · {issues.length - open} done</p>
          </div>
          <ui-button class="wide-add" configuration="filled" button-size="large" corner-style="capsule" content-insets="14 20" base-foreground-color="var(--ui-list-surface)" image="plus"
            title={pages ? 'New Page' : 'Add Issue'} aria-label={pages ? 'New Page' : 'Add Issue'} data-testid="wide-add"
            onprimaryActionTriggered={event => add(event.currentTarget)}></ui-button>
          <button class="ui-toolbar-icon project-actions" type="button" aria-label="Project actions" data-testid="project-menu" onclick={projectMenu}>
            <ui-image-view image="ellipsis" point-size="17" aria-hidden="true"></ui-image-view>
          </button>
        </div>
        <ui-segmented-control class="ui-segmented-control--capsule" items="Board,Issues,Pages" selectedSegmentIndex={tabs.indexOf(app.tab)}
          aria-label="Project view" data-testid="project-tabs" use:viewTabs={app.tab}
          onvalueChanged={event => setTab(event.detail.selectedSegmentIndex)}></ui-segmented-control>
      </header>
      {#if app.tab === 'Board'}
        <Board {issues} />
      {:else if app.tab === 'Issues'}
        <IssueList {issues} />
      {:else}
        <PageList {project} />
      {/if}
    {/if}
  </div>
</section>
