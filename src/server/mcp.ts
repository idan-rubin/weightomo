import type { Day } from "../domain/model.ts";
import {
  isRecord,
  JournalError,
  readJsonBody,
  validDate,
  validDay,
  validRevision,
} from "./journal-schema.ts";
import type { JournalStore } from "./journal.ts";

export type JournalMcpStore = Pick<JournalStore, "journalId" | "read" | "saveDay">;

const protocolVersion = "2026-07-28";
const dateSchema = { type: "string", format: "date" };
const number = { type: "number", minimum: 0 };
const text = { type: "string" };
const nullable = (schema: object) => ({ anyOf: [schema, { type: "null" }] });
function object(properties: Record<string, object>, required: string[] = []) {
  return { type: "object", properties, required, additionalProperties: false };
}
const itemId = {
  type: "string",
  minLength: 1,
  maxLength: 160,
  description: "Stable ID reused for corrections and retries.",
};
const entrySchema = object(
  { id: itemId, label: text, time: text, kcal: number, late: { type: "boolean" } },
  ["id", "label", "time", "kcal"],
);
const noteSchema = object({ id: itemId, theme: text, time: text, text }, [
  "id",
  "theme",
  "time",
  "text",
]);
const watchKeys = ["burn", "steps", "minutes", "km", "workout"] as const;
const patchSchema = {
  ...object({
    intake: {
      ...nullable(number),
      description:
        "Revised daily intake in kcal. Null is allowed only to remove the last meal when the remaining total is unknown.",
    },
    intakeLow: number,
    intakeHigh: number,
    closed: { type: "boolean", description: "Whether the food log is complete." },
    activityCapturedAt: {
      type: "string",
      format: "date-time",
      description: "HealthSyncy capture timestamp in UTC (Z), not receipt time.",
    },
    activityTimeZone: {
      type: "string",
      description: "IANA time zone of the HealthSyncy local-day reading.",
    },
    burn: nullable({
      ...number,
      description: "Total active plus resting kcal. Omit if either component is unknown.",
    }),
    steps: nullable({ type: "integer", minimum: 0 }),
    minutes: nullable(number),
    km: nullable(number),
    workout: nullable({
      anyOf: [
        { type: "integer", minimum: 0 },
        { type: "boolean" },
        text,
        { type: "array", items: text },
      ],
    }),
    weight: { type: "number", exclusiveMinimum: 0, description: "Measured weight in pounds." },
    control: { anyOf: [{ type: "integer", minimum: 1, maximum: 3 }, text] },
    mood: text,
    energy: text,
    outing: { type: "boolean" },
    timeOff: {
      ...text,
      description:
        "Why the user is taking this day off, such as Sick, Injured, Travelling or Holiday. Save it only when they say so.",
    },
    entries: { type: "array", items: entrySchema, minItems: 1, maxItems: 256 },
    removeEntryIds: {
      type: "array",
      items: itemId,
      uniqueItems: true,
      minItems: 1,
      maxItems: 256,
      description:
        "Remove specific saved meals. Use only this field and the revised daily intake in the patch.",
    },
    notes: { type: "array", items: noteSchema, minItems: 1, maxItems: 256 },
  }),
  minProperties: 1,
};
const tools = [
  {
    name: "get_journal",
    description:
      "Read the caller’s weight journal, monthly goals, journalId and revision for an inclusive local date range up to 366 days. Missing dates or fields have no recorded value.",
    inputSchema: object({ from: dateSchema, to: dateSchema }, ["from", "to"]),
    annotations: { readOnlyHint: true },
  },
  {
    name: "update_journal_day",
    description:
      "Save recorded information to the caller’s journal. Read first and pass that journalId and revision. Only change fields supported by the conversation. Upsert each meal or saved ChatGPT note by its stable ID. Supply new records newest first and use an empty time when unavailable. Supply the revised daily intake total with meals. To remove meals, send only removeEntryIds from the saved day and the revised intake. To sync watch readings, send the complete latest HealthSyncy snapshot with activityCapturedAt, activityTimeZone and all available watch metrics. Missing watch metrics in that snapshot become unknown. On conflict, reread and reconcile.",
    inputSchema: object(
      {
        journalId: text,
        date: dateSchema,
        revision: { type: "integer", minimum: 0 },
        patch: patchSchema,
      },
      ["journalId", "date", "revision", "patch"],
    ),
  },
];

function upsertById<T extends { id?: string }>(prior: T[], incoming: T[]): T[] {
  const corrections = new Map(incoming.map((item) => [item.id, item]));
  const existingIds = new Set(prior.map((item) => item.id));
  return [
    ...incoming.filter((item) => !existingIds.has(item.id)),
    ...prior.map((item) => corrections.get(item.id) ?? item),
  ];
}

