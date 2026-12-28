import {
  createToolHandler,
  defineInputSchema,
  defineOutputSchema,
  defineTool,
} from "@fastgpt-plugin/sdk-factory";
import z from "zod";
import { InputType, OutputType, tool as toolCb } from "./src";
import { SITES } from "./src/client";

const secretSchema = z.object({
  // FastGPT shows the values themselves as the choices of the list.
  site: z.enum(SITES).meta({
    title: "SoMark site",
    description: "The SoMark service that receives the files.",
    "x-i18n": {
      title: { en: "SoMark site", "zh-CN": "服务站点" },
      description: {
        en: "国内站: Mainland China (somark.cn) | 国外站: outside Mainland China (somark.ai) | OXR Free API: no API key, small files only | 私有化部署: private deployment",
        "zh-CN":
          "国内站：中国大陆（somark.cn）；国外站：中国大陆以外（somark.ai）；OXR Free API：无需 API Key，仅限小文件；私有化部署：使用下方填写的地址。",
      },
    },
    isSecret: false,
  }),
  apiKey: z
    .string()
    .optional()
    .meta({
      title: "API Key",
      description:
        "Required for the SoMark API. Purchase at somark.cn/workbench/purchase in Mainland China or somark.ai/studio/purchase outside Mainland China. Not used by the OXR Free API; optional for a private deployment.",
      "x-i18n": {
        title: {
          en: "API Key (required for 国内站 and 国外站)",
          "zh-CN": "API Key（国内站、国外站必填）",
        },
        description: {
          en: "Required for the SoMark API. Purchase at https://somark.cn/workbench/purchase (Mainland China) or https://somark.ai/studio/purchase (outside Mainland China). Not used by the OXR Free API; optional for a private deployment.",
          "zh-CN":
            "选择国内站或国外站时必填（以 sk- 开头）。可在 https://somark.cn/workbench/purchase（国内站）或 https://somark.ai/studio/purchase（国外站）购买；OXR Free API 不用填；私有化部署按需填写。",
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

// The defaults here are what a new node shows and sends. Keep them equal to those of InputType in src/index.ts.
const inputSchema = defineInputSchema({
  file: {
    type: z.array(z.string()),
    title: { en: "Files", "zh-CN": "文件" },
    description: {
      en: "One or more PDF, image, or Office file URLs to parse, processed in order.",
      "zh-CN":
        "待解析的文件 URL 数组，支持 PDF、图片、Office 格式，可传入一个或多个文件。",
    },
    isToolParam: true,
  },
  outputFormats: {
    type: z
      .array(z.enum(["json", "markdown"]))
      .default(["json", "markdown"])
      .optional(),
    title: { en: "Output formats", "zh-CN": "输出格式" },
    description: {
      en: "Choose JSON and/or Markdown output. Defaults to both formats.",
      "zh-CN":
        "选择解析结果的输出格式，支持 JSON 和 Markdown。默认同时输出两种格式。",
    },
    isToolParam: true,
  },
  imageFormat: {
    type: z.enum(["url", "base64", "none"]).default("url").optional(),
    title: { en: "Image format", "zh-CN": "图片格式" },
    description: {
      en: "Image element format; defaults to URL.",
      "zh-CN": "选择图片元素的返回格式，默认为 URL 格式。",
    },
    isToolParam: true,
  },
  formulaFormat: {
    type: z.enum(["latex", "mathml", "ascii"]).default("latex").optional(),
    title: { en: "Formula format", "zh-CN": "公式格式" },
    description: {
      en: "Formula format; defaults to LaTeX.",
      "zh-CN": "选择公式元素的返回格式，默认为 LaTeX 格式。",
    },
    isToolParam: true,
  },
  tableFormat: {
    type: z.enum(["markdown", "html", "image"]).default("html").optional(),
    title: { en: "Table format", "zh-CN": "表格格式" },
    description: {
      en: "Table format; defaults to HTML.",
      "zh-CN": "选择表格元素的返回格式，默认为 HTML 格式。",
    },
    isToolParam: true,
  },
  chemicalStructureFormat: {
    type: z.enum(["image"]).default("image").optional(),
    title: { en: "Chemical structure format", "zh-CN": "化学结构式格式" },
    description: {
      en: "Chemical structure format; currently only Image is supported.",
      "zh-CN": "选择化学结构式元素的返回格式，目前仅支持 Image 格式。",
    },
    isToolParam: true,
  },
  enableTextCrossPage: {
    type: z.boolean().default(false).optional(),
    title: { en: "Join text across pages", "zh-CN": "文字跨页拼接" },
    description: {
      en: "Merge text spanning multiple pages into continuous paragraphs.",
      "zh-CN": "跨页文字段合并为连续段落。",
    },
    isToolParam: true,
  },
  enableTableCrossPage: {
    type: z.boolean().default(false).optional(),
    title: { en: "Join tables across pages", "zh-CN": "表格跨页拼接" },
    description: {
      en: "Merge tables spanning multiple pages into complete tables.",
      "zh-CN": "跨页表格合并为完整表格。",
    },
    isToolParam: true,
  },
  enableTitleLevelRecognition: {
    type: z.boolean().default(false).optional(),
    title: { en: "Recognize heading levels", "zh-CN": "标题层级识别" },
    description: {
      en: "Recognize the document heading hierarchy.",
      "zh-CN": "识别文档标题层级结构。",
    },
    isToolParam: true,
  },
  enableInlineImage: {
    type: z.boolean().default(false).optional(),
    title: { en: "Return inline images", "zh-CN": "行内图片还原" },
    description: {
      en: "Return images embedded in text paragraphs.",
      "zh-CN": "返回文字段落中的图片。",
    },
    isToolParam: true,
  },
  enableTableImage: {
    type: z.boolean().default(true).optional(),
    title: { en: "Return table images", "zh-CN": "表中图片还原" },
    description: {
      en: "Return images inside table cells.",
      "zh-CN": "返回表格单元格内的图片。",
    },
    isToolParam: true,
  },
  enableImageUnderstanding: {
    type: z.boolean().default(true).optional(),
    title: { en: "Understand images", "zh-CN": "图片理解" },
    description: {
      en: "Generate semantic understanding and structured descriptions of document images.",
      "zh-CN": "对文档内图片进行语义理解和结构化描述。",
    },
    isToolParam: true,
  },
  keepHeaderFooter: {
    type: z.boolean().default(false).optional(),
    title: { en: "Keep headers and footers", "zh-CN": "保留页眉页脚" },
    description: {
      en: "Keep header and footer content in the output.",
      "zh-CN": "开启后保留页眉页脚内容。",
    },
    isToolParam: true,
  },
  enablePageRotate: {
    type: z.boolean().default(false).optional(),
    title: { en: "Page rotation", "zh-CN": "页面方向矫正" },
    description: {
      en: "Turn sideways or upside-down pages upright before parsing. Turn on only when the user asks for it or says pages are not upright. Coordinates still refer to the original page.",
      "zh-CN":
        "解析前先把横置或倒置的页面转正，适合扫描件和拍照文件，仅在用户要求或说明页面方向不对时开启。坐标仍以原页面为准。",
    },
    isToolParam: true,
  },
  // Not for the AI to turn on: the whole result would go into the conversation, several times larger.
  enableWordTracing: {
    type: z.boolean().default(false).optional(),
    title: { en: "Word tracing", "zh-CN": "字符级回溯" },
    description: {
      en: "Add the coordinates of every character (chars) to the JSON. Always returns JSON, several times larger; do not pass that JSON to an AI node.",
      "zh-CN":
        "在 JSON 里返回每个字符的坐标（chars），用于在原文上定位和高亮。开启后总会输出 JSON，且体积增大数倍，请不要把这份 JSON 传给 AI 节点。",
    },
    isToolParam: false,
  },
});

const outputSchema = defineOutputSchema({
  results: {
    type: z
      .array(
        defineOutputSchema({
          markdown: {
            type: z.string().default(""),
            title: { en: "Markdown", "zh-CN": "Markdown 内容" },
            description: {
              en: "Markdown output for this file.",
              "zh-CN": "当前文件的 Markdown 解析结果。",
            },
          },
          json: {
            type: z.record(z.string(), z.any()).default({}),
            title: { en: "JSON content", "zh-CN": "JSON 内容" },
            description: {
              en: "Structured JSON output for this file.",
              "zh-CN": "当前文件的结构化 JSON 解析结果。",
            },
          },
          warning: {
            type: z.string().optional(),
            title: { en: "Warning", "zh-CN": "提示信息" },
            description: {
              en: "What was requested but not done for this file, when present.",
              "zh-CN":
                "当前文件已解析成功，但有请求的功能未生效时的说明（如有）。",
            },
          },
          error: {
            type: z.string().optional(),
            title: { en: "Error", "zh-CN": "错误信息" },
            description: {
              en: "Parsing error for this file, when present.",
              "zh-CN": "当前文件的解析错误（如有）。",
            },
          },
        }),
      )
      .default([]),
    title: { en: "Parsing results", "zh-CN": "解析结果" },
    description: {
      en: "Results in input order, one per file; each includes Markdown and JSON fields.",
      "zh-CN":
        "每个输入文件对应一个结果，按输入顺序返回。每项包含 markdown 和 json 字段。",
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
    const output = await toolCb(parsedInput);
    return OutputType.parseAsync(output);
  },
});

const tool = defineTool({
  manifest: {
    pluginId: "SoMarkDocumentParser",
    name: {
      en: "SoMark Document Parser",
      "zh-CN": "SoMark 文档解析",
    },
    description: {
      en: "Parse PDF, images, Word and PPT into Markdown or JSON, with cross-page merging, image understanding, page rotation and word tracing. Works with the SoMark API, the OXR Free API or a private deployment.",
      "zh-CN":
        "将 PDF、图片、Word、PPT 解析为 Markdown 或 JSON，支持跨页拼接、图片理解、页面方向矫正、字符级回溯等。可选 SoMark API、OXR Free API 和私有化部署。",
    },
    version: "0.3.0",
    versionDescription: {
      en: "Choose the SoMark site from a list; add page rotation and word tracing; keep the original file name",
      "zh-CN":
        "服务站点改为下拉选择；新增页面方向矫正和字符级回溯；修复新版 FastGPT 文件链接被误判为不支持的文件类型。",
    },
    tags: ["tools"],
  },
  handler,
});

export default tool;
