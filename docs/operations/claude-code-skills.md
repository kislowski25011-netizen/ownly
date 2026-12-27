# Claude Code skills

Skills are instructions that Claude Code reads while working on this repository. Eleven external ones were added and one was written for this project. All lie in `.claude/skills` as copies, so an update happens only when someone reads and commits it.

## How they were checked (26 December 2026)

The repositories were cloned into a separate folder. **No script from them was run.** For each candidate: licence, last commit, all file types, addresses, commands to run, requests for keys, hidden characters.

## Added

| Skill | From | Version | Licence | Why |
|---|---|---|---|---|
| `frontend-design` | anthropics/skills | 719bc4d, 22 Dec 2026 | Apache 2.0 | Rules against interchangeable design. Used for the design here |
| `vercel-react-best-practices` | vercel-labs/agent-skills | 18e8440, 11 Dec 2026 | MIT, stated in the README and the skill. No licence file | Speed rules for React and Next.js |
| `web-design-guidelines` | vercel-labs/agent-skills | same | same | Check list for interfaces. Its rules are a fixed copy whose checksum we compared |
| `supabase-postgres-best-practices` | supabase/agent-skills | c9be0e9, 2 Oct 2026 | MIT | Indexes, access rules, queries |
| `react-view-transitions` | vercel-labs/agent-skills | same commit, added 27 December | MIT | How to use React's own page transitions. Stable since React 19.3 |
| `hallmark` | [Nutlope/hallmark](https://github.com/Nutlope/hallmark) | 2.0.0, 04977e1, 11 Nov 2026 | MIT | Chosen by the owner on 27 December. Checks and directions against interchangeable design |
| `unslop` | [heydamir/unslop](https://github.com/heydamir/unslop) | 86c7e48, 26 Dec 2026 | CC BY 4.0, by Damir Sokolovsky | Chosen by the owner. Checks a screen for interchangeable design, pass by pass |
| `hairline-create`, `hairline-adopt` | [lucasmarkes/hairline](https://github.com/lucasmarkes/hairline) | 0.5.1, 034f4bf, 13 Nov 2026 | MIT | Chosen by the owner. Isometric line figures that answer the pointer, for example on empty pages |
| `lenis` | [darkroomengineering/lenis](https://github.com/darkroomengineering/lenis) | 1.3.32, 49f9539, 23 Dec 2026 | MIT | Chosen by the owner on 27 December. How to set up smooth scrolling and keep it in step with GSAP |
| `react-bits` | [DavidHDev/react-bits](https://github.com/DavidHDev/react-bits) | 7b3b7c2, 27 Dec 2026 | MIT with Commons Clause | Chosen by the owner. How to pick and adapt its components |
| `ownly-product-builder` | this project | | | How OWNLY AI is built |

All except `hallmark` and `hairline-create` are text only: no scripts, no dependencies, no keys, no access to user data. Two files mention commands (`npx svgo`, an update with `curl`). Neither is needed for use.

**`hallmark` brings scripts.** They were searched for network calls, shell calls, file access and hidden characters, not read line by line and not run. Found: a page check and screenshots with a local browser, and a download of free photos from Wikimedia only when asked. Left out on purpose: the installer, the hook that changes Claude's settings, the image generator that needs a Together AI key, tests and examples. It only starts on this app when it is named (`/hallmark audit <path>`, `/hallmark redesign <path>`). Our design system, German texts and honest data count more than its themes. Its browser check needs `puppeteer-core`, which is not installed.

**`hairline-create` brings scripts** that draw and check a figure. They were searched like those of `hallmark` and not run. Its picture check would install `playwright-core`; use the browser of this project instead. The package `@lucasmarkes/hairline` (no dependencies) is added when a page uses a figure, not before. From `unslop` the scripts for page copies and videos were left out.

**`lenis` and `react-bits`** are text only. `react-bits` names commands with `npx shadcn`. They are not used: the needed components are copied by hand, shortened and kept in `src/features/marketing/components/react-bits` with their licence. That licence forbids selling or passing on the components on their own. Use in this product is allowed. Its sounds and its paid part are not used.

**Which one counts:** the owner's stage brief first, then `ownly-product-builder` and `docs/design`, then these. `unslop` and `hallmark` overlap, so use one per task. Neither may invent numbers or product pictures.

**Compatibility:** they load as normal skills. The React skill covers more than Next.js 16 needs. Where a rule disagrees with `ownly-product-builder` or `docs/`, ours counts.

## Looked at and left out

| Skill | Reason |
|---|---|
| `supabase` (supabase/agent-skills) | Good security list, whose points are in our own rules. It also asks to load changing web pages before each task and to run SQL directly on a database |
| [facebook/astryx](https://github.com/facebook/astryx) (875e7ef, MIT, beta) | From the owner's list. Not a skill but a library of 150 components with StyleX. It would replace our own controls and look. Its skill also asks to install a global program. Not taken in stage 1: the own controls stay |
| [21st-dev/magic-mcp](https://github.com/21st-dev/magic-mcp) (d64bbc3, ISC) | From the owner's list. Not copied. The owner connected the online service on 27 December 2026. Used for ideas about structure and to check code, no code taken over |
| `webapp-testing` (anthropics/skills) | Python scripts. The project tests with Playwright in TypeScript |
| `composition-patterns` (Vercel) | Not needed now |
| `deploy-to-vercel`, `vercel-cli-with-tokens`, `vercel-optimize` | Need access to an account. Hosting is not decided |
| Document and media skills (anthropics/skills) | Another purpose |
| Collections with many skills from unknown authors | Every one would have to be read. Stars say nothing about safety |

**Not checked:** number of stars, open issues and downloads. The GitHub interface was not available in this environment.

## Other development tools

| Tool | Result |
|---|---|
| [knip](https://knip.dev) | **Added.** Finds unused files, exports and packages. Found one dead file and 14 needless exports, all removed. Part of the GitHub checks |
| Supabase advisors (`npm run db:check`) | **Added.** Security and speed check of the database. No issues |
| Playwright with axe | Already used for journeys, widths and accessibility |
| `npm audit` | No known vulnerability in shipped packages |
| pgTAP | Supabase recommends it for access rules. We test them with two real accounts through the same interface the app uses, which also covers grants and storage |
| GSAP 3.15.1, Lenis 1.3.32 | **Added** for the landing page, chosen by the owner on 27 December 2026, see [DECISIONS.md](../../DECISIONS.md) 69 to 72. Neither runs a script when it is installed or has further packages. The GSAP repository from the owner's list holds the library, no skill |
| shadcn/ui, Motion | Not needed, see [DECISIONS.md](../../DECISIONS.md) 19 and 20 |
| Lighthouse in the checks | Later, on the hosted app. Numbers from a shared build machine vary too much |

## Updating

Clone into an empty folder outside the project, compare with `git diff --no-index`, read every changed line, copy, update this table.