function mergeDay(previous: Day, patch: Day): Day {
  if (Object.keys(patch).length === 0)
    throw new JournalError(400, "Supply at least one recorded field.");
  for (const [key, value] of Object.entries(patch)) {
    if (value === null && !watchKeys.some((metric) => metric === key)) {
      throw new JournalError(400, "Omit unreported journal fields.");
    }
  }
  const next = { ...previous, ...patch };
  if ("entries" in patch && typeof patch.intake !== "number")
    throw new JournalError(400, "Include the revised daily intake total when saving meals.");
  if ("intake" in patch && previous.intake !== patch.intake) {
    if (!("intakeLow" in patch)) delete next.intakeLow;
    if (!("intakeHigh" in patch)) delete next.intakeHigh;
  }
  for (const items of [patch.notes, patch.entries]) {
    if (items && (items.length === 0 || items.some((item) => !item.id))) {
      throw new JournalError(400, "Use a stable ID for each incoming meal or note.");
    }
  }
  if (patch.entries) {
    if (patch.entries.some((entry) => "beforeCorrection" in entry))
      throw new JournalError(400, "Unsupported meal field.");
    next.entries = upsertById(previous.entries ?? [], patch.entries);
  }
  if (patch.notes) next.notes = upsertById(previous.notes ?? [], patch.notes);

  if (
    "activityCapturedAt" in patch ||
    "activityTimeZone" in patch ||
    watchKeys.some((key) => key in patch)
  ) {
    if (!patch.activityCapturedAt || !patch.activityTimeZone)
      throw new JournalError(400, "Include the HealthSyncy capture timestamp and day time zone.");
    const incoming = Date.parse(patch.activityCapturedAt);
    const saved = previous.activityCapturedAt ? Date.parse(previous.activityCapturedAt) : -Infinity;
    if (incoming < saved)
      throw new JournalError(409, "The journal already has a newer activity snapshot.");
    for (const key of watchKeys) if (patch[key] == null) delete next[key];
    if (
      incoming === saved &&
      (previous.activityTimeZone !== patch.activityTimeZone ||
        watchKeys.some(
          (key) => JSON.stringify(previous[key] ?? null) !== JSON.stringify(next[key] ?? null),
        ))
    ) {
      throw new JournalError(
        409,
        "The same capture time already has a different activity snapshot.",
      );
    }
  }
  return next;
}

function hasOnly(input: Record<string, unknown>, keys: string[]): boolean {
  return Object.keys(input).every((key) => keys.includes(key));
}

/** Removal is a distinct correction: unknown IDs must never change a day's totals. */
function removeMeals(previous: Day, patch: Record<string, unknown>): Day {
  const ids = patch.removeEntryIds;
  if (
    !hasOnly(patch, ["removeEntryIds", "intake"]) ||
    !Array.isArray(ids) ||
    ids.length === 0 ||
    ids.length > 256 ||
    !ids.every((id) => typeof id === "string" && id.trim().length > 0 && id.length <= 160) ||
    new Set(ids).size !== ids.length ||
    !("intake" in patch) ||
    !validDay({ intake: patch.intake })
  ) {
    throw new JournalError(
      400,
      "Remove meals using only unique saved meal IDs and a revised daily intake.",
    );
  }
  const intake = patch.intake;
  if (intake !== null && typeof intake !== "number")
    throw new JournalError(400, "Invalid revised intake.");
  const targets = new Set<string>(ids);
  const entries = previous.entries ?? [];
  const removed = entries.filter((entry) => entry.id !== undefined && targets.has(entry.id));
  if (!removed.length && previous.intake === intake) return previous;
  if (removed.length !== ids.length)
    throw new JournalError(
      409,
      "Some meals were not found. Read the day again before correcting it.",
    );
  const remaining = entries.filter((entry) => entry.id === undefined || !targets.has(entry.id));
  const removedKcal = removed.reduce((sum, entry) => sum + entry.kcal, 0);
  const residual = previous.intake == null ? null : previous.intake - removedKcal;
  if (intake === null && (remaining.length || (residual ?? 0) > 0))
    throw new JournalError(400, "Include the remaining intake from other food and drinks.");
  if (intake !== null && residual !== null && residual >= 0 && Math.abs(intake - residual) > 1e-6)
    throw new JournalError(400, "Subtract only the removed meals from the saved daily intake.");
  const next = { ...previous, entries: remaining, intake };
  if (intake === null) next.closed = false;
  delete next.intakeLow;
  delete next.intakeHigh;
  return next;
}

