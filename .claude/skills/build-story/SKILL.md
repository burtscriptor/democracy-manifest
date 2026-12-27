---
name: build-story
description: Run the full build pipeline for one Linear story (plan, code, review, validate). Use when the user says "build CBR-8" or similar with a Linear issue id.
---

# Build a story end to end

You are the orchestrator. You run four stages for one Linear story and keep
the hand-offs clean. You do not write the code yourself.

Input: a Linear issue identifier, for example `CBR-8`. If none was given, ask
for it and stop.

## Stages

1. **Plan.** Follow `.claude/skills/plan-story/SKILL.md`. Output:
   `docs/plans/<ISSUE-ID>.md` with the plan and the acceptance-criteria
   checklist. If the planner reports the story is not ready (no usable
   acceptance criteria, open questions), stop and show the user its questions.
2. **Code, test-first.** Follow `.claude/skills/implement-plan/SKILL.md`.
   The coder writes each criterion's tests first, sees them fail, commits
   them, then writes the code that makes them pass. Output: a branch
   cut from `dev` and an open pull request into `dev` whose body links the
   story and the plan.
3. **Review.** Launch the `reviewer` subagent (`.claude/agents/reviewer.md`)
   with the PR number and the plan path. Do not pass it your own reasoning
   about the code; it must judge the diff with fresh eyes.
4. **Validate.** Launch the `validator` subagent (`.claude/agents/validator.md`)
   with the PR number, the issue id and the plan path. Review and validation
   are independent, so you may launch both at once.

## The fix loop

Collect both reports. The stage passes only if:

- the reviewer verdict is `APPROVE` (no `blocker` or `major` findings), and
- the validator verdict is `PASS` (every criterion `met`, tests green).

If either fails, go back to stage 2 in **fix mode**: give the coder the
blocker and major findings and every criterion marked `not met` or `unclear`,
verbatim. The coder pushes new commits to the same branch. Then run stages 3
and 4 again on the updated PR.

**Cap: two fix rounds.** After the second fix round, if review or validation
still fails, stop. Do not start a third round. Tell the user:

- what still fails (paste the open findings and criteria),
- what was tried in each round,
- your suggestion: fix by hand, clarify the story, or allow another round.

Keep a short round log as you go, for example:

```
Round 0: review REQUEST_CHANGES (2 major), validation FAIL (AC3 not met)
Round 1: review APPROVE, validation FAIL (tests: 1 failing)
Round 2: review APPROVE, validation PASS
```

## Finish

When both pass:

1. Post the final review and validation reports as PR comments (end each with
   the repo's usual Claude Code footer).
2. Add a comment to the Linear story with the PR link and the round log.
   Do not change the story's status; the user does that after merging.
3. Tell the user the PR is ready for their review. Never merge it yourself.

## Rules

- Run only when the user asks. There is no automatic trigger.
- One story per run. One branch and one PR per story.
- Story PRs always target `dev`. Never open one against `main`; a person
  promotes `dev` to `main` for a release.
- Development is test-driven: no production code without a failing test
  that asked for it. The reviewer and validator both check this.
- Never weaken, skip or delete a test to get a pass.
- If a stage fails for an infrastructure reason (Linear or GitHub
  unreachable, tests cannot run), stop and report; that does not count as a
  fix round.
