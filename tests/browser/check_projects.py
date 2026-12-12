"""Exercise the packaged Projects workspace with Chromium or WebKit."""

import argparse
from pathlib import Path
import re
import unittest
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

from workspace import Workspace, serve


class ProjectsBrowser(unittest.TestCase):
    def setUp(self):
        self.workspace = Workspace()
        self.url = self.enterContext(serve(options.public_dir, self.workspace))
        self.context = browser.new_context(has_touch=True, reduced_motion="reduce",
                                           locale="en-US", timezone_id="UTC")
        self.addCleanup(self.context.close)
        self.page = self.context.new_page()
        self.page.set_default_timeout(5000)
        self.errors = []
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.page.on("response", self.check_asset)
        origin = re.escape(f"http://{urlsplit(self.url).netloc}/")
        self.context.route(re.compile(rf"^(?!{origin})https?://"), self.reject_external)

    def tearDown(self):
        self.assertEqual([], self.errors)
        self.assertEqual([], self.workspace.unexpected)

    def check_asset(self, response):
        if response.status >= 400 and "/api/" not in response.url:
            self.errors.append(f"{response.status} {response.url}")

    def reject_external(self, route):
        self.errors.append(f"External request: {route.request.url}")
        route.abort()

    def open(self, width=1032, height=1376, theme="light"):
        self.page.set_viewport_size(dict(width=width, height=height))
        self.page.emulate_media(color_scheme=theme)
        self.page.goto(self.url + "/")

    def button(self, name, scope=None):
        if isinstance(name, str):
            name = re.compile(f"^{re.escape(name)}$", re.I)
        scope = self.page if scope is None else scope
        return scope.get_by_role("button", name=name).filter(visible=True)

    def field(self, name):
        return self.page.get_by_role("textbox", name=name, exact=True).filter(visible=True)

    def lane(self, status):
        return self.page.get_by_test_id(f"lane-{status}")

    def tab(self, name):
        self.page.get_by_test_id(f"project-view-{name.lower()}").tap()

    def row(self, text, scope=None):
        return self.button(re.compile(rf"^{re.escape(text)}"), scope)

    def capture(self, name):
        if options.screenshots:
            self.page.evaluate("document.fonts.ready")
            self.page.screenshot(
                path=options.screenshots / f"{options.browser}-{name}.png",
                animations="disabled",
            )

    def assert_toolbar_center(self, test_id):
        control = self.page.get_by_test_id(test_id)
        target = control.bounding_box()
        icon = control.locator("ui-image-view").bounding_box()
        self.assertAlmostEqual(target["width"], 44, delta=0.5)
        self.assertAlmostEqual(target["height"], 44, delta=0.5)
        for axis, side in (("x", "width"), ("y", "height")):
            self.assertAlmostEqual(
                target[axis] + target[side] / 2,
                icon[axis] + icon[side] / 2,
                delta=2,
            )

    def long_press(self, locator):
        """A touch held 600 ms in place: the card's and the project row's menu on touch."""
        box = locator.bounding_box()
        point = dict(clientX=box["x"] + box["width"] / 2, clientY=box["y"] + box["height"] / 2,
                     pointerType="touch", isPrimary=True, pointerId=7, bubbles=True)
        locator.dispatch_event("pointerdown", point)
        self.page.wait_for_timeout(600)
        locator.dispatch_event("pointerup", point)

    def no_overflow(self):
        self.assertLessEqual(self.page.evaluate("document.documentElement.scrollWidth"),
                             self.page.viewport_size["width"])

    def edit_brief(self):
        self.tab("Pages")
        self.row("Design brief").tap()
        self.button("Edit").tap()
        return self.field("Text")

    def test_reference_board_and_toolbar_placement(self):
        self.workspace.use_approved_board()
        for name, width, height in (
            ("desktop", 1280, 900), ("ipad", 1032, 1352), ("tablet", 834, 1210),
            ("landscape", 874, 402), ("iphone", 402, 815),
        ):
            for theme in ("light", "dark"):
                with self.subTest(name=name, theme=theme):
                    self.open(width, height, theme)
                    expect(self.page.get_by_test_id("project-title")).to_have_text("Site refresh")
                    board = self.page.get_by_test_id("project-board")
                    expect(self.lane("todo")).to_be_visible()
                    if width < 900:
                        self.assert_toolbar_center("sidebar-toggle")
                        self.assert_toolbar_center("compact-add")
                    if name == "ipad":
                        sidebar = self.page.get_by_test_id("projects-sidebar").bounding_box()
                        self.assertAlmostEqual(sidebar["width"], 220, delta=1)
                        self.assertAlmostEqual(board.bounding_box()["x"], 220, delta=1)
                    if name == "iphone":
                        lane = self.lane("todo").bounding_box()
                        self.assertAlmostEqual(lane["x"], 17, delta=1)
                        self.assertAlmostEqual(lane["width"], 270, delta=1)
                    self.no_overflow()
                    self.capture(f"reference-{name}-{theme}")

    def test_fleet_layout_and_board_order(self):
        for width, height in ((1032, 1376), (834, 1210), (402, 874), (360, 420)):
            backgrounds = {}
            for theme in ("light", "dark"):
                with self.subTest(width=width, theme=theme):
                    self.open(width, height, theme)
                    board = self.page.get_by_test_id("project-board")
                    expect(board).to_be_visible()
                    expect(self.page.get_by_test_id("project-title")).to_contain_text("Website")
                    expect(self.lane("todo").get_by_test_id(re.compile("^issue-card-"))).to_have_count(2)
                    self.assertEqual(
                        ["issue-card-WEB-2", "issue-card-WEB-1"],
                        self.lane("todo").get_by_test_id(re.compile("^issue-card-")).evaluate_all(
                            "(cards) => cards.map(card => card.dataset.testid)"
                        ),
                    )
                    expect(self.lane("doing").get_by_test_id("issue-card-WEB-3")).to_be_visible()
                    expect(self.lane("done").get_by_text("No Issues")).to_be_visible()
                    sidebar = self.page.get_by_test_id("projects-sidebar")
                    if width >= 900:
                        expect(sidebar).to_be_visible()
                        self.assertLess(sidebar.bounding_box()["x"], board.bounding_box()["x"])
                    else:
                        expect(self.button("Project list")).to_be_visible()
                    client, scroll = board.evaluate("(board) => [board.clientWidth, board.scrollWidth]")
                    if width < 640:
                        self.assertGreater(scroll, client)
                        board_box = board.bounding_box()
                        next_lane = self.lane("doing").bounding_box()
                        right_edge = board_box["x"] + board_box["width"]
                        self.assertLess(next_lane["x"], right_edge, "The next lane should peek")
                        self.assertGreater(next_lane["x"] + next_lane["width"], right_edge)
                    elif width >= 900:
                        self.assertLessEqual(scroll, client + 1)
                    self.no_overflow()
                    backgrounds[theme] = self.lane("todo").evaluate(
                        "(lane) => getComputedStyle(lane).backgroundColor"
                    )
                    card = self.page.get_by_test_id("open-issue-WEB-1")
                    expect(card).to_have_accessible_name(
                        re.compile(r"WEB-1.*Refine navigation.*Low.*Task.*To Do")
                    )
                    for tag in ("ui-window", "ui-button"):
                        self.assertTrue(self.page.evaluate("tag => !!customElements.get(tag)", tag))
                        self.assertGreater(self.page.locator(tag).count(), 0)
            if len(backgrounds) == 2:
                self.assertNotEqual(backgrounds["light"], backgrounds["dark"])

    def test_card_geometry_at_ipad_width(self):
        """The approved card at 1032: a 220 sidebar, Add Issue at the top right, a 32 pt capsule view selector, three
        lanes on the white pane in grouped islands, pills in the priority and accent tones and assigned project colours."""
        self.workspace.use_approved_board()
        for theme in ("light", "dark"):
            with self.subTest(theme=theme):
                self.open(1032, 1352, theme)
                expect(self.page.get_by_test_id("project-title")).to_have_text("Site refresh")
                add = self.page.get_by_test_id("wide-add")
                expect(add).to_be_visible()
                box = add.bounding_box()
                # P1: no "…" buttons the card does not draw, and Add Issue's trailing edge 27 pt in from the window.
                self.assertAlmostEqual(1032 - (box["x"] + box["width"]), 27, delta=2)
                self.assertGreaterEqual(box["height"], 44)
                expect(self.page.get_by_test_id("project-menu")).to_have_count(0)
                expect(self.page.get_by_test_id(re.compile("^issue-actions-"))).to_have_count(0)
                self.assertEqual(0, self.page.locator('[data-testid="project-board"] [aria-label^="Move"]').count())
                tabs = self.page.get_by_test_id("project-tabs").bounding_box()
                self.assertAlmostEqual(tabs["height"], 32, delta=0.5)
                self.assertAlmostEqual(tabs["x"], 246, delta=1)
                lanes = [self.lane(status).bounding_box() for status in ("todo", "doing", "done")]
                self.assertAlmostEqual(lanes[0]["x"], 238, delta=1)
                for lane in lanes:
                    self.assertAlmostEqual(lane["width"], 250, delta=1)
                colors = self.page.evaluate("""() => {
                    const color = selector => getComputedStyle(document.querySelector(selector)).color;
                    const bg = selector => getComputedStyle(document.querySelector(selector)).backgroundColor;
                    return {
                        pane: bg('[aria-label="Project workspace"]'), lane: bg('[data-testid="lane-todo"]'),
                        card: bg('[data-testid="open-issue-WEB-17"]'),
                        high: color('[data-testid="issue-card-WEB-17"] .ui-pill[data-tone="red"]'),
                        task: color('[data-testid="issue-card-WEB-17"] .ui-pill[data-tone="tint"]'),
                        accent: getComputedStyle(document.querySelector('[data-testid="wide-add"]')).getPropertyValue('--ui-tint'),
                        component: color('[data-testid="project-UI"] .ui-list-media'),
                        onboarding: color('[data-testid="project-ONB"] .ui-list-media'),
                    };
                }""")
                self.assertNotEqual(colors["pane"], colors["lane"])
                self.assertEqual(colors["pane"], colors["card"])
                self.assertNotEqual(colors["high"], colors["task"])
                self.assertEqual(len({colors["task"], colors["component"], colors["onboarding"]}), 3)
                self.no_overflow()

    def test_focus_follows_the_workspace_across_widths(self):
        """observeWorkspaceBreakpointFocus: the opener at 834, the sidebar heading at 1032, and back, for a resized
        window and for the Launcher's resized app frame."""
        self.open(834, 1112)
        toggle = self.page.get_by_test_id("sidebar-toggle")
        heading = self.page.get_by_test_id("projects-sidebar-title")
        toggle.focus()
        self.page.set_viewport_size(dict(width=1032, height=1112))
        expect(heading).to_be_focused()
        self.page.set_viewport_size(dict(width=834, height=1112))
        expect(toggle).to_be_focused()

        self.page.set_viewport_size(dict(width=1200, height=1112))
        self.page.set_content(f'<iframe src="{self.url}/" style="width: 834px; height: 1000px; border: 0"></iframe>')
        frame = self.page.frame_locator("iframe")
        resize = lambda width: self.page.locator("iframe").evaluate("(frame, width) => { frame.style.width = width + 'px'; }", width)
        toggle, heading = frame.get_by_test_id("sidebar-toggle"), frame.get_by_test_id("projects-sidebar-title")
        expect(frame.get_by_test_id("project-title")).to_contain_text("Website")
        for _ in range(3):
            toggle.focus()
            expect(toggle).to_be_focused()
            resize(1032)
            expect(heading).to_be_focused()
            resize(834)
            expect(toggle).to_be_visible()
            expect(toggle).to_be_focused()

    def test_taps_on_toolbar_actions_open_what_they_name(self):
        """A tap that opens a pane or a sheet stays there: its click does not land on what opened under the finger."""
        self.open(402, 874)
        self.page.get_by_test_id("sidebar-toggle").tap()
        expect(self.page.get_by_test_id("projects-sidebar-title")).to_be_visible()
        self.page.wait_for_timeout(300)
        expect(self.page.get_by_test_id("sidebar-back")).to_be_focused()
        self.page.get_by_test_id("sidebar-back").tap()
        expect(self.page.get_by_test_id("sidebar-toggle")).to_be_visible()
        self.page.wait_for_timeout(300)
        expect(self.page.get_by_test_id("projects-sidebar-title")).to_be_hidden()
        self.page.get_by_test_id("open-issue-WEB-1").tap()
        self.page.wait_for_timeout(300)
        expect(self.page.get_by_role("dialog", name="WEB-1")).to_be_visible()
        expect(self.page.get_by_test_id("field-title")).to_be_focused()
        self.assertEqual("todo", self.workspace.issues[1]["status"])

    def test_status_picker_and_drag_move_an_issue(self):
        """Decision 007: the issue's Status picker and dragging both move a card, and the move offers Undo."""
        self.open()
        self.page.get_by_test_id("open-issue-WEB-1").click()
        self.page.get_by_test_id("field-status").get_by_role("tab", name="In Progress").click()
        self.button("Save").click()
        expect(self.lane("doing").get_by_test_id("issue-card-WEB-1")).to_be_visible()
        expect(self.page.get_by_role("status").filter(has_text="Moved to In Progress")).to_be_visible()
        self.page.get_by_test_id("issue-card-WEB-1").drag_to(self.lane("done"))
        expect(self.lane("done").get_by_test_id("issue-card-WEB-1")).to_be_visible()
        self.assertEqual("done", self.workspace.issues[1]["status"])

    def test_keyboard_moves_an_issue_through_its_status_picker(self):
        """Decision 007 by keyboard alone: Tab to the card, open it, choose In Progress in Status, and save."""
        self.open()
        card = self.page.get_by_test_id("open-issue-WEB-1")
        card.focus()
        self.page.keyboard.press("Enter")
        expect(self.page.get_by_test_id("field-title")).to_be_focused()
        status = self.page.get_by_test_id("field-status")
        # The Kit's segmented host is itself a Tab stop before its selected segment (a Kit item, not this app's).
        for _ in range(2):
            self.page.keyboard.press("Tab")
            if status.evaluate("(el) => el.shadowRoot.activeElement?.getAttribute('role') === 'tab'"):
                break
        expect(status.get_by_role("tab", name="To Do")).to_be_focused()
        self.page.keyboard.press("ArrowRight")
        expect(status.get_by_role("tab", name="In Progress")).to_have_attribute("aria-selected", "true")
        self.page.keyboard.press("ControlOrMeta+s")
        expect(self.lane("doing").get_by_test_id("issue-card-WEB-1")).to_be_visible()
        expect(self.page.get_by_role("status").filter(has_text="Moved to In Progress")).to_be_visible()
        self.assertEqual("doing", self.workspace.issues[1]["status"])

    def test_card_menu_deletes_an_issue(self):
        """Story 009 from the card's menu (a secondary click), and from the issue's own Delete."""
        self.open()
        self.page.get_by_test_id("open-issue-WEB-1").click(button="right")
        self.button("Delete Issue").click()
        expect(self.page.get_by_text("It cannot be brought back.")).to_be_visible()
        self.page.get_by_test_id("confirm-delete").click()
        expect(self.page.get_by_test_id("issue-card-WEB-1")).to_have_count(0)
        expect(self.page.get_by_test_id("project-title")).to_be_focused()
        self.page.get_by_test_id("open-issue-WEB-2").click()
        self.page.get_by_test_id("editor-delete").click()
        self.page.get_by_test_id("confirm-delete").click()
        expect(self.page.get_by_test_id("issue-card-WEB-2")).to_have_count(0)

    def test_mount_without_trailing_slash_loads_packaged_modules(self):
        self.page.goto(self.url)
        expect(self.page.get_by_test_id("project-title")).to_contain_text("Website")
        expect(self.page.get_by_test_id("project-board")).to_be_visible()

    def test_page_markdown_contains_long_code_without_page_overflow(self):
        code = "const path = " + "long" * 80
        self.workspace.pages[1]["body"] = f"## Scope\n\n```js\n{code}\n```"
        self.open(360, 420)
        self.tab("Pages")
        self.row("Design brief").tap()
        expect(self.page.get_by_role("heading", name="Scope", exact=True)).to_be_visible()
        block = self.page.locator("pre").filter(visible=True)
        expect(block).to_contain_text(code)
        width, client = block.evaluate("(block) => [block.scrollWidth, block.clientWidth]")
        self.assertGreater(width, client)
        self.no_overflow()

    def test_dirty_editor_can_keep_or_discard_changes(self):
        self.open(402, 874)
        draft = self.edit_brief()
        draft.fill("Keep me until I choose")
        self.button("Cancel").tap()
        self.button("Keep Editing").tap()
        expect(draft).to_have_value("Keep me until I choose")
        self.button("Cancel").tap()
        self.button("Discard Changes").tap()
        expect(draft).to_have_count(0)
        expect(self.page.get_by_test_id("page-body")).to_have_text("The first draft")

    def test_compact_keyboard_opens_project_and_touch_switches_views(self):
        self.open(360, 420)
        self.button("Project list").press("Enter")
        self.page.get_by_test_id("project-STU").press("Enter")
        expect(self.page.get_by_test_id("project-title")).to_contain_text("Studio")
        self.page.get_by_test_id("project-view-board").press("ArrowRight")
        expect(self.page.get_by_test_id("project-view-issues")).to_be_focused()
        expect(self.page.get_by_text("No Issues", exact=True)).to_be_visible()
        self.tab("Pages")
        expect(self.page.get_by_text("No Pages", exact=True)).to_be_visible()
        self.no_overflow()

    def test_project_key_refusal_then_create_and_delete(self):
        self.open()
        expect(self.page.get_by_test_id("project-title")).to_have_text("Website")
        self.page.get_by_test_id("new-project").tap()
        name, key = self.field("Name"), self.field("Key")
        name.fill("Field Study")
        self.button("Cancel").tap()
        self.button("Keep Editing").tap()
        expect(name).to_have_value("Field Study")
        key.fill("WEB")
        self.button("Add").press("Enter")
        expect(self.page.get_by_text("That project key is already used.")).to_be_visible()
        expect(name).to_have_value("Field Study")
        key.fill("FST")
        self.button("Add").press("Enter")
        expect(self.page.get_by_test_id("project-title")).to_contain_text("Field Study")
        # Story 003 without a More button: the project's own row opens its menu (here from the keyboard).
        expect(self.page.get_by_test_id("project-menu")).to_have_count(0)
        self.page.get_by_test_id("project-FST").press("Shift+F10")
        expect(self.page.get_by_role("dialog", name="Project actions")).to_be_visible()
        self.button("Delete Project").tap()
        expect(self.page.get_by_text(re.compile("issues and .*pages are deleted"))).to_be_visible()
        self.button(re.compile(r"^(OK|Delete)$", re.I)).tap()
        expect(self.page.get_by_test_id("project-title")).to_contain_text("Website")
        expect(self.page.get_by_test_id("project-FST")).to_have_count(0)

    def test_touch_move_undo_and_reload(self):
        """Story 006 without an actions button: a long press on the card opens its menu, and so does Shift+F10."""
        self.open(402, 874)
        self.long_press(self.page.get_by_test_id("open-issue-WEB-1"))
        expect(self.page.get_by_role("dialog", name="WEB-1 actions")).to_be_visible()
        expect(self.page.get_by_test_id("editor")).to_be_hidden()
        self.assertEqual("todo", self.workspace.issues[1]["status"])
        self.button("Move to In Progress").tap()
        moved = self.lane("doing").get_by_test_id("issue-card-WEB-1")
        expect(moved).to_be_visible()
        expect(self.page.get_by_role("status").filter(has_text="Moved to In Progress")).to_be_visible()
        self.button("Undo").tap()
        expect(self.lane("todo").get_by_test_id("issue-card-WEB-1")).to_be_visible()
        self.page.get_by_test_id("open-issue-WEB-1").press("Shift+F10")
        expect(self.page.get_by_role("dialog", name="WEB-1 actions")).to_be_visible()
        self.button("Move to Done").press("Enter")
        expect(self.lane("done").get_by_test_id("issue-card-WEB-1")).to_be_visible()
        self.page.reload()
        self.tab("Issues")
        expect(self.row("Refine navigation")).to_contain_text("Done")

    def test_issue_create_edit_and_key_is_never_reused(self):
        self.open()
        def add():
            self.button("Add issue").first.tap()
        add()
        self.field("Title").fill("Check mobile navigation")
        self.button("Add").tap()
        expect(self.lane("todo").get_by_test_id("issue-card-WEB-4")).to_contain_text("Check mobile navigation")
        self.tab("Issues")
        self.row("Check mobile navigation").tap()
        self.field("Title").fill("Check keyboard navigation")
        self.field("Description").fill("Walk through the keyboard changes.")
        self.button("Save").tap()
        self.row("Check keyboard navigation").tap()
        expect(self.field("Description")).to_have_value("Walk through the keyboard changes.")
        self.button("Delete").tap()
        expect(self.page.get_by_text(re.compile(r"Delete .*Check keyboard navigation"))).to_be_visible()
        self.button(re.compile(r"^(OK|Delete)$", re.I)).last.tap()
        expect(self.row("Check keyboard navigation")).to_have_count(0)
        add()
        self.field("Title").fill("Check remaining work")
        self.button("Add").tap()
        expect(self.row("Check remaining work")).to_contain_text("WEB-5")

    def test_subpage_and_cascade(self):
        self.open()
        self.tab("Pages")
        self.row("Design brief").tap()
        self.button("New Page Under It").tap()
        self.field("Title").fill("Open questions")
        self.button("Add").tap()
        self.field("Text").fill("Confirm the release order.")
        self.button("Save").tap()
        self.page.get_by_test_id("reader-back").tap()
        self.page.get_by_test_id("reader-back").tap()
        expect(self.row("Design brief")).to_contain_text(re.compile("1 subpage"))
        expect(self.row("Open questions")).to_contain_text("Confirm the release order.")
        self.page.reload()
        self.tab("Pages")
        self.row("Open questions").tap()
        expect(self.page.get_by_test_id("page-body")).to_have_text("Confirm the release order.")
        self.page.get_by_test_id("reader-back").tap()
        self.button("Page actions").tap()
        self.button("Delete Page").tap()
        expect(self.page.get_by_text(re.compile("pages under it are deleted"))).to_be_visible()
        self.button(re.compile(r"^(OK|Delete)$", re.I)).last.tap()
        expect(self.page.get_by_text("No Pages", exact=True)).to_be_visible()

    def test_failed_page_save_preserves_long_draft_and_retry_persists(self):
        self.open(360, 420)
        draft = self.edit_brief()
        text = "unbroken" * 200
        draft.fill(text)
        self.workspace.refuse_save = True
        self.button("Save").tap()
        expect(self.page.get_by_text("Save unavailable. Your draft is still here.")).to_be_visible()
        expect(draft).to_have_value(text)
        self.no_overflow()
        width, client = draft.evaluate("(field) => [field.scrollWidth, field.clientWidth]")
        self.assertLessEqual(width, client + 1)
        viewport = self.page.locator('meta[name="viewport"]').get_attribute("content")
        self.assertNotRegex(viewport, r"user-scalable\s*=\s*no|maximum-scale\s*=\s*1\b")
        self.workspace.refuse_save = False
        self.button("Save").tap()
        expect(draft).to_have_count(0)
        self.page.reload()
        self.tab("Pages")
        self.row("Design brief").tap()
        expect(self.page.get_by_test_id("page-body")).to_have_text(text)

    def test_agent_conflict_keeps_local_text_until_explicit_save(self):
        self.open()
        draft = self.edit_brief()
        draft.fill("My draft")
        self.workspace.pages[1].update(body="Agent draft", revision=2)
        expect(self.page.get_by_text(re.compile("changed elsewhere"))).to_be_visible(timeout=8500)
        expect(draft).to_have_value("My draft")
        self.button("Save").tap()
        expect(self.page.get_by_test_id("page-body")).to_have_text("My draft")

    def test_agent_write_during_save_requires_a_second_save(self):
        self.open()
        draft = self.edit_brief()
        draft.fill("My draft")
        self.workspace.concurrent_body = "Agent draft"
        self.button("Save").tap()
        expect(self.page.get_by_text(re.compile("Review this draft"))).to_be_visible()
        expect(draft).to_have_value("My draft")
        self.assertEqual(self.workspace.pages[1]["body"], "Agent draft")
        self.button("Save").tap()
        expect(self.page.get_by_test_id("page-body")).to_have_text("My draft")

    def test_retry_failed_workspace_load(self):
        self.workspace.refuse_load = True
        self.open(360, 420)
        expect(self.page.get_by_text("Workspace unavailable.")).to_be_visible()
        retry = self.button("Try Again")
        expect(retry).to_have_count(1)
        self.workspace.refuse_load = False
        retry.tap()
        expect(self.page.get_by_test_id("project-title")).to_contain_text("Website")
        expect(retry).to_have_count(0)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", choices=("chromium", "webkit"), default="chromium")
    parser.add_argument("--browser-executable", type=Path)
    parser.add_argument("--public-dir", type=Path, required=True)
    parser.add_argument("--screenshots", type=Path)
    parser.add_argument("tests", nargs="*")
    options = parser.parse_args()
    if options.screenshots:
        options.screenshots.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        browser = getattr(playwright, options.browser).launch(executable_path=options.browser_executable)
        test_names = [f"ProjectsBrowser.{name}" if name.startswith("test_") else name
                      for name in options.tests]
        unittest.main(argv=[__file__, "-v", *test_names])
