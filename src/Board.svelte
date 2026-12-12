<script>
  import { app, cardMenu, drop, issueForm } from './projects.svelte.js';
  import { issueLabel, lane, priorities, priorityLook, statuses, statusLook, typeLook, types } from './project.js';

  let { issues } = $props();
  let target = $state(null);

  const dragStart = (event, issue) => {
    app.dragging = issue;
    event.dataTransfer.setData('text/plain', issue.key);
    event.dataTransfer.effectAllowed = 'move';
  };
  const dragOver = (event, status) => {
    target = app.dragging && app.dragging.status !== status ? status : null;
    if (target) event.preventDefault();
  };
  const dropped = (event, status) => {
    if (!app.dragging) return;
    event.preventDefault();
    target = null;
    drop(status);
  };
  const dragEnd = () => { app.dragging = null; target = null; };
</script>

{#snippet pill(look, text)}
  <span class="ui-pill" data-tone={look.tone}>
    <ui-image-view image={look.symbol} point-size="12" tint-color="currentColor" aria-hidden="true"></ui-image-view>{text}
  </span>
{/snippet}

<section class="board" aria-label="Issue board" data-testid="project-board" ondragend={dragEnd}
  ondragleave={event => { if (!event.currentTarget.contains(event.relatedTarget)) target = null; }}>
  {#each Object.entries(statuses) as [status, title] (status)}
    {@const column = lane(issues, status)}
    <section class="lane" class:target={target === status} data-status={status} aria-label={title} data-testid={'lane-' + status}
      ondragover={event => dragOver(event, status)} ondrop={event => dropped(event, status)}>
      <h2 class="ui-section-header lane-header">
        <span class="ui-list-state" data-tone={statusLook[status].tone}>
          <ui-image-view image={statusLook[status].symbol} point-size="17" tint-color="currentColor" aria-hidden="true"></ui-image-view>
        </span>
        <span class="lane-title">{title}</span>
        <span class="ui-list-footnote ui-list-secondary">{column.length}</span>
      </h2>
      {#if column.length}
        <ul class="ui-list lane-cards">
          {#each column as issue (issue.id)}
            <li class="issue" class:dragging={app.dragging?.id === issue.id} draggable="true" data-issue={issue.id}
              data-testid={'issue-card-' + issue.key} ondragstart={event => dragStart(event, issue)}
              oncontextmenu={event => { event.preventDefault(); cardMenu(issue); }}>
              <button class="ui-list-row ui-list-row--card" type="button" data-testid={'open-issue-' + issue.key}
                aria-label={issueLabel(issue)} onclick={event => issueForm(issue, event.currentTarget)}>
                <span class="ui-list-content">
                  <span class="ui-list-caption ui-list-secondary issue-key">{issue.key}</span>
                  <span class="ui-list-subtitle issue-title">{issue.title}</span>
                  <span class="issue-tags">
                    {@render pill(priorityLook[issue.priority], priorities[issue.priority])}
                    {@render pill(typeLook[issue.type], types[issue.type])}
                  </span>
                </span>
              </button>
              <button class="ui-toolbar-icon issue-actions" type="button" aria-label={'Move ' + issue.key} data-testid={'issue-actions-' + issue.key}
                onclick={() => cardMenu(issue)}>
                <ui-image-view image="ellipsis" point-size="17" aria-hidden="true"></ui-image-view>
              </button>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="ui-list-footnote ui-list-secondary lane-empty"><span>No Issues</span></p>
      {/if}
    </section>
  {/each}
</section>
