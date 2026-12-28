# SoMark Usage

Shows the remaining pages of a SoMark account and the pages each project used. The query consumes no pages. To parse documents, use the "SoMark Document Parser" tool.

## Quick start

1. Add the tool "SoMark Usage", open its activation dialog, choose the **SoMark site** and enter the API key. The site is all you choose; no service address is needed.
2. All inputs can stay blank. Run the tool to see the usage of the whole account.
3. Reference the outputs you need in the nodes that follow, such as the paid pages remaining.

## Activation

**SoMark site** is a list. Choose by how you use SoMark; the names are shown in Chinese:

- **国内站**: a SoMark account in Mainland China (somark.cn).
- **国外站**: a SoMark account outside Mainland China (somark.ai).
- **私有化部署** (private deployment): SoMark deployed by your company. Also enter the **Private deployment address**, such as `https://your-domain.com/api/v1`; leave it blank for the other sites.

All three need an API key. Note:

- The account that owns the API key is shown. Enter the same key as in "SoMark Document Parser"; the two tools are activated separately.
- The OXR Free API has no account, so there is no usage to check.

> Everyone who can run this tool sees the balance and all project names of that account. Keep this in mind before setting a system key for all users.

### The dialog has a service address but no SoMark site

The node uses a version before 0.2.0. FastGPT keeps each node in a workflow at the version it was added with, so after a plugin update you switch it yourself:

1. Click the version number at the top right of the node, marked as not the latest, and choose 0.2.0 or later.
2. Open the activation dialog and choose the SoMark site. The API key is kept.

## Inputs

- **Project ID**: Optional, such as `prj_60`. Counts only the used pages of this project. Leave blank to list every project.
- **Start date**: Optional, `YYYY-MM-DD`. Leave blank to count all history.
- **End date**: Optional, `YYYY-MM-DD`. Leave blank to count through today.

The project ID and the dates affect used pages only. Remaining pages are always those of the whole account.

## Outputs

- `remainingPaidPages` (number): Paid pages remaining
- `remainingFreePagesToday` (number): Free pages remaining today
- `remainingFreePagesThisMonth` (number): Free pages remaining this month
- `totalPages` (number): Pages used in total. Counts successful parses, free pages included.
- `projects` (object array): One item per project: `projectId`, `projectName`, `totalPages`. Pages of deleted or unassigned projects come as one item with a blank ID and name.
