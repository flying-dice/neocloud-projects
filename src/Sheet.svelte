<script>
  import MarkdownIt from 'markdown-it';
  import { app, canSave, edited, editPage, keyProject, leaveEditor, nameProject, newPage, notice, pageMenu,
    readerBack, removeIssue, showReader, submitEditor } from './projects.svelte.js';
  import { date, find, priorities, statuses, types } from './project.js';

  const markdown = new MarkdownIt({ html: false, breaks: true });
  let editor = $derived(app.editor);
  let page = $derived(app.reader === null ? null : find(app.pages, app.reader));
  let parent = $derived(page && find(app.pages, page.parent_id));
  let children = $derived(page ? app.pages.filter(node => node.parent_id === page.id) : []);
  let message = $derived(editor && notice(editor));
  const pickers = [['status', 'Status', statuses], ['type', 'Type', types], ['priority', 'Priority', priorities]];

  function cancelled(event) {
    event.preventDefault();
    if (app.editor) leaveEditor();
    else if (app.reader !== null) readerBack();
  }
  function choose(name, options, index) {
    app.editor.values[name] = Object.keys(options)[index];
    edited();
  }
</script>

<dialog id="editor" class="ui-sheet ui-sheet--form" class:page-sheet={app.reader !== null || editor?.kind === 'page'}
  aria-labelledby="editor-title" data-testid="editor" oncancel={cancelled}>
  {#if editor}
    <form class="ui-sheet-form sheet-form" novalidate oninput={edited} onsubmit={event => { event.preventDefault(); submitEditor(); }}>
      <header class="ui-title-bar ui-title-bar--centered ui-sheet-header">
        <button class="ui-toolbar-back" type="button" data-testid="editor-cancel" onclick={leaveEditor}><span>{editor.back}</span></button>
        <h2 id="editor-title" class="ui-title-bar-title ui-title-bar-title--inline">{editor.title}</h2>
        <div class="ui-title-bar-actions">
          <button class="ui-toolbar-back" type="submit" disabled={!canSave(editor)} data-testid="editor-save"><strong>{editor.submit}</strong></button>
        </div>
      </header>

      {#if editor.kind === 'project'}
        <label class="ui-section"><span class="ui-section-header">Name</span>
          <input name="name" value={editor.values.name} placeholder="Website" data-testid="field-name" aria-describedby="editor-notice"
            oninput={event => nameProject(event.currentTarget.value)}></label>
        <div class="ui-section">
          <label class="ui-section"><span class="ui-section-header">Key</span>
            <input name="key" value={editor.values.key} placeholder="WEB" autocapitalize="characters" spellcheck="false" maxlength="5"
              data-testid="field-key" aria-describedby="editor-notice key-hint" oninput={event => keyProject(event.currentTarget.value)}></label>
          <p id="key-hint" class="ui-section-footer">Issues are numbered from the key, like WEB-1.</p>
        </div>
      {:else if editor.kind === 'issue'}
        <label class="ui-section"><span class="ui-section-header">Title</span>
          <input name="title" bind:value={editor.values.title} placeholder="Fix the footer links" data-testid="field-title"
            aria-describedby="editor-notice"></label>
        {#each pickers as [name, label, options] (name)}
          <div class="ui-section">
            <span id={'picker-' + name} class="ui-section-header">{label}</span>
            <ui-segmented-control class="ui-segmented-control--capsule" items={Object.values(options).join(',')} aria-labelledby={'picker-' + name}
              selectedSegmentIndex={Object.keys(options).indexOf(editor.values[name])} data-testid={'field-' + name}
              onvalueChanged={event => choose(name, options, event.detail.selectedSegmentIndex)}></ui-segmented-control>
          </div>
        {/each}
        <label class="ui-section"><span class="ui-section-header">Description</span>
          <textarea name="description" rows="5" bind:value={editor.values.description} data-testid="field-description"
            aria-describedby="editor-notice"></textarea></label>
        {#if editor.updated}<p class="ui-section-footer">Updated {date(editor.updated)}</p>{/if}
      {:else}
        <label class="ui-section"><span class="ui-section-header">Title</span>
          {#if editor.kind === 'page'}
            <textarea name="title" rows="2" bind:value={editor.values.title} data-testid="field-title" aria-describedby="editor-notice"></textarea>
          {:else}
            <input name="title" bind:value={editor.values.title} placeholder="Design" data-testid="field-title" aria-describedby="editor-notice">
          {/if}</label>
        {#if editor.kind === 'page'}
          <label class="ui-section"><span class="ui-section-header">Text</span>
            <textarea name="body" rows="14" bind:value={editor.values.body} placeholder="Start writing" data-testid="field-body"
              aria-describedby="editor-notice"></textarea></label>
        {/if}
      {/if}

      <p id="editor-notice" class="ui-section-footer" class:ui-section-footer--error={message?.failed} role="status"
        data-testid="editor-notice" hidden={!message}>{message?.text ?? ''}</p>
      {#if editor.remove}
        <div class="ui-action-bar">
          <button class="ui-action-button ui-action-button--danger" type="button" data-testid="editor-delete" onclick={removeIssue}>Delete</button>
        </div>
      {/if}
    </form>
  {:else if page}
    <header class="ui-title-bar ui-title-bar--centered ui-sheet-header">
      <button class="ui-toolbar-back" type="button" data-testid="reader-back" onclick={readerBack}>
        <ui-image-view image="chevron.backward" point-size="17" symbol-weight="semibold" tint-color="currentColor" aria-hidden="true"></ui-image-view>
        <span>{parent?.title || 'Pages'}</span>
      </button>
      <h2 id="editor-title" class="ui-title-bar-title ui-title-bar-title--inline">Page</h2>
      <div class="ui-title-bar-actions">
        <button class="ui-toolbar-back" type="button" data-testid="edit-page" onclick={() => editPage(page)}>Edit</button>
        <button class="ui-toolbar-icon" type="button" aria-label="Page actions" data-testid="page-actions" onclick={pageMenu}>
          <ui-image-view image="ellipsis.circle" point-size="19" aria-hidden="true"></ui-image-view>
        </button>
      </div>
    </header>
    <article class="page-reading">
      <h1 class="page-title">{page.title}</h1>
      <p class="ui-section-footer">Updated {date(page.updated)}</p>
      <div class="markdown" data-testid="page-body">{@html markdown.render(page.body)}</div>
      <section class="ui-section" aria-labelledby="children-title">
        <h2 id="children-title" class="ui-section-header">Pages Under It</h2>
        <div class="ui-sheet-choices">
          {#each children as child (child.id)}
            <button class="ui-sheet-option" type="button" data-testid={'child-page-' + child.id} onclick={() => showReader(child)}>{child.title}</button>
          {/each}
          <button class="ui-sheet-option" type="button" data-testid="new-subpage" onclick={event => newPage(page, event.currentTarget)}>New Page Under It</button>
        </div>
      </section>
    </article>
  {/if}
</dialog>
