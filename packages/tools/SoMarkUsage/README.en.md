# SoMark Usage

Shows the remaining pages of a SoMark account and the pages each project used. The query consumes no pages. To parse documents, use the "SoMark Document Parser" tool.

## Secrets

| Field | Description |
| --- | --- |
| Base URL | Required. Mainland China: `https://somark.cn/api/v1`. Outside Mainland China (including Taiwan, China; Hong Kong, China; Macau, China; and overseas): `https://somark.ai/api/v1`. Self-hosted: your local address. |
| API Key | Required. The account that owns this key is shown. |

> Everyone who can run this tool sees the balance and all project names of that account. Keep this in mind before setting a system key for all users.

## Inputs

| Input | Description |
| --- | --- |
| Project ID | Optional, such as `prj_60`. Counts only the used pages of this project. Leave blank to list every project. |
| Start date | Optional, `YYYY-MM-DD`. Leave blank to count all history. |
| End date | Optional, `YYYY-MM-DD`. Leave blank to count through today. |

The project ID and the dates affect used pages only. Remaining pages are always those of the whole account.

## Outputs

| Field | Type | Description |
| --- | --- | --- |
| `remainingPaidPages` | number | Paid pages remaining |
| `remainingFreePagesToday` | number | Free pages remaining today |
| `remainingFreePagesThisMonth` | number | Free pages remaining this month |
| `totalPages` | number | Pages used in total. Counts successful parses, free pages included. |
| `projects` | object array | One item per project: `projectId`, `projectName`, `totalPages`. Pages of deleted or unassigned projects come as one item with a blank ID and name. |
