# ![weightomo](public/wordmark.svg)

weightomo gives a weight-tracking conversation in ChatGPT a visual journal. Keep logging meals, correcting estimates, and asking questions in that conversation. Open your journal to revisit a day, compare a week or month, or reread the encouragement you saved.

## Open your journal

The homepage at `/` introduces the app. Choose **Open my journal** to visit `/journal` and sign in with ChatGPT. Each account starts with an empty journal. Entries and goals saved from the website or its connected ChatGPT app are available on your other devices after sign-in.

Under the journal menu, choose **Sync from ChatGPT** and take the request to your existing tracking conversation. With weightomo connected there, ChatGPT can save the meals, estimates, and feedback you ask it to carry over. If you have HealthSyncy connected, it can also save the available watch readings for those dates. Refresh the journal to see them. Signing in alone does not import chat history or start a background sync.

## Reading the numbers

Daily calorie balance is watch burn minus logged intake. A period average uses days with a finished food log and both calorie readings. Activity has its own coverage count. A recorded zero counts as a reading. A missing reading stays blank.

## Build and test

Use Node.js 24.12 or later.

```sh
npm ci
npm run check
npm start
```

Open the address printed by the server to see the homepage. Local development runs without a ChatGPT identity. The tests exercise authenticated storage and conversations with two synthetic accounts against SQLite. The production build writes the Sites Worker to `dist/server/index.js`.

## Adapt this to another domain

Start with the [journal contract](docs/journal-contract.md). It describes the public and private routes, the conversation-to-website round trip, and the checks a second domain can reuse. The [agent guide](docs/agents.md) maps those operations to weight tracking. Follow the [hosting guide](docs/hosting.md) to bind a new installation to its own identity and storage.
