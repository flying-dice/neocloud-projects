# NeoCloud Projects

Projects keeps a status board, an issue list, and a tree of pages in each project. The app stores records in its own NeoCloud Postgres schema. It uses Framework7 9.4.0 with an iOS theme and includes the browser assets in its release archive.

## Run locally

```sh
npm ci --ignore-scripts
npm run build
neocloud dev app
```

Open `/apps/projects/` on the dev node. Run the functional tests against a disposable deployment. The test creates and deletes project records.

```sh
PROJECTS_TEST_API=http://127.0.0.1:8080/apps/projects/api/ python3 -m unittest discover -s tests
```

A release is a GitHub Actions archive built from `app/`. Its manifest grants HTTP, SQL, Unicode text measurement, and the Apps registry binding. It runs on a scratch node without the registry.

## Port status

The first prerelease implements project creation and removal, issue creation, editing and movement, page creation and editing, and the six agent operations. Browser verification covered Board, issue detail and Pages navigation. API tests cover issue keys, moves, page hierarchy, optimistic revision checks, and cascades.

The remaining verification includes touch dragging, VoiceOver, and the complete failure recovery and unsaved editor journey. The browser preview shows differences from native navigation chrome and content spacing. The prerelease has not been accepted as full acceptance-criteria parity.

- [Requirements vault](requirements/index.md)
- [Approval evidence and comparison](requirements/approval/index.md)
