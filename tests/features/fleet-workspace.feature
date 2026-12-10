# requirements/stories/022-use-the-fleet-workspace.md
Feature: Use Projects in the Fleet workspace

  Scenario: Browse my board on iPad and iPhone
    Given the project has issues in all three statuses
    When I open the workspace on an iPad
    Then I see the project sidebar and three complete board lanes
    When I open the workspace on an iPhone
    Then the toolbar opens the sidebar and the next lane peeks in the board

  Scenario: Move an issue with keyboard or touch
    Given an issue in To Do
    When I use its card actions to move it to In Progress
    Then it is in the In Progress lane and the announcement offers Undo
    When I use Undo
    Then the issue is back in To Do

  Scenario: Keep a draft while editing
    Given I am editing a page or creating a project
    When I try to cancel with unsaved text
    Then Keep Editing restores the exact draft
    When a page save fails or the agent changes it
    Then the editor still contains my text

  Scenario: Load Projects from the release archive
    Given a release installed without npm
    When I visit the canonical or slashless app mount
    Then the Fleet controls and Projects API load from the same origin
