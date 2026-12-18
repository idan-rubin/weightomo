# Working on a ChatGPT journal

Use the [journal contract](docs/journal-contract.md) to adapt this repository to a new domain. Start with one concrete exchange: a user records something in chat, opens their signed-in journal on another device, corrects it, and asks chat what changed. Use that exchange for the first acceptance test.

Keep the public homepage, visitor identity, private storage, revision checks and MCP tool discovery consistent across skins. Define the domain's record keys, sources, units, completeness rules, tools and views together. Put operator instructions under `skills/<skill-name>/SKILL.md` and point to them from `docs/agents.md`. Keep host setup in `docs/hosting.md`.

Run `npm ci` and `npm run check`. Exercise both guest and signed-in behavior. Verify the actual hosted round trip separately when publishing. Only synthetic accounts and fixtures belong in the public repository.

When changing the shared behavior, check both directions. Name the affected Hayiti and weightomo behavior in the PR, say whether the other app already handles it, and link a follow-up when adoption is needed. For a domain-only change, state which data or interaction makes it specific to that app. Review each app's implementation before copying a change.

Use strict TypeScript for pages, browser behavior, the Worker, tests, and build tools. Keep styling in plain CSS. Edit the typed page functions in `scripts/`. The build emits browser HTML and JavaScript under `dist/`. Keep generated files untracked and run `npm run check:source` before committing.
