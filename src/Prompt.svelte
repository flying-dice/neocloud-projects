<script>
  import { app, choose, dismissPrompt } from './projects.svelte.js';
</script>

<dialog id="prompt" class="ui-sheet" aria-labelledby="prompt-title" data-testid="dialog"
  oncancel={event => { event.preventDefault(); dismissPrompt(); }}>
  {#if app.prompt}
    <h2 id="prompt-title">{app.prompt.title}</h2>
    <div class="ui-section">
      {#if app.prompt.message}<p class="ui-section-footer">{app.prompt.message}</p>{/if}
      <div class="ui-sheet-choices">
        {#each app.prompt.actions as action, index (index)}
          <button class="ui-sheet-option" class:danger={action.danger} type="button" data-testid={action.test || 'dialog-cancel'}
            onclick={() => choose(action)}>{action.label}</button>
        {/each}
      </div>
    </div>
  {/if}
</dialog>