/** Accept HealthSyncy's UTC timestamps with provider precision; store one UTC representation. */
function normalizeCapture(patch: unknown): unknown {
  if (!isRecord(patch) || typeof patch.activityCapturedAt !== "string") return patch;
  const timestamp = patch.activityCapturedAt;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|\+00:00)$/.test(timestamp))
    throw new JournalError(400, "Use the UTC capture timestamp from HealthSyncy.");
  const instant = Date.parse(timestamp);
  if (!Number.isFinite(instant)) throw new JournalError(400, "Invalid activity capture time.");
  const canonical = new Date(instant).toISOString();
  if (timestamp.slice(0, 19) !== canonical.slice(0, 19))
    throw new JournalError(400, "Invalid activity capture time.");
  return { ...patch, activityCapturedAt: canonical };
}

async function call(name: unknown, args: unknown, store: JournalMcpStore) {
  if (!isRecord(args)) throw new JournalError(400, "Supply journal tool arguments.");
  if (name === "get_journal") {
    if (!hasOnly(args, ["from", "to"]) || !validDate(args.from) || !validDate(args.to))
      throw new JournalError(400, "Provide valid from and to dates.");
    return { ...(await store.read(args.from, args.to)), journalId: store.journalId };
  }
  if (name !== "update_journal_day") throw new JournalError(400, "Unknown journal tool.");
  if (typeof args.journalId !== "string" || !args.journalId || args.journalId !== store.journalId)
    throw new JournalError(409, "The signed-in journal changed. Verify the account before saving.");
  const patch = normalizeCapture(args.patch);
  const removal = isRecord(patch) && "removeEntryIds" in patch;
  if (
    !hasOnly(args, ["journalId", "date", "revision", "patch"]) ||
    !validDate(args.date) ||
    !validRevision(args.revision) ||
    (!removal && !validDay(patch))
  ) {
    throw new JournalError(400, "Provide a valid date, revision and journal patch.");
  }
  const state = await store.read(args.date, args.date);
  if (args.revision !== state.revision)
    throw new JournalError(409, "The journal changed. Read it again before saving.");
  const previous = state.days[args.date] ?? {};
  const next = removal ? removeMeals(previous, patch) : mergeDay(previous, patch);
  if (JSON.stringify(next) === JSON.stringify(previous)) return { revision: state.revision };
  return store.saveDay(args.date, next, args.revision);
}

type RpcId = string | number | null;
const privateHeaders = {
  "Cache-Control": "private, no-store",
  Vary: "Cookie, Authorization",
  "X-Content-Type-Options": "nosniff",
};
function rpc(id: RpcId, payload: object, status = 200) {
  return Response.json({ jsonrpc: "2.0", id, ...payload }, { status, headers: privateHeaders });
}

/** Sites Dispatch authenticates the caller and the Worker supplies a request-scoped store. */
export async function handleJournalMcp(
  request: Request,
  store: JournalMcpStore | null,
): Promise<Response> {
  if (request.method !== "POST")
    return new Response(null, { status: 405, headers: { ...privateHeaders, Allow: "POST" } });
  const origin = request.headers.get("Origin");
  if (origin !== null && origin !== new URL(request.url).origin)
    return rpc(
      null,
      { error: { code: -32003, message: "Cross-origin journal request denied." } },
      403,
    );
  let body: unknown;
  try {
    body = await readJsonBody(request);
  } catch (error) {
    return rpc(
      null,
      { error: { code: -32700, message: "Invalid JSON request." } },
      error instanceof JournalError ? error.status : 400,
    );
  }
  if (
    !isRecord(body) ||
    body.jsonrpc !== "2.0" ||
    typeof body.method !== "string" ||
    !(typeof body.id === "number" || typeof body.id === "string" || body.id === undefined)
  ) {
    return rpc(null, { error: { code: -32600, message: "Invalid JSON-RPC request." } }, 400);
  }
  if (body.id === undefined) return new Response(null, { status: 202, headers: privateHeaders });
  const id = body.id;
  switch (body.method) {
    case "server/discover":
      return rpc(id, {
        result: {
          supportedVersions: [protocolVersion],
          capabilities: { tools: {} },
          serverInfo: { name: "weightomo", version: "1.0" },
        },
      });
    case "tools/list":
      return rpc(id, { result: { tools } });
    case "tools/call": {
      if (!store)
        return rpc(id, { error: { code: -32001, message: "Sign in to your ChatGPT Site." } }, 401);
      if (!isRecord(body.params))
        return rpc(id, { error: { code: -32602, message: "Invalid tool parameters." } });
      try {
        const value = await call(body.params.name, body.params.arguments, store);
        return rpc(id, {
          result: {
            content: [{ type: "text", text: JSON.stringify(value) }],
            structuredContent: value,
          },
        });
      } catch (error) {
        const message =
          error instanceof JournalError ? error.message : "Journal storage is unavailable.";
        return rpc(id, { result: { content: [{ type: "text", text: message }], isError: true } });
      }
    }
    default:
      return rpc(id, { error: { code: -32601, message: "Method not found." } });
  }
}
