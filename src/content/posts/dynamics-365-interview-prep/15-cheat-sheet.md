---
title: "The Dynamics 365 Interview Prep Cheat Sheet: 22 Pages, Dataverse to CI/CD"
description: "My handwritten interview notes, turned into a 22-page cheat sheet in the order you learn Dynamics CRM: Dataverse, security, Power Automate, JavaScript, C#, querying, the Web API, plugins, integration and CI/CD. Plus 12 questions to test yourself."
series: dynamics-365-interview-prep
part: 15
label: "Bonus · Cheat sheet"
pubDate: 2026-12-15
cover: /covers/ip-cheatsheet.png
tags: [Interview Preparation, Cheat Sheet, Dynamics 365, Dataverse, Plugins, Power Automate]
linkedin: https://www.linkedin.com/feed/update/urn:li:ugcPost:7538558012706349056
---

*A bonus for Dynamics 365 Interview Prep: From Basics to Architect. I've worked with Dynamics CRM for 8.5 years, and before every interview I still go back to one notebook. This is that notebook, cleaned up and brought up to date.*

**Free preview (PDF, 6 pages):** [Dynamics 365 Interview Prep Cheat Sheet, preview](/downloads/d365-interview-prep-cheat-sheet.pdf)

**Full cheat sheet (all 22 pages + 12 interview questions, plus bonus pages on PCF and on environment variables and connection references):** [₹49 on Topmate](https://topmate.io/karthik.ithakota/2460840)

**Want every answer, not just the notes?** The [Dynamics 365 Interview Question Bank](https://topmate.io/karthik.ithakota/2464169) has 286 questions with model answers, follow-ups and traps, from fundamentals to architect level: ₹249 on Topmate.

## What's inside

The pages follow the order you'd learn Dynamics CRM, so you can read it front to back the week before an interview.

| Pages | Topic |
|---|---|
| 1 | Dataverse basics: the 4 layers, Power Platform, relationships, solutions |
| 2 | Calculated and rollup fields, with the rollup state codes |
| 3 | Security model: four layers, access levels, the 8 privileges, hierarchy security |
| 4 | Processes and workflows: BPF limits, workflow steps, scope |
| 5–6 | Power Automate: flow types, the Dataverse trigger, error handling, limits, which tool when |
| 7–9 | Business rules and JavaScript: the Client API, lookups, registering scripts, debugging |
| 10–12 | The C# you need for plugins: types, null-safe reads, LINQ, exceptions, the rules interviewers test |
| 13–14 | SDK basics and querying: QueryExpression vs QueryByAttribute vs FetchXML |
| 15–16 | The Web API: CRUD by HTTP verb, query options, getting a token, batches, error codes and limits |
| 17–19 | Plugins: the execution pipeline, images, context, configuration, registering and debugging |
| 20 | Custom workflow activities and impersonation |
| 21 | Integration: Azure Functions patterns, SSIS, Azure Data Factory |
| 22 | CI/CD for Power Platform solutions with Azure DevOps |

## Notes that changed since I first wrote them

Some of my handwritten notes were written for an older platform. The cheat sheet reflects how things work today:

- **Dialogs are gone.** Use canvas apps or custom pages instead.
- **Power Automate** is the default for new background automation. Real-time workflows are still supported, but don't start new classic workflows.
- **Custom APIs** have replaced Actions for new work.
- **Xrm.Page is deprecated.** Use `formContext`, passed in through the execution context.
- **Impersonation** inside plugins is `factory.CreateOrganizationService(userId)`, not the old proxy's `CallerId`.

Every limit on the sheet (plugin timeout, rollup schedule, Power Automate pagination, service protection limits, BPF limits) was checked against Microsoft's documentation in December 2026.

## Test yourself: 12 questions interviewers ask

The full cheat sheet lists these on its last page, with the page that holds each answer.

1. Which plugin stage lets you change a value without an extra Update call? *(p.17)*
2. Why is there no pre-image on Create? *(p.17)*
3. To link a note to an opportunity, who needs Append and who needs Append To? *(p.3)*
4. When does a rollup column update, and how do you force it? *(p.2)*
5. Real-time workflow, Power Automate or plugin: how do you choose? *(p.6)*
6. How do you stop a form save from JavaScript? *(p.8)*
7. Why must a plugin never keep request data in class fields? *(p.12)*
8. QueryExpression or FetchXML: when does FetchXML win? *(p.14)*
9. The Web API returns 429. What happened, and what do you do? *(p.16)*
10. Secure vs unsecure config: which one moves with the solution? *(p.18)*
11. How do you debug a plugin that fails only in production? *(p.19)*
12. What does your build pipeline export, and what does release import? *(p.22)*

## Want the deep version?

Each page has a full article behind it in my series: [Dataverse Plugins, Built for Production](/series/dataverse-plugins/), [Azure Functions with Dynamics 365](/series/azure-functions-dynamics-365/), [Dynamics 365 JavaScript](/series/dynamics-365-javascript/) and the rest of [Interview Prep](/series/dynamics-365-interview-prep/). If you want to practise out loud, I also run [1:1 mock interviews](/mentoring/).
