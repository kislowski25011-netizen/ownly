# Claude Code skills

Skills are instructions that Claude Code reads while working on this repository. Four external ones were added and one was written for this project. All lie in `.claude/skills` as copies, so an update happens only when someone reads and commits it.

## How they were checked (26 December 2026)

The repositories were cloned into a separate folder. **No script from them was run.** For each candidate: licence, last commit, all file types, addresses, commands to run, requests for keys, hidden characters.

## Added

| Skill | From | Version | Licence | Why |
|---|---|---|---|---|
| `frontend-design` | anthropics/skills | 719bc4d, 22 Dec 2026 | Apache 2.0 | Rules against interchangeable design. Used for the design here |
| `vercel-react-best-practices` | vercel-labs/agent-skills | 18e8440, 11 Dec 2026 | MIT, stated in the README and the skill. No licence file | Speed rules for React and Next.js |
| `web-design-guidelines` | vercel-labs/agent-skills | same | same | Check list for interfaces. Its rules are a fixed copy whose checksum we compared |
| `supabase-postgres-best-practices` | supabase/agent-skills | c9be0e9, 2 Oct 2026 | MIT | Indexes, access rules, queries |
| `ownly-product-builder` | this project | | | How OWNLY AI is built |

All four are text only: no scripts, no dependencies, no keys, no access to user data. Two files mention commands (`npx svgo`, an update with `curl`). Neither is needed for use.

**Compatibility:** they load as normal skills. The React skill covers more than Next.js 16 needs. Where a rule disagrees with `ownly-product-builder` or `docs/`, ours counts.

## Looked at and left out

| Skill | Reason |
|---|---|
| `supabase` (supabase/agent-skills) | Good security list, whose points are in our own rules. It also asks to load changing web pages before each task and to run SQL directly on a database |
| `webapp-testing` (anthropics/skills) | Python scripts. The project tests with Playwright in TypeScript |
| `react-view-transitions`, `composition-patterns` (Vercel) | Not needed now |
| `deploy-to-vercel`, `vercel-cli-with-tokens`, `vercel-optimize` | Need access to an account. Hosting is not decided |
| Document and media skills (anthropics/skills) | Another purpose |
| Collections with many skills from unknown authors | Every one would have to be read. Stars say nothing about safety |

**Not checked:** number of stars, open issues and downloads. The GitHub interface was not available in this environment.

## Updating

Clone into an empty folder outside the project, compare with `git diff --no-index`, read every changed line, copy, update this table.
