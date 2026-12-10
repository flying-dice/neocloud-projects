---
type: story
status: "VERIFIED"
importance: "Must have"
---

# Use the Fleet Projects workspace

As a person using Projects on a phone or tablet, I want the approved Projects
layout and Fleet controls, so that I can move between my board, issues and
pages in the same workspace.

## Acceptance criteria

- At iPad width the project sidebar stays visible beside the project with a
  three-lane board. On iPhone the sidebar opens from the toolbar and the next
  board lane peeks within the horizontally scrolling board.
- Keyboard and touch each reach the project sidebar, Board, Issues, Pages,
  add controls, and card moves. A move can be undone from its announcement.
- Cancelling a dirty page editor or New Project form offers Keep Editing and
  Discard Changes. Failed saves and incoming agent changes preserve draft text.
- The packaged app loads its Fleet components from the app origin at both
  /apps/projects/ and /apps/projects, and works without a runtime package install.

## Verification

The release archive passed the Projects browser suite in Chromium and WebKit,
including touch moves, both mount URLs, failed saves and agent-write conflicts.
A clean checkout packaged the tracked runtime files without npm.

## Related

| Installed Projects board | Light | Dark |
| --- | --- | --- |
| iPad | [Sidebar and board](../designs/images/projects-fleet-ipad-light.png) | [Sidebar and board](../designs/images/projects-fleet-ipad-dark.png) |
| iPhone | [Compact board](../designs/images/projects-fleet-iphone-light.png) | [Compact board](../designs/images/projects-fleet-iphone-dark.png) |

- [Approved iPhone and iPad baselines](../approval/index.md)
- [Projects window](../designs/002-projects-window.md)
- [Keep or discard unsaved changes](014-keep-or-discard-changes.md)
