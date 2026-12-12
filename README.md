# NeoCloud Projects

Projects keeps an issue board, an issue list and a tree of pages in each project.
The app stores records in its own NeoCloud PostgreSQL schema. The window is a
Svelte app on the shared Fleet UI Kit (`uikit-lit`), built with Vite into
`app/public` and served from the app's own origin.

## Run locally

```sh
neocloud dev app
```

Open `/apps/projects/` on the dev node. The app also accepts the slashless mount.
For the window alone, `PROJECTS_API_ORIGIN=http://<node> npm run dev` proxies the API.

## Build and verify

`app/public` is build output and is not tracked. `npm run build` builds the
pinned Fleet UI Kit and then the window.

```sh
npm ci --ignore-scripts
npm run build
python3 -m unittest discover -s tests
python3 scripts/package_release.py v0.0.0-local dist
python3 -B tests/browser/check_projects.py --public-dir app/public
```

Run the API tests against a disposable deployment. They create and delete records.

```sh
PROJECTS_TEST_API=http://127.0.0.1:8080/apps/projects/api/ python3 -m unittest discover -s tests
```

The manifest grants HTTP, SQL and Unicode text measurement, plus access to the
Apps registry binding when present.

- [Requirements vault](requirements/index.md)
- [Approved OS 27 design](requirements/approval/index.md)
