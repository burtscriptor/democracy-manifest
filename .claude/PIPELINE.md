# The build pipeline

`.claude/` holds a hand-run pipeline that takes a Linear story to a reviewed,
validated pull request. In Claude Code, say **"build CBR-8"** (any issue id).

```
build-story (orchestrator)
  1. plan-story       Linear story  -> docs/plans/<ID>.md (plan + AC checklist)
  2. implement-plan   plan          -> branch off dev + draft PR into dev, TDD per AC: red -> green -> refactor
  3. reviewer agent   PR diff       -> APPROVE / REQUEST_CHANGES      } run in parallel,
  4. validator agent  PR + story    -> PASS / FAIL per criterion      } fresh context
  fail? -> back to 2 with the findings, at most 2 fix rounds, then ask the user
```

| Path | Role |
|------|------|
| `skills/build-story/` | Orchestrator: runs the stages and the fix loop |
| `skills/plan-story/` | Planner |
| `skills/implement-plan/` | Coder |
| `skills/review-pr/` | Review checklist and report format |
| `skills/validate-story/` | Validation steps and report format |
| `agents/reviewer.md` | Subagent that runs the review with read-only intent |
| `agents/validator.md` | Subagent that runs validation, with Linear read access |

## Branches

- `dev`: where work lands. Story branches start here and their PRs target it.
- `main`: releases only. A person merges `dev` into `main` to release.

## Test-driven development

Development is test-driven. The planner turns each acceptance criterion into
a test list; the coder commits the failing tests before the code that makes
them pass; the reviewer checks the commit order and the validator confirms
each test really failed at its red commit.

Needs the Linear connector, GitHub access, and stories with clear acceptance
criteria. The PR is left for a person to merge.
