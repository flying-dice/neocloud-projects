<script>
  import { onMount } from 'svelte';
  import { app, setLibrary, start, undoToast } from './projects.svelte.js';
  import Sidebar from './Sidebar.svelte';
  import Workspace from './Workspace.svelte';
  import Sheet from './Sheet.svelte';
  import Prompt from './Prompt.svelte';

  onMount(start);
</script>

<ui-window draws-system-chrome="false" tint-color="light-dark(#4640ab, #b0a9ff)">
  <main id="app" class="ui-workspace ui-workspace--no-detail" class:show-primary={app.sidebarOpen} data-testid="workspace">
    <Sidebar />
    <Workspace />
    <div class="ui-workspace-scrim" aria-hidden="true" data-testid="sidebar-scrim" onclick={() => setLibrary(false)}></div>
  </main>
  <p class="ui-toast" role="status" data-testid="toast" hidden={!app.toast}><span>{app.toast?.text}</span>
    {#if app.toast?.undo}<button class="ui-toast-action" type="button" data-testid="undo-move" onclick={undoToast}>Undo</button>{/if}
  </p>
  <Sheet />
  <Prompt />
</ui-window>
