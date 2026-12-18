---
name: review-pr
description: Review a pull request's diff for bugs, security problems and code quality, and return a verdict with findings. Run by the reviewer subagent as stage 3 of build-story.
---

# Review a pull request

Input: a PR number and the plan path. You did not write this code. Judge it
on its own merits.

## 1. Gather

- The diff against the base branch (`git diff origin/<base>...HEAD`, or the
  GitHub API for the PR's files).
- The plan, for intent and scope only. Whether the story is met is the
  validator's job, not yours.
- Enough of the surrounding code to understand each change: callers, the
  functions it touches, related tests.

## 2. Check

**Correctness**
- Logic errors, off-by-one, wrong conditions, unhandled null or empty cases.
- Error handling: failures caught, surfaced to the user, not swallowed.
- Async: missing awaits, race conditions, unhandled promise rejections.
- State and data: mutations in the wrong place, stale data, broken migrations.

**Security**
- Untrusted input reaching queries, HTML, shell commands or file paths
  (injection, XSS, path traversal).
- Secrets or keys in code, config or logs.
- Personal data (names, addresses, emails) logged, leaked to third parties or
  kept longer than needed.
- Missing auth or authorisation checks; over-broad CORS or permissions.
- New dependencies: are they needed, maintained and reputable?

**Quality**
- Readability, naming, and consistency with the codebase's patterns.
- Duplication that should reuse existing code.
- Tests: do they test behaviour, would they fail if the code were wrong?

**Test-first discipline** (this repo works TDD)
- Read `git log --oneline origin/<base>..HEAD`. For each AC there should be a
  `test(...) (red)` commit before the `feat(...)` commit that makes it pass.
- Production code with no test that drives it, or tests added only after
  the code, is a **major** finding.
- Tests that were weakened between the red and green commits (assertions
  loosened, cases removed, skips added) are a **blocker**.
- Accessibility for UI changes: labels, keyboard use, contrast.

## 3. Report

Return exactly this shape:

```markdown
## Review: PR #<n>

Verdict: APPROVE | REQUEST_CHANGES

### Findings
1. [blocker|major|minor|nit] `path/file.ts:42` — what is wrong, why it
   matters, and a concrete fix.

### Notes
Anything good worth keeping, or follow-ups outside this PR's scope.
```

Severity:
- **blocker**: wrong behaviour, data loss, a security hole, or a broken build.
- **major**: likely bug in an edge case, missing error handling, a missing
  test for important behaviour.
- **minor / nit**: style and small improvements; never block on these.

The verdict is `REQUEST_CHANGES` if there is any blocker or major finding,
otherwise `APPROVE`. Every finding needs a file and line and a concrete fix.
Do not edit code or push commits; only report.
