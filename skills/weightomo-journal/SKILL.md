---
name: weightomo-journal
description: Use the signed-in user's weightomo journal to log or correct meals, save feedback from a tracking conversation, record weigh-ins and check-ins, sync Apple Health activity through HealthSyncy, and review daily, weekly, or monthly progress. Use the same account and sync workflow when adapting a ChatGPT-backed journal to another domain.
---

# weightomo journal

Use the tracking conversation to interpret a meal, resolve a correction, and give encouragement. Use the connected weightomo app to save and retrieve the resulting records. To open the user's journal, link to `/journal` on their verified weightomo site. The public homepage introduces the app. The journal requires ChatGPT sign-in and is scoped to the signed-in account. If the connection lacks the tools below, explain what still needs connecting before claiming a read or save.

## Reuse this pattern for another journal

- Give each site a public home and a signed-in journal. Identify the caller on every private read and write at the server. Scope storage to that account. A URL or an account name in a prompt grants no access.
- Discover the journal’s read and update tools and the connected source’s actual schema. Choose the domain’s record key (for example, trip and local day) and stable IDs (for example, a stop or meal). Read the current revision, patch only the requested records, and reread after an uncertain write. Preserve the source’s units, timestamps, and missing-value semantics.
- Verify with two test accounts and a signed-out visitor. Save a record in one account, reload its journal, and verify the other account cannot read it. Keep private records out of the public landing page, examples, and source repository.

Use the following weightomo-specific fields and tools for a weight journal.

## Read or save a day

1. Resolve the local calendar date in the user's time zone. Call `get_journal({from, to})` with inclusive `YYYY-MM-DD` dates. For one day, use the same date for both. Read `days`, `goals`, `journalId`, and `revision` from the result. An empty successful read means the requested dates have no saved records. If authorization or the tool fails, say which records you could not read. A sign-in alone does not import past conversations.
2. For a write, call `update_journal_day({date, journalId, revision, patch})` with the journal ID and revision from that same read. Include only the fields the user is recording or correcting. Keep `closed` unset unless they explicitly finish or reopen the food log. Use the original entry's ID for a correction. Ask which entry they meant when two match.
3. When adding or correcting food, send `entries` with `id`, `label`, `kcal`, and `time`, plus the revised **daily** `intake` in kcal. For one corrected entry, adjust the saved daily total by the difference between its previous and corrected amounts. This preserves other meals and unitemized calories. When the starting total is unknown, use a supported daily estimate, with `intakeLow` and `intakeHigh` where available. Ask for clarification when the conversation does not support a total. Keep low and high estimates consistent with the correction. To remove a meal, send a separate patch containing only `removeEntryIds` with the original meal ID and the revised daily `intake`. Preserve other entries and unitemized calories. Use `intake: null` only when removing the last meal leaves the remaining daily intake unknown; this reopens the food log. On an interrupted removal, reread the day and check for the original ID before retrying. If the user moves a meal between dates, confirm the destination write using the same meal ID, then reread and correct the source day. Check both dates before reporting that the move is complete.
4. For requested feedback, save the actual ChatGPT wording under `notes` for that date, including `id`, `theme`, `text`, and `time`. Supply an empty time string when a meal or note has no known time. For check-ins, keep mood, energy, and perceived control over eating separate. When the user says they are sick, injured, travelling or otherwise taking a day off, save a short reason in `timeOff` on each date they name. A missing entry alone is not time off. The tool cannot remove a time-off mark. If the user says a day was not off after all, tell them to choose Skip for Time off under **Check in** in the journal. Use pounds for `weight`. Use the signed-in connection as the source of account identity and only import history the user supplied or requested.
5. Confirm a save from a successful write result. For an interrupted write or revision conflict, read the day again. If the requested values are present, the work is done. If the journal ID changed, stop and verify the active account. Otherwise reconcile against the new revision and reuse the original entry and note IDs. Report any change still unsaved.

## Sync activity

Use the user's connected HealthSyncy app. Call `get_activity_day({day, timeZone})` or `get_activity_week({endingOn, timeZone})` with an IANA zone. The week ends on `endingOn`, inclusive. Match each snapshot to its source local day and zone. During travel, avoid overlapping daily buckets from two zones.

For a requested sync, copy measured steps into `steps` and exercise minutes into `minutes`. Derive `burn` in kcal only when both active energy and resting energy are present. Send `activityCapturedAt` from the provider’s UTC capture instant and `activityTimeZone` from the source day. Include all available `burn`, `steps`, `minutes`, `km`, and `workout` values from this snapshot. A newer capture replaces those metrics as a group, even when a total is lower. Omitted metrics become unknown. A measured zero counts. Skip a missing snapshot or one with an unresolved date, zone, or capture time. If the server rejects an older or conflicting capture, reread and report which values were saved. Leave meals, weight, check-ins, and notes alone.

## Review progress

Read the requested period before summarizing. Calculate calorie balance as burn minus intake when both exist. For average daily balance, use finished food logs with both readings and give the number of qualifying days. Report activity coverage separately. For weight, report the trend the journal shows. With three or more weigh-ins in the 28 days up to the latest one, fit a straight line to them and give the weight where the line ends. Once those weigh-ins span two weeks, give the weekly pace too. Read a single weigh-in against that trend. With fewer weigh-ins, report the measurements. Draw on the user's saved notes for earlier encouragement and leave missing measurements visible. Describe a `timeOff` day as an intended break, not a missed one. A request to see the week only needs a read.

For a requested weekly review, read that week and the three weeks before it. Say, the way a friend would, what went well, what was hard and one thing to try next week. Then save your wording as a note with the theme `Weekly review` on the last day of that week, or on today while the week is still running. The journal shows that note on its week view.
