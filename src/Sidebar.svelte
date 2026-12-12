<script>
  import { app, chooseProject, projectForm, projectIssues, projectMenu, refresh, setLibrary } from './projects.svelte.js';
  import { contextMenu } from './contextmenu.js';
  import { plural, projectColour, projectGlyph } from './project.js';
</script>

<aside id="projects-sidebar" class="ui-workspace-primary ui-workspace-pane" aria-label="Projects" data-testid="projects-sidebar">
  <header class="ui-title-bar sidebar-bar">
    <button class="ui-toolbar-icon ui-toolbar-icon--glass ui-workspace-primary-back ui-workspace-compact-toggle" type="button"
      aria-label="Back to project workspace" data-testid="sidebar-back" onclick={() => setLibrary(false)}>
      <ui-image-view image="chevron.backward" point-size="17" symbol-weight="semibold" aria-hidden="true"></ui-image-view>
    </button>
    <h2 class="ui-title-bar-title ui-title-bar-title--inline" tabindex="-1" data-testid="projects-sidebar-title">Projects</h2>
    <button class="ui-toolbar-icon" type="button" aria-label="New project" data-testid="new-project"
      onclick={event => projectForm(event.currentTarget)}>
      <ui-image-view image="plus" point-size="19" aria-hidden="true"></ui-image-view>
    </button>
  </header>
  <p class="ui-list-footnote ui-list-secondary sidebar-count"><span>{plural(app.projects.length, 'project')}</span></p>
  <nav class="ui-workspace-scroll ui-sidebar-content" aria-label="Project list" data-testid="project-list">
    {#if app.error && !app.projects.length}
      <ui-content-unavailable-view layout="compact" heading-level="3" image="exclamationmark.triangle" text="Projects Didn’t Load">
        <ui-button configuration="plain" title="Try Again" data-testid="retry-projects" onprimaryActionTriggered={() => refresh()}></ui-button>
      </ui-content-unavailable-view>
    {:else}
      <ul class="ui-list ui-list--spaced">
        {#each app.projects as project (project.id)}
          {@const open = projectIssues(project.id).filter(issue => issue.status !== 'done').length}
          <li>
            <button class="ui-list-row ui-list-row--sidebar" type="button" aria-current={app.project === project.id}
              data-testid={'project-' + project.key} aria-label={`${project.name}, ${project.key}, ${open} open`}
              onclick={() => chooseProject(project.id)} use:contextMenu={() => projectMenu(project)}>
              <span class="ui-list-media" style:color={projectColour(project)}>
                <ui-image-view image={projectGlyph(project)} point-size="17" tint-color="currentColor" aria-hidden="true"></ui-image-view>
              </span>
              <span class="ui-list-title">{project.name}</span>
              <span class="ui-list-secondary">{open}</span>
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </nav>
</aside>
