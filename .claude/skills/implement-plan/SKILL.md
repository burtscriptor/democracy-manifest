---
name: implement-plan
description: Implement a story's plan from docs/plans/<ISSUE-ID>.md on a branch and open a pull request, or push fixes for review and validation findings. Use as stage 2 of build-story.
---

# Implement a plan

Input: an issue id and its plan, `docs/plans/<ISSUE-ID>.md`. In **fix mode**
you also get a list of review findings and failed acceptance criteria.

## First run

1. Read the plan in full. If its status is not `READY`, stop and report.
2. Create a branch from the latest default branch:
   `<issue-id-lowercase>-<short-slug>`, for example `cbr-8-postcode-lookup`.
   If the branch exists, check it out instead of making a new one.
3. Build what the plan says, in small commits. Follow the existing code
   style and patterns. If you must depart from the plan, note the change and
   the reason in the PR body under **Deviations from plan**.
4. Write the tests the plan lists, one or more for each acceptance criterion.
   Run the full test suite, and the linter and type checker if the repo has
   them. Fix what you broke.
5. Commit the plan file together with the code.
6. Push the branch and open a pull request:
   - Title: `<ISSUE-ID>: <story title>`
   - Body:
     ```markdown
     Story: <Linear URL>
     Plan: docs/plans/<ISSUE-ID>.md

     ## What changed
     ## How each acceptance criterion is covered
     - AC1: <test name or file>
     ## Deviations from plan
     ## How to test by hand
     ```
   Open it as a draft until review and validation pass.

## Fix mode

1. Check out the existing branch and pull.
2. Address each finding and each failed criterion. For each one, either fix
   it or, if you believe the finding is wrong, say why in one sentence.
3. Run the tests again. Push new commits; never force-push or rewrite history.
4. Return a list: finding, then `fixed in <commit>` or `disputed: <reason>`.

## Rules

- You do not judge your own work. Do not claim the PR is approved or that
  acceptance criteria are met; the reviewer and validator decide that.
- Never skip, disable or delete a test, and never loosen an assertion, to
  make the suite pass.
- No secrets, API keys or personal data in code, tests or fixtures.
- Stay inside the plan's scope. Note anything else you notice as a follow-up
  in the PR body rather than fixing it.
