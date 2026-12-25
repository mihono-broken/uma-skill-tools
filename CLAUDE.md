# CLAUDE.md

The race-simulation engine: no UI and no build step, only `tsc` for typechecking and `tsx` for the CLI tools. See `README.md` for the architecture.

This is a fork of [`mackoz/uma-skill-tools`](https://github.com/mackoz/uma-skill-tools) (itself forked from alpha123's), used as a **git submodule** by the matching `uma-tools` fork. Upstream's ticket process (`uma-tools-plans`, PIPE-/HP-/SKL- tickets) needs a private repo and doesn't apply here.

## The submodule workflow

Changes here don't reach `uma-tools` by themselves: commit and push here first, then commit the gitlink bump in `uma-tools` (`git add uma-skill-tools`). A checkout inside `uma-tools/uma-skill-tools/` works the same way; check which one you are in.

One-time setup per clone: `git config core.hooksPath .githooks`. The pre-commit hook refuses home paths, Claude transcript directory names and the patterns in `~/.config/uma-tools/pii-patterns` (POSIX ERE, no `\d`/`\b`/`\w`). Use `--no-verify` only for a real false positive.

## Hard rules

1. **Never hand-edit `data/*/{skill_data,skillnames,course_data}.json`.** They are generated from `master.mdb` by the `.pl` scripts in `tools/`: fix the script and regenerate. When that isn't possible, apply individually verified values with a script, never by hand. `tracknames.json` has no generator and is maintained by hand. The engine reads only `data/jp/`; `data/global/` is there for `uma-tools`' Global build.
2. **Engine-only, no DOM/UI dependencies.** The code runs in a web worker and under plain `tsx`: no Preact, no browser globals.
3. **`Rule30CARng` in `Random.ts` is an alias for a `prando` PRNG,** not a real Rule-30 generator. Seeds don't give the same results as in alpha123's engine.
4. **Pacer skill triggers are sampled once per race slot, not per scenario** (`prepPacerTriggers`, called before the scenario loop). Output with a virtual pacemaker differs from runs before `0861c8f`; that is the fix, not a regression (`docs/adr/0007-pacer-triggers-once-per-slot.md`).
5. **Significant design decisions get an ADR.** Before "fixing" something surprising (RNG shim, field-condition stand-ins, loud unknown-condition errors), read the matching record in `docs/adr/`. When a change settles a question that could have gone another way, add or amend one (format: `docs/adr/README.md`).
6. **`// ANCHOR: <name>` comments are cited by name from upstream's docs.** They may move with their code; don't delete or rename them.

## Known gaps (full list: `README.md`, Caveats)

- **Cooldowns:** `all_corner_random` and the distribution conditions (`near_lane_time`, `change_order_onetime`, `blocked_*`) can re-trigger. `straight_random` and `is_finalcorner_random` never do. `accumulatetime` does only when ANDed with a distribution condition. `tools/replay/replayDiff.ts` pins positions, bypasses conditions and can double-fire.
- **Scaling:** no skill levels (1–10). `ValueScaling.ts` models value usages 2, 13, 22 and 23 and time usages 3 and 7; `RaceSolver.ts` handles 8 and 9. Every other code falls through to `1.0` on purpose (`docs/adr/0013-value-scaling-identity-fallthrough.md`).
- **`accumulatetime` with a distribution condition** may activate earlier than the distribution predicts.
- **16 skill conditions aren't registered** in `ActivationConditions.ts`. Using one throws `ParseError: unknown condition: <name>` when the skill is built, on purpose. `test/race.ts` counts only that error as a vacuous case. `addOpponentDebuff` strips `temptation_opponent_count_*` before parsing (`docs/adr/0014-victim-safe-debuff-conditions.md`).

## Typechecking

- `npm run typecheck` is separate: `npm test` and the `uma-tools` builds don't typecheck.
- It reports 7 known errors, all in `tools/gain.ts` and `tools/dump.ts`. Add none; fixing those is a separate task.
- `strict` is `false` on purpose (`docs/adr/0011-pin-strict-false.md`). Don't turn it on as part of other work: guards in the engine core can change simulation output.
- TypeScript 7 ships no `tsserver`, so editors that use the workspace TypeScript silently lose language features.

## Running tests

`npm test` runs, in order:

1. `lint:tests`: Biome on `test/` only, where `.only`, `.skip`, duplicate hooks and exports are errors. There is no other linter or formatter; don't bulk-format. Don't add `.only`/`.skip` to `prop()` in `test/VitestProp.ts`: Biome can't see through it.
2. `vitest run`: `test/**/*.test.ts` (`docs/adr/0012-vitest-unit-tests.md`).
3. `tsx test/race.ts -n 500`: property tests over generated races (~3 min on a busy 4-core machine). The default is 10000 runs. An unexpected throw from the engine is a real finding.
4. `tsx test/regression/check.ts --fast`: replays 100 random cases from the checkpoint in `test/regression/checkpoints/`.

- **Known failures (2026-12-25), not caused by your change:** `test/regression/cooldown-partition.test.ts` reports that cases 126 and 153 diverge. (Those are positions in its shuffled sample; in the checkpoint they are 6342 and 8265.) `checkWisdomForSkill()` seeds its roll from the full-precision trigger position, so a last-digit `Math.log` difference between machines gives one skill a new roll. It's harmless, and left as is to keep results comparable with upstream: don't round the key or re-record for this. A full `check.ts` run shows the same kind of single-sample failures in ~1% of cases.
- The second test in that file can exceed its 30 s limit on a slow machine. `npm test` stops at that file, so run stages 3 and 4 yourself; they can run in parallel.
- **New mechanics tests:** reuse the stubs in `test/RaceSolverTestHelpers.ts` (`attachMethods`, `field`, `stepUntilInactive`, `seededSubStream`) instead of building a full `RaceSolver`.
- `test/race.ts` runs under `tsx`, which can't load `vitest`: keep `vitest` imports out of it and `test/TestHelpers.ts`.
- **When a change alters simulation output on purpose:** run the full `check.ts` (not `--fast`) first and confirm that every failing case involves an affected skill, in `params.skillsUnderTest` **or** `params.presupposedSkills`. Only then re-record with `test/regression/create-checkpoint.ts` (10000 cases, several minutes) and delete the old checkpoint in the same commit. Keep only one: the newest is picked by the date in its filename.
- `test/regression/replay-case.ts` replays one case, for bisecting. `test/bench/bench.ts` is the micro-benchmark.

## Documentation changes

- No absolute home paths or personal names.
- Keep a doc's format: tables stay tables.
- Check facts (mechanics, table names, error behavior) against the source or a real `master.mdb` query, and cite the file.

## Exploring `master.mdb`

It is plain SQLite: `sqlite3 master.mdb`, then `.tables` or `.schema <table>`. Only the separate `meta` asset DB is encrypted. The tables each script reads are listed in `uma-tools`' `docs/data-pipeline.md`.
