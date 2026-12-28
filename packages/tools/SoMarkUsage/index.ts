import {
  createToolHandler,
  defineInputSchema,
  defineOutputSchema,
  defineTool,
} from "@fastgpt-plugin/sdk-factory";
import z from "zod";
import { InputType, OutputType, SITES, tool as toolCb } from "./src";

const secretSchema = z.object({
  // FastGPT shows the values themselves as the choices of the list.
  site: z.enum(SITES).meta({
    title: "SoMark site",
    description: "The SoMark service the account belongs to.",
    "x-i18n": {
      title: { en: "SoMark site", "zh-CN": "服务站点" },
      description: {
        en: "国内站: Mainland China (somark.cn) | 国外站: outside Mainland China (somark.ai) | 私有化部署: private deployment. The OXR Free API has no account, so there is no usage to check.",
        "zh-CN":
          "国内站：中国大陆（somark.cn）；国外站：中国大陆以外（somark.ai）；私有化部署：使用下方填写的地址。OXR Free API 没有账户，不支持用量查询。",
      },
    },
    isSecret: false,
  }),
  apiKey: z.string().meta({
    title: "API Key",
    description: "The usage of the account that owns this key is shown.",
    "x-i18n": {
      title: { en: "API Key", "zh-CN": "API Key" },
      description: {
        en: "Shows the account that owns this key, including the names of all its projects, to everyone who can run the tool.",
        "zh-CN":
          "查询的是该 API Key 所属的账户。能运行本工具的人都会看到该账户的余额和全部项目名称。",
      },
    },
    isSecret: true,
  }),
  // Keeps the name of the former address field, so that secrets saved before the list still work.
  baseUrl: z
    .string()
    .optional()
    .meta({
      title: "Private deployment address",
      description:
        "Only for a private deployment. Ignored for the other sites.",
      "x-i18n": {
        title: {
          en: "Private deployment address (private deployment only)",
          "zh-CN": "私有化部署地址（仅私有化部署填写）",
        },
        description: {
          en: "Only when 私有化部署 (private deployment) is selected, such as https://your-domain.com/api/v1. Ignored for the other sites.",
          "zh-CN":
            "只有选择“私有化部署”才需要填写，例如 https://your-domain.com/api/v1。选择其他站点时不会使用。",
        },
      },
      isSecret: false,
    }),
});

const inputSchema = defineInputSchema({
  projectId: {
    type: z.string().optional(),
    title: { en: "Project ID", "zh-CN": "项目 ID" },
    description: {
      en: "Count only the used pages of this project, such as prj_60. Leave blank to list every project.",
      "zh-CN": "只统计该项目的已用页数，形如 prj_60。留空则列出所有项目。",
    },
    isToolParam: true,
  },
  startDate: {
    type: z.string().optional(),
    title: { en: "Start date", "zh-CN": "开始日期" },
    description: {
      en: "First day to count used pages, in YYYY-MM-DD. Leave blank to count all history.",
      "zh-CN": "已用页数的起始日期，格式为 YYYY-MM-DD。留空则统计全部历史。",
    },
    isToolParam: true,
  },
  endDate: {
    type: z.string().optional(),
    title: { en: "End date", "zh-CN": "结束日期" },
    description: {
      en: "Last day to count used pages, in YYYY-MM-DD. Leave blank to count through today.",
      "zh-CN": "已用页数的截止日期，格式为 YYYY-MM-DD。留空则统计到今天。",
    },
    isToolParam: true,
  },
});

const outputSchema = defineOutputSchema({
  remainingPaidPages: {
    type: z.number(),
    title: { en: "Paid pages remaining", "zh-CN": "剩余付费页数" },
    description: {
      en: "Paid pages remaining on the whole account.",
      "zh-CN": "整个账户的剩余付费页数。",
    },
  },
  remainingFreePagesToday: {
    type: z.number(),
    title: { en: "Free pages remaining today", "zh-CN": "今日剩余免费页数" },
    description: {
      en: "Free pages the whole account can still use today.",
      "zh-CN": "整个账户今日剩余的免费页数。",
    },
  },
  remainingFreePagesThisMonth: {
    type: z.number(),
    title: {
      en: "Free pages remaining this month",
      "zh-CN": "本月剩余免费页数",
    },
    description: {
      en: "Free pages the whole account can still use this month.",
      "zh-CN": "整个账户本月剩余的免费页数。",
    },
  },
  totalPages: {
    type: z.number(),
    title: { en: "Pages used", "zh-CN": "已用页数合计" },
    description: {
      en: "Pages of successful parses in the chosen dates and project, free pages included.",
      "zh-CN": "所选日期和项目内解析成功的页数合计，包含免费页数。",
    },
  },
  projects: {
    type: z.array(
      defineOutputSchema({
        projectId: {
          type: z.string(),
          title: { en: "Project ID", "zh-CN": "项目 ID" },
          description: {
            en: "Project ID. Blank for the pages of deleted or unassigned projects.",
            "zh-CN": "项目 ID。已删除或未归属项目的用量合为一项，此时为空。",
          },
        },
        projectName: {
          type: z.string(),
          title: { en: "Project name", "zh-CN": "项目名称" },
          description: { en: "Project name.", "zh-CN": "项目名称。" },
        },
        totalPages: {
          type: z.number(),
          title: { en: "Pages used", "zh-CN": "已用页数" },
          description: {
            en: "Pages this project used.",
            "zh-CN": "该项目的已用页数。",
          },
        },
      }),
    ),
    title: { en: "Pages used by project", "zh-CN": "各项目已用页数" },
    description: {
      en: "One item per project; only one when a project ID is given.",
      "zh-CN": "每个项目一项；填写项目 ID 时只有一项。",
    },
  },
});

const handler = createToolHandler({
  inputSchema,
  outputSchema,
  secretSchema,
  handler: async (input, ctx) => {
    const parsedInput = await InputType.parseAsync({
      ...input,
      ...ctx.secrets,
    });
    return OutputType.parseAsync(await toolCb(parsedInput));
  },
});

const tool = defineTool({
  manifest: {
    pluginId: "SoMarkUsage",
    name: { en: "SoMark Usage", "zh-CN": "SoMark 用量查询" },
    description: {
      en: "Remaining pages of a SoMark account and the pages each project used. Consumes no pages. The result names every project of the account, so call it only when the user asks about SoMark balance or usage.",
      "zh-CN":
        "查询 SoMark 账户的剩余页数，以及各项目的已用页数，不消耗页数。结果包含账户下所有项目的名称，仅在用户询问 SoMark 余额或用量时调用。",
    },
    version: "0.2.0",
    versionDescription: {
      en: "Choose the SoMark site from a list",
      "zh-CN": "服务站点改为下拉选择。",
    },
    tags: ["tools"],
  },
  handler,
});

export default tool;
