"""Functional tests against a disposable app deployed to NeoCloud."""
import json
import os
import unittest
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from uuid import uuid4

BASE = os.environ.get("PROJECTS_TEST_API")


@unittest.skipUnless(BASE, "Set PROJECTS_TEST_API to a disposable Projects deployment")
class ProjectsTest(unittest.TestCase):
    def call(self, path, method="GET", body=None, status=200):
        encoding = json.dumps(body).encode() if body is not None else None
        request = Request(BASE + path, encoding, {"Content-Type": "application/json"}, method=method)
        try:
            with urlopen(request, timeout=10) as response:
                self.assertEqual(status, response.status)
                return json.load(response) if status != 204 else None
        except HTTPError as error:
            self.assertEqual(status, error.code, error.read().decode())

    def test_board_and_page_lifecycle(self):
        key = "T" + uuid4().hex[:4].upper()
        project = self.call("projects", "POST", {"name": "Test project", "key": key}, 201)
        project_id = project["id"]
        self.addCleanup(self.call, f"projects/{project_id}", "DELETE", status=204)
        issue = self.call(f"projects/{project_id}/issues", "POST", {"title": "Review accessibility"}, 201)
        other = self.call("agent/issues", "POST", {"project": key.lower(), "title": "Refine keyboard", "priority": "high"}, 201)
        self.assertEqual((f"{key}-1", f"{key}-2"), (issue["key"], other["key"]))
        changed = self.call(f"issues/{issue['id']}", "PATCH", {
            "title": issue["title"], "description": "Edited", "type": "task",
            "priority": "high", "status": "doing",
        })
        self.assertEqual(("doing", "Edited"), (changed["status"], changed["description"]))
        self.call(f"issues/{issue['id']}", "DELETE", status=204)
        self.assertEqual(f"{key}-3", self.call(f"projects/{project_id}/issues", "POST", {"title": "Review copy"}, 201)["key"])
        self.assertEqual("done", self.call("agent/move", "POST", {"key": other["key"], "status": "done"})["status"])
        self.assertEqual(other["key"], self.call(f"agent/issues?project={key}&status=done")["issues"][0]["key"])

        page = self.call(f"projects/{project_id}/pages", "POST", {"title": "Brief"}, 201)
        child = self.call("agent/page", "POST", {"project": key, "title": "Decisions", "body": "Risks.", "under": "Brief"}, 201)
        self.assertTrue(child["created"])
        self.assertEqual("Brief", self.call(f"agent/pages?project={key}")["pages"][1]["parent"])
        edited = self.call(f"pages/{page['id']}", "PATCH", {"title": "Brief", "body": "Approved.", "revision": page["revision"]})
        self.assertEqual(page["revision"] + 1, edited["revision"])
        self.call(f"pages/{page['id']}", "PATCH", {"title": "Brief", "body": "Older.", "revision": page["revision"]}, 409)
        self.call(f"pages/{page['id']}", "DELETE", status=204)
        self.assertEqual([], self.call(f"agent/pages?project={key}")["pages"])
