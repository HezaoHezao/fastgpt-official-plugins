import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { InputType, tool } from "../src";

const DATA = {
  remaining_paid_pages: 1200,
  remaining_free_pages_today: 8,
  remaining_free_pages_this_month: 180,
};
const USAGE = {
  consumed_total_pages: 57,
  projects: [
    { project_id: "prj_60", project_name: "contracts", consumed_pages: 50 },
    { project_id: null, project_name: null, consumed_pages: 7 },
  ],
};

type Reply = { status?: number; body: unknown } | Error;
let calls: { url: string; form: Record<string, string> }[] = [];
let replies: Reply[] = [];

const ok = (usage: unknown): Reply => ({
  body: { code: 0, data: { ...DATA, usage } },
});

async function run(input: Record<string, string> = {}) {
  const pending = tool(
    InputType.parse({
      baseUrl: "https://somark.cn/api/v1/",
      apiKey: "sk-test",
      ...input,
    }),
  );
  // Keeps the rejection handled while the timers of the resends run.
  const settled = pending.catch(() => undefined);
  await vi.runAllTimersAsync();
  await settled;
  return pending;
}

beforeEach(() => {
  calls = [];
  replies = [];
  vi.useFakeTimers();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({
        url,
        form: Object.fromEntries(init.body as URLSearchParams),
      });
      const reply = replies.shift();
      if (!reply) throw new Error(`unexpected fetch: ${url}`);
      if (reply instanceof Error) throw reply;
      return new Response(
        typeof reply.body === "string"
          ? reply.body
          : JSON.stringify(reply.body),
        { status: reply.status ?? 200 },
      );
    }),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("used pages", () => {
  test("reads the documented names", async () => {
    replies = [ok(USAGE)];
    expect(await run()).toEqual({
      remainingPaidPages: 1200,
      remainingFreePagesToday: 8,
      remainingFreePagesThisMonth: 180,
      totalPages: 57,
      projects: [
        { projectId: "prj_60", projectName: "contracts", totalPages: 50 },
        { projectId: "", projectName: "", totalPages: 7 },
      ],
    });
    expect(calls).toEqual([
      { url: "https://somark.cn/api/v1/usage", form: { api_key: "sk-test" } },
    ]);
  });

  test("falls back to the names of older servers", async () => {
    replies = [
      ok({
        total_pages: 9,
        projects: [{ project_id: "prj_1", total_pages: 9 }],
      }),
    ];
    const result = await run();
    expect(result.totalPages).toBe(9);
    expect(result.projects[0]?.totalPages).toBe(9);
  });

  test("a documented zero wins over the older name", async () => {
    replies = [ok({ consumed_total_pages: 0, total_pages: 99 })];
    expect((await run()).totalPages).toBe(0);
  });
});

describe("request", () => {
  test("sends only the filters that are filled in", async () => {
    replies = [ok(USAGE)];
    await run({ projectId: " prj_60 ", startDate: "2026-12-01", endDate: "" });
    expect(calls[0]?.form).toEqual({
      api_key: "sk-test",
      project_id: "prj_60",
      start_date: "2026-12-01",
    });
  });

  test.each([
    [{ startDate: "2026-02-30" }, "real date"],
    [{ endDate: "12/01/2026" }, "real date"],
    [{ startDate: "2026-12-02", endDate: "2026-12-01" }, "cannot be after"],
    [{ apiKey: " " }, "API Key is required"],
    [{ baseUrl: "somark.cn" }, "Base URL"],
    [{ baseUrl: "" }, "Choose a SoMark site"],
    [{ site: "私有化部署", baseUrl: "" }, "private deployment address"],
    [{ site: "OXR Free API" }, "Unknown SoMark site"],
    [{ baseUrl: "http://somark.cn/api/v1" }, "https://"],
    [{ baseUrl: "https://free-oxr.somark.cn/api/v1" }, "OXR Free API"],
  ])("refuses %o before sending anything", async (input, message) => {
    await expect(run(input as Record<string, string>)).rejects.toThrow(message);
    expect(calls).toHaveLength(0);
  });

  test.each([
    ["国内站", "https://somark.cn/api/v1/usage"],
    ["国外站", "https://somark.ai/api/v1/usage"],
    ["海外站", "https://somark.ai/api/v1/usage"],
    ["私有化部署", "http://10.0.0.5:8000/api/v1/usage"],
  ])("site %s goes to %s", async (site, url) => {
    replies = [ok(USAGE)];
    await run({ site, baseUrl: "http://10.0.0.5:8000/api/v1" });
    expect(calls[0]?.url).toBe(url);
  });

  test("allows http for a private deployment", async () => {
    replies = [ok(USAGE)];
    await run({ baseUrl: "http://10.0.0.5:8000/api/v1" });
    expect(calls[0]?.url).toBe("http://10.0.0.5:8000/api/v1/usage");
  });
});

describe("failures", () => {
  test("sends again after a rate limit, a 503 and succeeds", async () => {
    replies = [
      { body: { code: 1101 } },
      { status: 503, body: "<html>busy</html>" },
      ok(USAGE),
    ];
    expect((await run()).totalPages).toBe(57);
    expect(calls).toHaveLength(3);
  });

  test("gives up after two resends", async () => {
    replies = [new Error("x"), new Error("x"), new Error("x")];
    await expect(run()).rejects.toThrow("Could not reach somark.cn");
    expect(calls).toHaveLength(3);
  });

  test.each([
    [1107, "Invalid API key"],
    [1206, "No such project"],
  ])("explains code %i and does not send again", async (code, message) => {
    replies = [{ body: { code, message: "server text" } }];
    await expect(run()).rejects.toThrow(message);
    expect(calls).toHaveLength(1);
  });

  test("never shows the API key", async () => {
    replies = [{ status: 401, body: { code: 9, message: "denied" } }];
    await expect(run()).rejects.toThrow(
      "SoMark usage query failed: denied (HTTP 401, code=9)",
    );
  });
});
