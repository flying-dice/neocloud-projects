<script>
  import { projectPages, showReader } from './projects.svelte.js';
  import { date, pageTree, plural } from './project.js';

  let { project } = $props();
  let rows = $derived(pageTree(projectPages(project.id)));
</script>

<section class="listing" data-testid="project-pages">
  {#if rows.length}
    <p class="ui-list-footnote ui-list-secondary"><span>{plural(rows.length, 'page')}</span></p>
    <ul class="ui-list ui-list--plain ui-list--grouped-media">
      {#each rows as { page, depth, trail, children } (page.id)}
        <li style:--indent={Math.min(depth, 8) * 12 + 'px'}>
          <button class="ui-list-row ui-list-row--media" type="button" data-testid={'page-' + page.id}
            onclick={event => showReader(page, event.currentTarget)}>
            <span class="ui-list-icon-tile ui-list-icon-tile--tinted" aria-hidden="true">
              <ui-image-view image="doc.text" point-size="15" tint-color="currentColor"></ui-image-view>
            </span>
            <span class="ui-list-content">
              <span class="ui-list-title">{page.title}</span>
              {#if trail}<span class="ui-list-footnote ui-list-secondary"><span>In {trail}</span></span>{/if}
              {#if page.body.split('\n')[0]}<span class="ui-list-subtitle ui-list-secondary">{page.body.split('\n')[0]}</span>{/if}
              <span class="ui-list-footnote ui-list-secondary"><span>{date(page.updated)}{children ? ' · ' + plural(children, 'subpage') : ''}</span></span>
            </span>
          </button>
        </li>
      {/each}
    </ul>
  {:else}
    <ui-content-unavailable-view layout="compact" heading-level="2" image="doc.text" text="No Pages"
      secondary-text="Name a new page, and write it."></ui-content-unavailable-view>
  {/if}
</section>
