"""Disposable state and HTTP transport for the Projects browser contract."""

from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from itertools import count
import json
import re
from threading import Thread
from urllib.parse import urlsplit

MOUNT = "/apps/projects"
NOW = "2026-12-03T12:00:00Z"
LONG_TITLE = "Unbroken" * 24


class Workspace:
    def __init__(self):
        self.projects = {1: dict(id=1, name="Website", key="WEB"),
                         2: dict(id=2, name="Studio", key="STU")}
        self.issues = {
            1: self.issue(1, 1, "WEB-1", "Refine navigation", priority="low"),
            2: self.issue(2, 1, "WEB-2", LONG_TITLE, priority="high"),
            3: self.issue(3, 1, "WEB-3", "Write launch copy", status="doing"),
        }
        self.pages = {1: self.page(1, 1, "Design brief", "The first draft")}
        self.ids = count(10)
        self.issue_numbers = {1: 3}
        self.refuse_load = False
        self.refuse_save = False
        self.concurrent_body = None
        self.unexpected = []

    def use_approved_board(self):
        self.projects = {
            1: dict(id=1, name="Site refresh", key="WEB"),
            2: dict(id=2, name="Component library", key="UI"),
            3: dict(id=3, name="Onboarding", key="ONB"),
        }
        rows = [
            (17, "Review first-run accessibility", "todo", "high", "task"),
            (21, "Proof the release notes", "todo", "medium", "task"),
            (23, "Update the support links", "todo", "low", "task"),
            (12, "Refine keyboard navigation", "doing", "high", "bug"),
            (19, "Capture mobile layouts", "doing", "medium", "task"),
            (8, "Establish the page structure", "done", "medium", "task"),
            (10, "Review the new navigation", "done", "low", "task"),
        ]
        self.issues = {
            number: self.issue(number, 1, f"WEB-{number:02d}", title,
                               status=status, priority=priority, type=kind)
            for number, title, status, priority, kind in rows
        }
        for project_id, key, count in ((2, "UI", 3), (3, "ONB", 2)):
            for number in range(1, count + 1):
                issue_id = project_id * 100 + number
                self.issues[issue_id] = self.issue(issue_id, project_id, f"{key}-{number}",
                                                    f"Open task {number}")
        self.issue_numbers[1] = 23

    @staticmethod
    def issue(id, project_id, key, title, **fields):
        issue = dict(id=id, project_id=project_id, key=key, title=title, description="",
                     status="todo", priority="medium", type="task", created=NOW, updated=NOW)
        issue.update(fields)
        return issue

    @staticmethod
    def page(id, project_id, title, body="", parent_id=None):
        return dict(id=id, project_id=project_id, title=title, body=body, parent_id=parent_id,
                    revision=1, created=NOW, updated=NOW)

    def remove_page(self, id):
        del self.pages[id]
        for child in [page["id"] for page in self.pages.values() if page["parent_id"] == id]:
            self.remove_page(child)

    def reply(self, method, path, data):
        if method == "GET" and path == "workspace":
            if self.refuse_load:
                return 503, {"error": "Workspace unavailable."}
            return 200, {name: [record.copy() for record in getattr(self, name).values()]
                         for name in ("projects", "issues", "pages")}
        if method == "POST" and path == "projects":
            key = data["key"].upper()
            if any(project["key"] == key for project in self.projects.values()):
                return 409, {"error": "That project key is already used."}
            id = next(self.ids)
            self.projects[id] = dict(id=id, name=data["name"], key=key)
            return 201, self.projects[id]
        if method == "POST" and path == "agent/move":
            issue = next(issue for issue in self.issues.values() if issue["key"] == data["key"])
            issue["status"] = data["status"]
            return 200, issue
        create = re.fullmatch(r"projects/(\d+)/(issues|pages)", path)
        if method == "POST" and create:
            project = int(create[1])
            id = next(self.ids)
            if create[2] == "issues":
                number = self.issue_numbers[project] = self.issue_numbers.get(project, 0) + 1
                key = f"{self.projects[project]['key']}-{number}"
                self.issues[id] = self.issue(id, project, key, **data)
                return 201, self.issues[id]
            self.pages[id] = self.page(id, project, data["title"], data.get("body", ""), data.get("parent_id") or None)
            return 201, self.pages[id]
        target = re.fullmatch(r"(projects|issues|pages)/(\d+)", path)
        if target:
            collection, id = target[1], int(target[2])
            records = getattr(self, collection)
            if method == "PATCH" and collection == "pages":
                if self.refuse_save:
                    return 503, {"error": "Save unavailable. Your draft is still here."}
                page = records[id]
                if self.concurrent_body is not None:
                    page.update(body=self.concurrent_body, revision=page["revision"] + 1)
                    self.concurrent_body = None
                if page["revision"] != data.get("revision"):
                    return 409, {"error": "This page changed elsewhere. Your draft is still here."}
                page.update(title=data["title"], body=data["body"], revision=page["revision"] + 1)
                return 200, page
            if method == "PATCH" and collection == "issues":
                records[id].update(data)
                return 200, records[id]
            if method == "DELETE":
                if collection == "pages":
                    self.remove_page(id)
                else:
                    del records[id]
                if collection == "projects":
                    for name in ("issues", "pages"):
                        records = getattr(self, name)
                        for record_id in [r["id"] for r in records.values() if r["project_id"] == id]:
                            del records[record_id]
                return 204, None
        self.unexpected.append(f"{method} {path}")
        return 404, {"error": "Unexpected fixture request."}


@contextmanager
def serve(public_dir, workspace):
    class Handler(SimpleHTTPRequestHandler):
        def translate_path(self, path):
            return super().translate_path(path.removeprefix(MOUNT))

        def log_message(self, *_):
            pass

        def dispatch(self):
            path = urlsplit(self.path).path
            if self.command == "GET" and not path.startswith(f"{MOUNT}/api/"):
                if path == MOUNT:
                    self.path = f"{MOUNT}/index.html"
                if path == MOUNT or path.startswith(f"{MOUNT}/"):
                    return super().do_GET()
                self.send_error(404)
                return
            size = int(self.headers.get("Content-Length", "0"))
            payload = json.loads(self.rfile.read(size)) if size else {}
            status, value = workspace.reply(self.command, path.removeprefix(f"{MOUNT}/api/"), payload)
            body = json.dumps(value).encode("utf-8") if status != 204 else b""
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        do_GET = do_POST = do_PATCH = do_DELETE = dispatch

    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=public_dir)) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}{MOUNT}"
        finally:
            server.shutdown()
            thread.join()
