# ![weightomo](public/wordmark.svg)

weightomo gives a single weight-tracking conversation in ChatGPT a visual journal. The ChatGPT app is still where you log a meal, correct an estimate, or ask how your week went. That conversation is the primary record of your entries and the feedback you receive.

weightomo is designed to make that history easier to revisit. Pick a day to see your intake, calories burned, and the encouragement ChatGPT gave you that day. Switch to a week or a month to see how your weight and activity changed over time.

The current preview shows these views with sample entries and feedback. ChatGPT sign-in identifies your account. Live connections to a ChatGPT conversation and HealthSyncy are planned.

## Run locally

Use Node.js 24.12 or later.

```sh
npm ci
npm run check
npm start
```

Open the local URL printed by the server. Edits to the sample journal last for the page session. The theme preference is stored in the browser.

## Account

On a ChatGPT Site, **Account** shows the current visitor and a **Sign out** action. A visitor without a session can choose **Sign in with ChatGPT**. On an owner-private Site, the hosting platform can require sign-in before showing the journal. Local development runs the journal without a ChatGPT account.

## Source and checks

- `src/` contains the strict TypeScript browser application. Calendar navigation, journal changes, analytics and rendering are separate modules.
- `public/` contains the HTML entry point and CSS. The browser uses JavaScript emitted by the compiler.
- `server/` contains the hosted account and asset handler. Only run the identity endpoint behind a trusted ChatGPT Sites gateway.
- `test/` contains regression tests. `npm run check` checks formatting, TypeScript, tests and the production build.
- `dist/` is generated. The deployable Sites Worker entry is `dist/server/index.js`.

## Reading the numbers

A daily balance is watch burn minus logged intake. Period balance statistics include only days with a finished food log and both calorie readings. Activity summaries display their own coverage. Missing readings stay distinct from zero. Weight charts connect measured weigh-ins, and check-in comparisons use the dates with the necessary self-ratings.
