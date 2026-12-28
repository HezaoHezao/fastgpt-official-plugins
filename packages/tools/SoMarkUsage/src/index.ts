import { z } from "zod";

// "" is what an input left blank in a workflow sends.
const optionalText = z.string().trim().optional().default("");

export const InputType = z.object({
  site: optionalText,
  baseUrl: optionalText,
  apiKey: z.string(),
  projectId: optionalText,
  startDate: optionalText,
  endDate: optionalText,
});
export type InputProps = z.infer<typeof InputType>;

export const OutputType = z.object({
  remainingPaidPages: z.number(),
  remainingFreePagesToday: z.number(),
  remainingFreePagesThisMonth: z.number(),
  totalPages: z.number(),
  projects: z.array(
    z.object({
      projectId: z.string(),
      projectName: z.string(),
      totalPages: z.number(),
    }),
  ),
});
export type OutputProps = z.infer<typeof OutputType>;

/** The choices of the site list in the tool's secret settings. */
export const SITES = ["国内站", "国外站", "私有化部署"] as const;

/** The API address of the chosen site; `privateUrl` counts only for a private deployment. */
function addressOf(site: string, privateUrl: string): string {
  switch (site) {
    case "国内站":
      return "https://somark.cn/api/v1";
    case "国外站":
    case "海外站": // The former name, still in secrets saved with it.
      return "https://somark.ai/api/v1";
    case "私有化部署":
      if (!privateUrl) {
        throw new Error(
          "Enter the private deployment address in the tool's secret settings / 选择“私有化部署”时，请在工具密钥配置里填写私有化部署地址",
        );
      }
      return privateUrl;
    case "":
      // Secrets saved before the list existed hold only an address.
      if (!privateUrl) {
        throw new Error(
          "Choose a SoMark site in the tool's secret settings / 请在工具密钥配置里选择服务站点",
        );
      }
      return privateUrl;
    default:
      throw new Error(
        `Unknown SoMark site: ${site}. Choose one of: ${SITES.join(", ")} / 服务站点无效，请重新选择`,
      );
  }
}

const REQUEST_TIMEOUT_MS = 30_000;
// A usage query changes nothing, so sending it again is always safe.
const MAX_RETRIES = 2;
const RETRY_CODES = new Set([1101, 1124]); // rate limit / concurrency slots full
const RETRY_HTTP_STATUSES = new Set([429, 500, 502, 503, 504]);

const OFFICIAL_HOSTS = new Set([
  "somark.cn",
  "www.somark.cn",
  "somark.ai",
  "www.somark.ai",
]);
const OXR_HOST = "free-oxr.somark.cn";

/** What the user can do about a refusal, for the codes this query can get. */
const CODE_HINTS: Readonly<Record<number, string>> = {
  1101: "SoMark is busy, retry later. / SoMark 当前繁忙，请稍后重试",
  1124: "SoMark is busy, retry later. / SoMark 当前繁忙，请稍后重试",
  1107: "Invalid API key. Check it in the tool's secret settings. / API Key 无效，请检查工具密钥配置",
  1133: "Invalid date. / 日期无效",
  1206: "No such project in this account. A project ID looks like prj_60. / 这个账户下没有该项目，项目 ID 形如 prj_60",
};

const recordOf = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const textOf = (value: unknown): string =>
  value === undefined || value === null ? "" : String(value);

function pagesOf(value: unknown): number {
  const pages = Number(value ?? 0);
  return Number.isFinite(pages) ? Math.trunc(pages) : 0;
}

function usageUrl(baseUrl: string): string {
  const base = baseUrl.trim().replace(/\/+$/, "");
  let url: URL;
  try {
    url = new URL(base);
  } catch {
    throw new Error(
      "Base URL must be an address such as https://somark.cn/api/v1 / 服务地址无效，应形如 https://somark.cn/api/v1",
    );
  }
  const host = url.hostname.toLowerCase();
  if (host === OXR_HOST) {
    throw new Error(
      "The OXR Free API has no account and no usage to check. / OXR Free API 没有账户，无法查询用量",
    );
  }
  const secure = url.protocol === "https:";
  if (!secure && (url.protocol !== "http:" || OFFICIAL_HOSTS.has(host))) {
    throw new Error(
      "Base URL must use https:// (http:// only for a private deployment). / 服务地址必须使用 https://，仅私有化部署可用 http://",
    );
  }
  return `${base}/usage`;
}

