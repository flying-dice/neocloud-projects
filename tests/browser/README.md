# Projects browser acceptance

CI builds the Projects assets, creates a release archive, then serves its
extracted public directory under the NeoCloud app mount. Chromium and
WebKit exercise the same touch-enabled and keyboard flows from the user interface.

From the repository root on macOS or Linux:

```sh
npm ci --ignore-scripts
npm run build
scratch=$(mktemp -d)
archive=$(python3 scripts/package_release.py v0.0.0-ci "$scratch")
tar -xzf "$archive" -C "$scratch"
python3 -m pip install -r tests/browser/requirements.txt
python3 -m playwright install chromium
python3 tests/browser/check_projects.py --public-dir "$scratch/public"
```

Use `--browser webkit` for WebKit after installing that browser. The fixture
implements the HTTP interactions exercised by these checks, including an
unavailable workspace, a refused save, and a concurrent page revision.
The API suite in `tests/test_api.py` checks the NeoCloud service separately.
