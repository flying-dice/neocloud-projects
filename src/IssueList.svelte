<script>
  import { issueForm } from './projects.svelte.js';
  import { plural, priorities, priorityLook, statuses, typeLook } from './project.js';

  let { issues } = $props();
</script>

<section class="listing" data-testid="project-issues">
  {#if issues.length}
    <p class="ui-list-footnote ui-list-secondary"><span>{plural(issues.length, 'issue')}, oldest first</span></p>
    <ul class="ui-list ui-list--plain ui-list--grouped-media">
      {#each issues as issue (issue.id)}
        <li>
          <button class="ui-list-row ui-list-row--media" type="button" data-testid={'list-issue-' + issue.key}
            onclick={event => issueForm(issue, event.currentTarget)}>
            <span class="ui-list-icon-tile ui-list-icon-tile--tinted" data-tone={typeLook[issue.type].tone} aria-hidden="true">
              <ui-image-view image={typeLook[issue.type].symbol} point-size="15" tint-color="currentColor"></ui-image-view>
            </span>
            <span class="ui-list-content">
              <span class="ui-list-headline">
                <span class="ui-list-title">{issue.title}</span>
                <span class="ui-pill" data-tone={priorityLook[issue.priority].tone}>
                  <ui-image-view image={priorityLook[issue.priority].symbol} point-size="12" tint-color="currentColor" aria-hidden="true"></ui-image-view>{priorities[issue.priority]}
                </span>
              </span>
              <span class="ui-list-footnote ui-list-secondary"><span>{issue.key} · {statuses[issue.status]}</span></span>
            </span>
          </button>
        </li>
      {/each}
    </ul>
  {:else}
    <ui-content-unavailable-view layout="compact" heading-level="2" image="checkmark.square" text="No Issues"
      secondary-text="Use Add Issue to create one."></ui-content-unavailable-view>
  {/if}
</section>
