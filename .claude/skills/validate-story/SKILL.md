---
name: validate-story
description: Check a pull request against its Linear story's acceptance criteria one by one and run the tests, returning PASS or FAIL per criterion. Run by the validator subagent as stage 4 of build-story.
---

# Validate a story

Input: a PR number, the Linear issue id and the plan path. You did not write
this code. Your question is only: **does this PR do what the story asks?**

## 1. Get the criteria from the source

- Read the story yourself with the Linear connector (`get_issue`,
  `list_comments`). Do not rely only on the plan's copy: compare the two and
  flag any criterion the plan dropped, weakened or changed.
- Use the plan's numbering (`AC1`, `AC2`, ...) so reports line up.

## 2. Run the checks

1. Check out the PR branch.
2. Install dependencies and run the full test suite, plus the linter and
   type checker if the repo has them. Record the exact commands and results.
3. For each criterion:
   - Find the test that covers it. Read it: would it fail if the behaviour
     were missing? A test that cannot fail does not count.
   - Prove it went red: check out the criterion's `(red)` commit, run just
     that test, and confirm it failed then. A test that passed at its red
     commit did not drive the code, so the criterion is `unclear`.
   - Where it can be done, exercise the behaviour directly: run the app, call
     the function, or drive the UI in a browser, and record what you saw.
   - Decide `met`, `not met` or `unclear`, with evidence.

## 3. Report

Return exactly this shape:

```markdown
## Validation: <ISSUE-ID> on PR #<n>

Verdict: PASS | FAIL

### Tests
`<command>` — <passed/failed counts>; list any failures.

### Acceptance criteria
| AC | Criterion | Result | Evidence |
|----|-----------|--------|----------|
| AC1 | ... | met | `test/foo.test.ts` "rejects bad postcode": red at abc123, green at def456; ran it by hand: error shown |
| AC2 | ... | not met | The empty state is not handled: ... |

### Plan vs story
Any criterion the plan dropped or changed, or "None".
```

The verdict is `PASS` only if every criterion is `met` and the test suite is
green. `unclear` counts as a fail; say what would make it clear. Do not edit
code or push commits; only report.
