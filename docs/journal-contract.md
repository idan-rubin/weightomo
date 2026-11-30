# ChatGPT journal contract

A journal skin gives ChatGPT and a website two ways to work with the same person's records. The conversation interprets the user's request and calls domain tools. The website displays the saved result and can accept corrections. Sign-in establishes whose journal is open. Importing a past conversation requires an explicit transfer from that conversation.

## What every skin provides

| Surface          | Behavior to preserve                                                                                                                                                                                                                   |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public home      | Explain the app and link to `/journal`. A signed-out visit reveals no personal data.                                                                                                                                                   |
| Personal journal | Opening `/journal` starts sign-in if needed and returns the visitor to their journal. A new account opens to a truthful empty state with a way to log or sync a record.                                                                |
| Web API          | Authenticate each request using the host's verified identity. Read a bounded scope and return a revision and journal identity. Store records under the authenticated account. Prevent caching of private responses.                    |
| Chat tools       | Advertise typed read and update operations on `/mcp`. Use the same account, validation and durable records as the web API. Give the caller enough information to distinguish success, conflict, missing records and a service failure. |
| Corrections      | Assign stable IDs to items, reuse them for retries, and require the journal identity and revision from the read. Reject a stale write or an account switch. After a conflict or lost reply, reread the original scope and reconcile.   |
| Sources          | Interpret only sources the user has authorized and the connected tool actually returned. Preserve units, source dates, evidence of freshness and missing values. A source failure cannot establish a zero or an empty day.             |

An account ID in an update acts as a consistency check. The storage owner always comes from verified request identity. The skill gives ChatGPT the operating instructions. The server enforces access and update rules on every call.

## Continuing a conversation in weightomo

Today the journal stores dated records and the feedback the user asks ChatGPT to save. It has no adapter to read or append messages in a native ChatGPT thread. The following is the acceptance case for adding that capability.

1. In a private ChatGPT conversation, ask for help deciding what to eat and receive a reply. Open that conversation in weightomo. Both messages should appear with their original wording, speakers and order. A user with no weigh-ins or check-ins can take this path.
2. Select a journal day, then ask “How does that fit with this day?” in weightomo. The agent should use the selected date and the user's saved journal context. Return to the original ChatGPT thread and continue from the question and reply there. Refresh each view and check that each turn appears once.
3. Verify that discussing a possible meal leaves the intake total unchanged until the user records eating it. Open another account and check that the conversation remains private. Weight tracking and charts are available when the user chooses them.

Hayiti follows the same [Agentic Skins](https://github.com/idan-rubin/agentic-skins) continuity requirement with a selected trip, date and stop.

## Review the first visit

Open the public home on a phone, follow the sign-in action, and check the first screen of a fresh journal. The main action should be easy to find and tap. Give secondary actions less visual weight and line them up with the primary action. A date picker should keep the selected day visible at both ends of its range.

Then add one real measurement in a test account. Show what was recorded, including zero. Show a chart once its time span contains a reading. Check a returning account with a blank day as well. For changes to these screens, attach before and after screenshots of the same state at the same viewport to the PR, using a synthetic account.

## Adapt it to another domain

1. Pick one useful round trip. For a reading journal, the user might log a reading session in chat, correct the page count on the website, and ask ChatGPT for the updated total.
2. Start from this repository and run `npm ci` and `npm run check`. Keep the public/private routes and identity handling. Define the smallest record key, item ID and units for the new domain. A reading session might need a local date, session ID, book title and pages read. Two sessions with the same book title still need distinct IDs.
3. Replace the domain types and validators, storage shape or migration, chat tool schemas, and views together. Start with one bounded read and one correction. Keep personal records in runtime storage. Supply small synthetic examples only in tests.
4. Write the corresponding `skills/<domain>/SKILL.md` and `docs/agents.md`. Specify how to discover the tools, read the current journal, reconcile a correction, and confirm a save. Link the public home to the journal and give a new user a concrete way to supply their first record.
5. Bind the new deployment to its own authenticated site and storage. Sign in to the site and connect the skin's tools in the same ChatGPT account. Try the round trip with a synthetic record, reload the website, then switch accounts. Follow the [hosting instructions](hosting.md).

## Two existing domains

| Decision             | Hayiti                                                              | weightomo                                                                                    |
| -------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Scope and record     | Trip and local day, with stable stops and source references         | Local day, with stable meal and feedback IDs                                                 |
| Read in chat         | `get_day` returns stops, route information and a revision           | `get_journal` returns dated records, goals, journal identity and revision                    |
| Correction           | A stop correction uses the stop ID and the previously read revision | A day patch uses the journal identity and revision, and upserts meals or notes by ID         |
| Storage and evidence | Account-owned trip objects, approved visits and sources             | Account-owned daily records, explicit food-log completion and timestamped activity snapshots |

Hayiti also supports device-local guest journals, portable backups, and explicitly shared routes. Its hosted integration takes a verified identity from the host and uses R2. weightomo's personal journal requires sign-in and uses D1. Those are implementation and product choices. The common test covers the signed-in synchronization contract described here. This PR runs it against weightomo. [Hayiti reference implementation at the reviewed revision](https://github.com/idan-rubin/hayiti/tree/40b765666f97bd60b112e26dab7516e95da74074)

## Evolve the shared behavior

In a PR that changes authentication, route behavior, stable IDs, retry semantics or skill conventions, describe the change as an observable example. Update the contract and its test, then check the corresponding Hayiti or weightomo path. Record whether the peer already conforms, needs a compatible adapter, or intentionally differs. Link a follow-up when a peer change needs a separate release. Readers can compare the two implementations without treating either repository as the permanent specification. See the [repository instructions](../AGENTS.md).

## Run the contract against a skin

Run `node --test test/journal-contract.test.ts` for weightomo. The adapter sends web and MCP requests to the production Worker with the real migration applied to disposable SQLite storage. It supplies two synthetic identities at the verified-host boundary. Hosted OAuth and visitor sign-in need a separate deployment check.

For another skin, reuse [the contract scenario](../test/contract/journal.ts) and replace [the domain adapter](../test/journal-contract.test.ts). Supply a public home, signed-out requests, web and chat read/write functions, and a projection of one editable field. The scenario checks these observable outcomes:

- The public home opens; a signed-out visitor gets a sign-in redirect and private reads require authentication.
- A chat write appears on the web. A web correction appears on the next chat read.
- Two accounts can use the same record ID independently. An account switch invalidates an edit started by the first account even when revisions match.
- A stale update fails. Retrying a confirmed correction with its original ID preserves a single record.
- The public home remains free of the private record after the writes.

The weight-specific tests also cover missing data, recorded zeros, partial logs and the source time on a Watch snapshot. A reading or travel journal supplies equivalent tests for its own evidence.
