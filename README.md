# NeoCloud Projects

Projects keeps an issue board, an issue list and a tree of pages in each project.
The app stores records in its own NeoCloud PostgreSQL schema. Fleet UIKit
components and the page renderer are bundled with the app and served from its
own origin.

## Run locally

```sh
neocloud dev app
```

Open `/apps/projects/` on the dev node. The app also accepts the slashless mount.

## Build and verify

The runtime assets are tracked, so a clean checkout can run or package the app
without installing npm dependencies. Rebuild them after changing the Fleet
entry, the pinned dependencies or the build script.

```sh
npm ci --ignore-scripts
npm run build
git diff --exit-code -- app/public/uikit.js app/public/uikit-notices.txt app/public/vendor
python3 -m unittest discover -s tests
python3 scripts/package_release.py v0.0.0-local dist
```

Run the API tests against a disposable deployment. They create and delete records.

```sh
PROJECTS_TEST_API=http://127.0.0.1:8080/apps/projects/api/ python3 -m unittest discover -s tests
```

The manifest grants HTTP, SQL and Unicode text measurement, plus access to the
Apps registry binding when present.

- [Requirements vault](requirements/index.md)
- [Approved OS 27 design](requirements/approval/index.md)
