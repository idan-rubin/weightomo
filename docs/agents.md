# For agents

Operate the signed-in user's journal from the conversation where they track weight. Read the [weightomo journal skill](../skills/weightomo-journal/SKILL.md) for the exact meal, note, and watch fields. Read the [journal contract](journal-contract.md) when adapting these operations to a different domain.

| User request                  | Operation                                                                                              | What to verify                                                                 |
| ----------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| “Show me last week.”          | Read the inclusive local dates with `get_journal`.                                                     | Report the number of days with readings for each statistic.                    |
| “I only ate half of that.”    | Read the day, identify the existing meal and send its stable ID with the corrected daily total.        | Reread on a conflict or unknown write outcome.                                 |
| “I didn’t eat that.”          | Read the day and send the original meal ID in `removeEntryIds` with the revised daily intake.          | Verify the ID is gone and that the other meals and unitemized calories remain. |
| “Save what you just told me.” | Add the reply to the selected day with a stable note ID.                                               | The saved wording and day match the conversation.                              |
| “Sync my watch.”              | Read the connected HealthSyncy day or week, then write the dated snapshots using `update_journal_day`. | Preserve capture time, time zone, units and missing readings.                  |

The website and chat use the same account-scoped store. Opening the public URL grants no journal access. If the journal app is unavailable in the conversation, report that the save is pending and name the connection it needs. A successful login, an assistant reply, or a local test alone does not establish that the hosted write succeeded.

## Build another skin

[Agentic Skins](https://github.com/idan-rubin/agentic-skins#build-a-skin) includes starters for ChatGPT and Claude. Use the [journal contract](journal-contract.md) to see how weightomo checks that a correction in the journal is reflected in the next chat read.
