---
name: implement-plan
description: Implement a story's plan from docs/plans/<ISSUE-ID>.md on a branch and open a pull request, or push fixes for review and validation findings. Use as stage 2 of build-story.
---

# Implement a plan

Input: an issue id and its plan, `docs/plans/<ISSUE-ID>.md`. In **fix mode**
you also get a list of review findings and failed acceptance criteria.

## First run

1. Read the plan in full. If its status is not `READY`, stop and report.
2. Run `git fetch origin dev`, then create a branch from `origin/dev` (not
   `main`, which is for releases):
   `<issue-id-lowercase>-<short-slug>`, for example `cbr-8-postcode-lookup`.
   If the branch exists, check it out instead of making a new one.
3. Commit the plan file on its own: `docs: plan for <ISSUE-ID>`.
4. Work test-first (TDD), one acceptance criterion at a time, in plan order:
   1. **Red.** Write the tests the plan lists for this criterion, and nothing
      else. Run them and confirm they fail, and fail for the right reason (the
      behaviour is missing, not a typo, import error or broken fixture).
      Commit: `test(<ISSUE-ID>): AC<n> <short name> (red)`.
   2. **Green.** Write the least code that makes those tests pass. Run the
      whole suite: the new tests pass and nothing else broke. Commit:
      `feat(<ISSUE-ID>): AC<n> <short name>`.
   3. **Refactor.** Tidy the code and tests with the suite staying green.
      Commit only if something changed: `refactor(<ISSUE-ID>): ...`.

   Do not write production code that no failing test asked for. If you find
   you need behaviour the plan's test list missed, add the test first, then
   note it under **Deviations from plan**. Follow the existing code style and
   patterns. If you must depart from the plan, note the change and the
   reason in the PR body under **Deviations from plan**.
5. Run the full test suite, and the linter and type checker if the repo has
   them. Everything must be green before you push.
6. Push the branch and open a pull request with `dev` as the base. GitHub
   preselects `main`, so set the base explicitly:
   - Title: `<ISSUE-ID>: <story title>`
   - Body:
     ```markdown
     Story: <Linear URL>
     Plan: docs/plans/<ISSUE-ID>.md

     ## What changed
     ## How each acceptance criterion is covered
     - AC1: <test name or file> — red in <commit>, green in <commit>
     ## Deviations from plan
     ## How to test by hand
     ```
   Open it as a draft until review and validation pass.

## Fix mode

1. Check out the existing branch and pull.
2. Address each finding and each failed criterion, test-first: for a bug or
   an unmet criterion, first write a test that reproduces it and fails
   (commit it), then fix the code so it passes. If you believe a finding is
   wrong, say why in one sentence instead.
3. Run the tests again. Push new commits; never force-push or rewrite history.
4. Return a list: finding, then `fixed in <commit>` or `disputed: <reason>`.

## Rules

- You do not judge your own work. Do not claim the PR is approved or that
  acceptance criteria are met; the reviewer and validator decide that.
- Never skip, disable or delete a test, and never loosen an assertion, to
  make the suite pass. Once a red test is committed, change it only to fix a
  genuine mistake in the test, and say so in the commit message.
- If the repo has no test runner yet, setting one up is the first red step:
  add the runner and one failing test before any feature code.
- No secrets, API keys or personal data in code, tests or fixtures.
- Stay inside the plan's scope. Note anything else you notice as a follow-up
  in the PR body rather than fixing it.
