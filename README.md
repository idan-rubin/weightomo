# ![weightomo](public/wordmark.svg)

**Your fitness buddy**

With weightomo, [ChatGPT](https://chatgpt.com/) keeps your weight journal one day at a time, from the meals you tell it about, the readings on your watch, your weigh-ins and how the day felt.

It is made for people who would rather talk than fill in forms. You tell ChatGPT what you had for lunch. It estimates the calories, you argue about the portion, and it cheers you on. Two weeks later that conversation is a long scroll. You can’t see how the week went, and the kind thing it said on a hard day is buried. weightomo keeps the days in order.

A calorie counter gives you forms to fill in. weightomo gives your conversation a journal.

[Open weightomo](https://weight-face-study.cocoacoati256.chatgpt.site) · [Start with one meal](#start-with-one-meal) · [Run it locally](#build-and-test)

_weightomo is weight + tomo (友), Japanese for “friend.”_

<p align="center">
  <img src="docs/screenshots/chat-illustration.svg" width="249" alt="An illustrated conversation. You tell ChatGPT that lunch was a turkey sandwich and an apple. It logs about 650 kcal, says your watch shows 1,760 burned, adds encouragement, and saves that note when you ask.">
  &nbsp;&nbsp;
  <img src="docs/screenshots/fixture-day.webp" width="249" alt="The same Sunday in the weightomo journal. Logged intake of about 1,450 kcal, watch burn of 1,760, an estimated deficit of about 310, the week so far at a deficit of about 975 across 5 of 7 days, the saved note from ChatGPT, 5,800 steps and the latest meal.">
</p>

## A Sunday with weightomo

You tell ChatGPT about lunch and it logs about 650 kcal. With breakfast, that makes about 1,450 so far. Your watch shows 1,760 burned, so the journal reads an estimated deficit of about 310. It says “based on your log so far” because the day isn’t finished. The kind thing ChatGPT said is there too, saved at 15:30 under **From ChatGPT**, because you asked it to keep it.

The conversation above is an illustration. The journal shows sample data.

## You talk. ChatGPT keeps the journal.

You log in the conversation, where it is easy. ChatGPT works out a meal from your description, corrects it when you push back, and reads your watch when you ask. You open the journal to see the day, the week and the month, and to correct meals and saved feedback by hand.

weightomo augments the conversation. It does not replace it. It never connects to your watch and never reads your chat history. Its [playbook](skills/weightomo-journal/SKILL.md) is written in Markdown, and the journal exposes its tools through the Model Context Protocol (MCP). ChatGPT saves what you ask it to save.

### What your buddy has learned

The obvious way to count goes wrong in specific ways. The playbook and the tests encode them.

- A meal is an estimate. It is shown with ≈ and never passed off as a measurement. When a portion was uncertain, the journal shows the range.
- “I only ate half of that” corrects the same meal. It does not add a second one.
- A day’s total can include food you never itemized. Correcting one meal moves the total by the difference and leaves the rest alone.
- A missing reading is not a zero. A day the watch was off stays blank. A measured zero counts.
- A day off is not a gap. Say you are sick or travelling and the day reads as time off.
- Today is not finished. A day joins the averages once its food log is closed and both calorie readings are in.
- A newer watch reading replaces the older one, even when a total went down.
- Encouragement is saved in ChatGPT’s actual words, and only when you ask.
- Scale weight moves with hydration. The journal reads a trend through your weigh-ins, so one high reading is not a setback, and labels its own arithmetic as rough.

## What each reading can tell you

| Reading         | What it tells you                                                     | What it leaves open                               |
| --------------- | --------------------------------------------------------------------- | ------------------------------------------------- |
| **Meals**       | What you ate and roughly how much energy it was                       | The exact calories. Every food value is estimated |
| **Watch**       | Energy burned, steps, distance, exercise minutes and workouts         | Days the watch was off                            |
| **Weigh-ins**   | Your measured weight on that date                                     | Why it moved                                      |
| **Check-ins**   | Mood, energy, your sense of control over eating, an evening out or in | Anything you chose to skip                        |
| **Saved notes** | What ChatGPT told you that you wanted to keep                         | The rest of the conversation                      |

Watch readings come from Apple Health through [HealthSyncy](https://github.com/idan-rubin/healthsyncy), when you have it connected in ChatGPT.

## Start with one meal

[Open weightomo](https://weight-face-study.cocoacoati256.chatgpt.site), choose **Open my journal** and sign in with ChatGPT. Choose **Log food** in the menu to add a meal. A watch is optional.

**With ChatGPT.** Use the same account and connect the weightomo app to your conversation. Try a request like this with your own lunch.

> Log a turkey sandwich and an apple for lunch today.

Once ChatGPT confirms it saved the meal, choose **Refresh journal** in the menu. If you had a pear instead of an apple, open **Log food** and select the existing meal under **Entry**. Correct the description and calorie estimate, then choose **Save changes**. Ask ChatGPT to read today’s lunch from weightomo. It should say pear, even though you typed apple in chat.

Here are a few more things to try.

| Say                           | What happens                                                                          |
| ----------------------------- | ------------------------------------------------------------------------------------- |
| “I only ate half of that.”    | The same meal is corrected, and the day’s total moves with it.                        |
| “I didn’t eat that.”          | The meal is removed. The rest of the day stays as it was.                             |
| “Save what you just told me.” | The reply is kept on that day, in ChatGPT’s words.                                    |
| “Sync my watch.”              | Steps, exercise and energy burned come in through HealthSyncy.                        |
| “Show me last week.”          | ChatGPT reads the week and says how many days each number covers.                     |
| “Review my week.”             | ChatGPT says what went well and what was hard, and saves its review to the week view. |
| “I’m sick today.”             | The day is marked as time off, so the gap reads as intended.                          |

**From a conversation you already have.** In the journal menu, choose **Bring entries from chat** and copy the request. Paste it into your weight-tracking conversation. ChatGPT saves the meals, estimates and feedback from that conversation, and your watch readings for those dates if HealthSyncy is connected. Refresh the journal to see them. **Ask for a weekly review** gives you a request for a review in the same way. Signing in alone does not import chat history or start a background sync.

**By hand.** In the journal menu, choose **Log food**, **Weigh in** or **Check in**. A check-in can also mark the day as time off.

## Reading a day, a week, a month

<p align="center">
  <img src="docs/screenshots/fixture-chart.webp" width="249" alt="The lower half of the same Sunday. Under the two meals and a Log food button, the last seven days show each day’s intake bar beside its burn bar with the deficit or surplus above the pair, then the step count for each day.">
  &nbsp;&nbsp;
  <img src="docs/screenshots/fixture-week.webp" width="249" alt="The week view. Daily averages for logged intake, total burn, net deficit and steps, each with the number of days it covers, then the review ChatGPT saved for the week and the first recorded days.">
  &nbsp;&nbsp;
  <img src="docs/screenshots/fixture-month.webp" width="249" alt="The month view. A trend line running through sixteen weigh-ins, with the latest weigh-in named under the trend weight, then daily averages for the month and the start of the month’s weight goal.">
</p>

- **Day** shows logged intake, watch burn and the balance between them, then the balance of the week so far. Below come the note you saved, your activity, a weigh-in, how the day felt and the latest entries. A seven-day chart puts each day’s intake beside its burn, with steps underneath.
- **Week** gives daily averages, the weekly review ChatGPT saved, and one row per recorded day. Each average says how many days it covers.
- **Month** adds your weight trend, the month’s weight goal with the date you reach it at your current pace, and a calendar with a dot on each recorded day: deficit, surplus or an entry without a full balance.
- **Weekly and monthly statistics**, in the menu, go further: energy balance, activity, weight, how the days felt, and patterns such as weekdays against weekends.
- **The date reel** under the header scrolls from day to day. **Go to date** jumps anywhere.
- **On a computer** the journal lies open. The menu sits beside it as an index and each view spreads over two facing pages, so the day’s readings and its food log and seven-day charts are on screen together. On a phone it is one page, with the menu behind the button in the header.
- **Correct a meal or note.** In the day log, choose **Add or edit entry** to fix a meal and **Finish food log** when the day is done. Choose **Edit note** on the day’s feedback or under **Saved ChatGPT notes** to correct its wording.

<p align="center">
  <img src="docs/screenshots/fixture-desktop.webp" width="820" alt="The same Sunday in a wide browser window. The menu runs down the left as an index. Beside it the journal lies open on two pages. The left page has the day’s intake, burn and deficit, the week so far, the saved note and the steps. The right page has the date reel, the two meals with a Log food button, and the seven-day charts.">
</p>

## Reading the numbers

- **Balance is burn minus intake.** weightomo subtracts logged food and drink from the watch’s active and resting energy. A positive result is an estimated deficit.
- **You decide when a day is done.** Until you finish the food log, the day reads “based on your log so far” and stays out of the averages.
- **Only complete days are averaged.** An average uses days with a finished food log and both calorie readings, and says how many days that was. Activity has its own count.
- **Blank is not zero.** A recorded zero counts as a reading. A missing reading stays blank.
- **Time off is not a gap.** A day marked as time off reads “Time off” in the week, the calendar and the chart instead of a missing reading. If it has a complete balance, it still counts.
- **A range means the portion was uncertain.** When ChatGPT saves a low and a high with a day’s intake, the day shows the range beside the intake and the balance, and the chart draws it on the intake bar.
- **The weight trend is a four-week fit.** With three or more weigh-ins in four weeks, the journal fits a straight line to them and reads your trend where the line ends. A weigh-in then says how far it sits from the trend. With fewer, you see the measurements alone. A pace and a date for your goal need three weigh-ins across two weeks.
- **The log is checked against the scale.** When two weigh-ins are at least two weeks apart and four of every five days between them are complete, monthly statistics set the change your log predicts beside the change in your weight, at roughly 3,500 kcal per pound. Incomplete days count at your average.
- **Patterns wait for enough days.** A comparison of your balance or your check-ins appears once each side has at least three days. Without that weigh-in span, the rough weight equivalent of your balance needs at least seven days, all of them complete.

## It is your record

weightomo is a private journal first.

- **Where it lives.** Your journal is stored with your account and opens on any of your devices after you sign in with ChatGPT. The public homepage shows none of it.
- **What gets in.** A new account starts with an empty journal. It holds only what you log there or ask ChatGPT to save. A sign-in does not import your chat history.
- **What stays out.** The rest of the conversation stays in ChatGPT. weightomo has no connection to your watch. ChatGPT brings in the readings you ask for.

## Learn more

- [For agents](docs/agents.md) covers the tools and how ChatGPT reads, corrects and syncs a day.
- [The journal contract](docs/journal-contract.md) covers what the website and the conversation guarantee each other.
- [Hosted integration](docs/hosting.md) covers running your own journal on ChatGPT Sites.
- [agentic-skins](https://github.com/idan-rubin/agentic-skins) is the kit for giving another kind of conversation a journal like this one. weightomo is one of its two reference skins, with [hayiti](https://github.com/idan-rubin/hayiti).
- [Security reporting](SECURITY.md) covers how to report a vulnerability.

## Build and test

Use Node.js 24.12 or later.

```sh
npm ci
npm run check
npm start
```

Open the address printed by the server to see the homepage. Local development runs without a ChatGPT identity. The tests exercise authenticated storage and conversations with two synthetic accounts against SQLite. The production build writes the Sites Worker to `dist/server/index.js`.
