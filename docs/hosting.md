# Host a journal on ChatGPT Sites

Create a Sites project for this installation, or select its existing project. Merge the fields from [the hosting example](../hosting/hosting.example.json) into its own `.openai/hosting.json`, using the project ID returned by Sites. Keep that identity and all private records out of the reusable template.

1. Run `npm ci` and `npm run check`. Build a Worker with D1 bound as `DB` and the `mcp` capability enabled. Use the Sites packaging workflow to include `dist/server/index.js`, the hosting manifest and the schema-only migrations from `drizzle/`. Publishing applies the migrations.
2. Put the Worker behind the ChatGPT Sites identity gateway. It uses the verified site-scoped visitor ID on private requests. A direct Worker endpoint that accepts visitor-supplied identity headers must never be exposed. A service token alone has no visitor identity.
3. Open the homepage as a guest and follow the journal link through sign-in. Revisit the homepage in the same browser session and verify it takes you straight to `/journal`. Verify `/api/journal` and MCP tool calls reject anonymous access. A public site audience allows people to reach the homepage. Setting the entire site owner-only will also gate the homepage.
4. Connect the Site's provisioned app to a tracking conversation. Read a day, save a record explicitly approved for that account, then refresh the website under the same account. Change the record in the website and read it back from chat. Check a second account for isolation. A new installation starts empty.
5. To bring over previous tracking, use **Bring entries from chat** in the journal menu. Take the request to the original tracking conversation with weightomo and any desired data providers connected. Verify the dates and coverage before reporting an import complete.

The source repository contains no installation's settings, credentials, or personal records. See the [shared journal contract](journal-contract.md) for the acceptance checks.