function checkDate(name: string, value: string): void {
  if (!value) return;
  const date = new Date(`${value}T00:00:00Z`);
  const real =
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(date.getTime()) &&
    date.toISOString().startsWith(value);
  if (!real) {
    throw new Error(
      `${name} must be a real date in YYYY-MM-DD: ${value} / 日期必须真实存在，格式为 YYYY-MM-DD`,
    );
  }
}

type Attempt =
  | { data: Record<string, unknown> }
  | { error: string; retry: boolean };

async function queryOnce(url: string, form: URLSearchParams): Promise<Attempt> {
  let status: number;
  let body: string;
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { Accept: "application/json" },
      body: form,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    status = response.status;
    body = await response.text();
  } catch {
    return {
      error: `Could not reach ${new URL(url).host} / 无法连接 SoMark 服务`,
      retry: true,
    };
  }

  let payload: Record<string, unknown>;
  try {
    payload = recordOf(JSON.parse(body));
  } catch {
    payload = {};
  }
  if (status === 200 && payload.code === 0) {
    return { data: recordOf(payload.data) };
  }
  const code = Number(payload.code);
  const reason = CODE_HINTS[code] || textOf(payload.message);
  const where = [
    status === 200 ? "" : `HTTP ${status}`,
    payload.code === undefined ? "" : `code=${code}`,
  ].filter(Boolean);
  return {
    error: `${reason || "unexpected answer"}${where.length > 0 ? ` (${where.join(", ")})` : ""}`,
    retry: RETRY_HTTP_STATUSES.has(status) || RETRY_CODES.has(code),
  };
}

/** Remaining pages of the whole account, and the pages each project used. Consumes no pages. */
export async function tool(props: InputProps): Promise<OutputProps> {
  const url = usageUrl(addressOf(props.site, props.baseUrl));
  const apiKey = props.apiKey.trim();
  if (!apiKey) {
    throw new Error(
      "API Key is required. Add it in the tool's secret settings. / 请在工具密钥配置里填写 API Key",
    );
  }
  checkDate("startDate", props.startDate);
  checkDate("endDate", props.endDate);
  if (props.startDate && props.endDate && props.startDate > props.endDate) {
    throw new Error(
      `startDate (${props.startDate}) cannot be after endDate (${props.endDate}) / 开始日期不能晚于结束日期`,
    );
  }

  const form = new URLSearchParams({ api_key: apiKey });
  if (props.projectId) form.set("project_id", props.projectId);
  if (props.startDate) form.set("start_date", props.startDate);
  if (props.endDate) form.set("end_date", props.endDate);

  for (let attempt = 0; ; attempt++) {
    const answer = await queryOnce(url, form);
    if ("data" in answer) return usageOf(answer.data);
    if (!answer.retry || attempt >= MAX_RETRIES) {
      throw new Error(`SoMark usage query failed: ${answer.error}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000 * 2 ** attempt));
  }
}

function usageOf(data: Record<string, unknown>): OutputProps {
  const usage = recordOf(data.usage);
  const projects = Array.isArray(usage.projects) ? usage.projects : [];
  return {
    remainingPaidPages: pagesOf(data.remaining_paid_pages),
    remainingFreePagesToday: pagesOf(data.remaining_free_pages_today),
    remainingFreePagesThisMonth: pagesOf(data.remaining_free_pages_this_month),
    // The API sends consumed_*; servers before 2026-12-10 sent total_pages.
    totalPages: pagesOf(usage.consumed_total_pages ?? usage.total_pages),
    projects: projects.map(recordOf).map((project) => ({
      projectId: textOf(project.project_id),
      projectName: textOf(project.project_name),
      totalPages: pagesOf(project.consumed_pages ?? project.total_pages),
    })),
  };
}
