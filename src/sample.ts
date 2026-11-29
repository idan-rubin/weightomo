import type { Day, Days } from "./model.ts";

function roundToTenth(value: number): number {
  return Math.round(value * 10) / 10;
}

function distanceFromSteps(steps: number): number {
  return roundToTenth(steps * 0.00074);
}

// Deterministic history gives the preview enough recorded days for pattern comparisons.
function repeatValue<T>(pattern: readonly [T, ...T[]], index: number): T {
  return pattern[index % pattern.length] ?? pattern[0];
}

function buildHistory(): Days {
  const history: Days = {};
  for (let index = 0; index < 70; index++) {
    if (index % 19 === 3) continue;
    const date = new Date(Date.UTC(2026, 8, 7 + index));
    const key = date.toISOString().slice(0, 10);
    const steps = 8_800 + ((index * 713) % 5_900);
    const burn = 2_190 + ((index * 37) % 520);
    const gap =
      repeatValue([130, 315, 70, 230, -40, -160, 420], date.getUTCDay()) + (index % 3) * 20;
    const intake = burn - gap;
    const firstMeals = Math.round(intake * 0.55);
    const hasCheckIn = index % 5 !== 0;
    history[key] = {
      closed: index % 11 !== 0,
      burn,
      intake,
      intakeLow: intake - 95,
      intakeHigh: intake + 155,
      steps,
      km: distanceFromSteps(steps),
      minutes: 18 + ((index * 3) % 45),
      workout: index % 3 === 0 ? 1 : 0,
      weight: index % 4 === 0 ? roundToTenth(190 - index * 0.035 + (index % 3) * 0.15) : null,
      control: hasCheckIn
        ? repeatValue(["Mixed", "High", "Low", "Mixed", "High", "High", "Low"] as const, index)
        : null,
      mood: hasCheckIn ? repeatValue(["Okay", "Good", "Low"] as const, index) : null,
      energy: hasCheckIn ? repeatValue(["High", "Steady", "Low", "Steady"] as const, index) : null,
      outing: hasCheckIn ? index % 4 < 2 : null,
      entries: [
        { label: "Breakfast & lunch", kcal: firstMeals, time: "Earlier today", late: false },
        {
          label: "Dinner & snacks",
          kcal: intake - firstMeals,
          time: "Evening",
          late: index % 6 === 0,
        },
      ],
      notes: [],
    };
  }
  return history;
}

// Opening week of the design study. A missing watch reading and an open food log
// exercise different states on the daily face and in the period summaries.
const focusWeek = [
  {
    date: "2026-11-09",
    burn: 2370,
    intake: 2030,
    closed: true,
    steps: 7200,
    minutes: 22,
    workout: 1,
  },
  {
    date: "2026-11-10",
    burn: 2510,
    intake: 1740,
    closed: false,
    steps: 6500,
    minutes: 21,
    workout: 0,
  },
  {
    date: "2026-11-11",
    burn: 2230,
    intake: 2050,
    closed: true,
    steps: 6800,
    minutes: 19,
    workout: 0,
  },
  {
    date: "2026-11-12",
    burn: null,
    intake: 2080,
    closed: false,
    steps: null,
    minutes: null,
    workout: null,
  },
  {
    date: "2026-11-13",
    burn: 2320,
    intake: 2480,
    closed: true,
    steps: 11220,
    minutes: 38,
    workout: 1,
  },
  {
    date: "2026-11-14",
    burn: 2460,
    intake: 2040,
    closed: true,
    steps: 13480,
    minutes: 52,
    workout: 1,
  },
  {
    date: "2026-11-15",
    burn: 1920,
    intake: 1540,
    closed: false,
    steps: 12400,
    minutes: 42,
    workout: 0,
  },
] as const;

function buildSample(): Days {
  const records = buildHistory();
  const set = (date: string, changes: Day): void => {
    records[date] = { ...records[date], ...changes };
  };
  for (const { date, intake, burn, closed, steps, minutes, workout } of focusWeek) {
    const earlierMeals = Math.round(intake * 0.6);
    set(date, {
      intake,
      burn,
      closed,
      steps,
      minutes,
      workout,
      km: steps === null ? null : distanceFromSteps(steps),
      intakeLow: intake - 120,
      intakeHigh: intake + 120,
      notes: [],
      entries: [
        { label: "Earlier meals", kcal: earlierMeals, time: "Daytime", late: false },
        {
          label: "Evening food & drinks",
          kcal: intake - earlierMeals,
          time: "Evening",
          late: date === "2026-11-13",
        },
      ],
    });
  }

  set("2026-11-13", {
    mood: "Low",
    energy: "Low",
    notes: [
      {
        time: "9:16 PM",
        theme: "Evening check-in",
        text: "That sounds like a hard evening. I’m glad you told me. If you want to talk about what was going on before dinner, I’m here.",
      },
    ],
  });
  set("2026-11-14", { control: "High", mood: "Good", energy: "Steady", outing: true });
  set("2026-11-15", {
    km: 8.8,
    weight: null,
    control: null,
    mood: null,
    energy: null,
    outing: null,
    entries: [
      { id: "sample-yogurt", label: "Yogurt", kcal: 200, time: "3:05 PM · snack" },
      { label: "Rice bowl", kcal: 670, time: "12:30 PM · lunch" },
      { label: "Breakfast", kcal: 670, time: "8:40 AM" },
    ],
    notes: [
      {
        time: "3:42 PM",
        theme: "Waterfront walk",
        text: "You got out to the waterfront and walked for a whole hour. That’s a lovely way to spend a Sunday.",
      },
    ],
  });

  for (const [date, record] of Object.entries(records)) {
    if (record && date >= "2026-11-01" && date <= "2026-11-14") set(date, { weight: null });
  }

  for (const [date, gap] of [
    ["2026-11-01", 300],
    ["2026-11-02", 250],
    ["2026-11-03", -40],
    ["2026-11-05", 390],
    ["2026-11-06", -60],
  ] as const) {
    const burn = 2_350;
    const intake = burn - gap;
    set(date, {
      closed: true,
      burn,
      intake,
      intakeLow: intake - 90,
      intakeHigh: intake + 130,
      notes: [],
      entries: [{ label: "Logged meals", time: "Full day", kcal: intake }],
    });
  }
  for (const date of ["2026-11-04", "2026-11-07"]) {
    if (records[date]) set(date, { closed: false });
  }
  delete records["2026-11-08"];

  for (const [date, weight] of [
    ["2026-11-01", 188.1],
    ["2026-11-04", 187.9],
    ["2026-11-09", 187.8],
    ["2026-11-14", 187.3],
  ] as const)
    set(date, { weight });

  const fridays = [
    ["2026-09-25", true, "High"],
    ["2026-10-02", false, "High"],
    ["2026-10-09", true, "High"],
    ["2026-10-16", false, "Mixed"],
    ["2026-10-23", true, "High"],
    ["2026-10-30", false, "Low"],
    ["2026-11-06", true, "Mixed"],
    ["2026-11-13", false, "Low"],
  ] as const;
  for (const [date, outing, control] of fridays) set(date, { outing, control });

  return records;
}

export const days = buildSample();
