---
title: "Your Agent Passed the Demo. Then It Met Production."
description: "A loan assistant built on Dataverse answered every question in the demo, then failed four ways in week one. None of them were AI problems. The series intro: identity, data, business logic, human approval and operations."
series: ai-agents-dataverse
part: 0
label: "Part 0"
pubDate: 2026-12-02
tags: [AI Agents, Dataverse, Copilot Studio, Dynamics 365, Power Platform]
---

*Part 0 of my new series, AI Agents on Dataverse, Built for Production. Same lending bank as my Real-World and Plugins series, one agent, built step by step.*

> **An agent is just another user of your data. Secure it, validate it and log it like one.**

## Your agent passed the demo. Then it met production.

The demo went perfectly. The lending bank's new loan assistant, built in Copilot Studio on top of Dataverse, answered every question the leadership team asked. "What's the status of loan LN-10421?" "Which applications are waiting for documents?" "Update the follow-up date to Friday." Clean answers, in seconds.

The agent went live for 300 loan officers on a Monday. By Friday, the team had four bug reports:

1. A branch officer in Hyderabad asked for "my pending loans" and got loans from the Pune region too.
2. An officer asked the agent to move a loan to Approved. The agent said "Done." The loan was still in Underwriting.
3. A manager asked for the average income of approved applicants. The agent gave a confident number. 40% of the records it used had no income value at all.
4. Finance asked why the agent's capacity bill for one week was higher than the whole month's budget.

Nobody had changed the model. Nobody had changed the prompt. Every one of these problems came from somewhere else.

## None of these are AI problems

Look at the four reports again. Wrong data visible: that's security. "Done" when nothing happened: that's how the agent writes data and reads errors. A confident answer from empty columns: that's data quality. A runaway bill: that's monitoring and limits.

These are the same things Dynamics 365 teams have always had to get right. Security roles, business units, plugins, data quality, monitoring. What changed is that there is a new caller. The agent reads and writes Dataverse just like a form, a flow or an integration does, but it does so in plain language, for many users, very fast.

That's the idea behind this series: **AI Agents on Dataverse, Built for Production**. We won't spend much time on prompts. We'll spend it on what decides whether an agent survives week one: identity, data, business logic, human approval and operations.

## The one idea: an agent is just another user of your data

If you remember one line from this series, make it this: **an agent is just another user of your data. Secure it, validate it and log it like one.**

Every production question about an agent maps to something you already know from CRM work:

| Layer | The question to ask | What breaks if you skip it | What you already use in Dataverse |
| --- | --- | --- | --- |
| Identity | Whose permissions does the agent use? | Users see data their role never allowed | Security roles, business units, teams, column security |
| Data | Is the data it answers from complete and current? | Confident answers from empty or stale columns | Data quality checks, required columns, views |
| Business logic | Does every change go through the same rules as a form save? | Changes that skip validation, or fail silently | Plugins, Custom APIs, business rules |
| Oversight | Which actions need a person to approve? | The agent does something nobody can undo | Approval flows, status reasons, audit |
| Operations | Can you see what it did, and what it cost? | No way to investigate, surprise bills | Audit logs, Application Insights, capacity reports |

A demo only needs the first column to look right. Production needs all five.

## What actually happened in week one

### 1. The Hyderabad officer saw Pune loans (identity)

**What happened:** The agent's Dataverse action was set up with the maker's connection. The maker was a system administrator. So every officer who asked a question got an answer with admin-level access, whatever their own role allowed.

**The fix:** Run the agent's data actions with the end user's credentials, so Dataverse applies that user's security role and business unit. Then test as a real loan officer, never as the admin who built it.

**Part of the series:** Part 2, identity and security.

### 2. "Done" when the loan never moved (business logic)

**What happened:** A plugin blocks the move to Approved when mandatory documents are missing. It threw an error, exactly as designed. But the agent's action never checked the result, so the agent said "Done."

**The fix:** Give the agent one clear operation, such as a Custom API called ApproveLoan, that returns a result: success, or the reason it failed. Tell the agent to report that reason in plain words. Never let the agent decide success on its own.

**Part of the series:** Part 4, actions through Custom APIs and plugins.

### 3. A confident average from empty data (data quality)

**What happened:** The agent averaged the income column. 40% of approved applications had no income value, so the number came from 60% of the records. The agent didn't mention that.

**The fix:** Profile the data before you ground an agent on it. Make critical columns required. For numbers that drive decisions, give the agent an operation that returns the figure together with how many records were missing.

**Part of the series:** Part 3, grounding on Dataverse data.

### 4. A week's bill bigger than a month's budget (operations)

**What happened:** An autonomous trigger ran the agent on every loan update, including bulk updates from a nightly integration. Each run used capacity. Nobody was watching consumption.

**The fix:** Filter triggers to the changes that matter, set limits, and watch consumption from day one. Treat an agent like any other integration: it needs monitoring and alerts.

**Part of the series:** Part 6, testing, monitoring and cost.

## The lab: one bank, one agent, built step by step

The series uses the same lending bank as my Real-World and Plugins series, in the LoanHub lab environment. If you've read those, you already know the data.

**The data the agent works with:**

- Customers and their KYC details (some columns protected by column security)
- Loan applications, with stages from Draft to Disbursed
- Documents attached to each application
- Branches and regions, set up as business units
- Loan officers, underwriters and managers, each with their own security role

**The agent we'll build, the LoanHub Assistant, will:**

- Answer questions about loans the user is allowed to see
- List applications waiting for documents or approval
- Update simple fields, such as a follow-up date
- Request approval for a stage change, without ever approving anything itself

Each part adds one capability, then breaks it on purpose and shows how to debug it. Same approach as the Plugins and JavaScript series.

## The series map

| Part | Title | What you'll be able to do |
| --- | --- | --- |
| 0 | Your agent passed the demo (this article) | Spot the five layers that decide whether an agent survives production |
| 1 | Designing the agent's job | Decide what the agent may read, change and never touch, before you build anything |
| 2 | Identity and security | Make the agent respect security roles, business units and column security, and prove it |
| 3 | Grounding on Dataverse data | Check data quality first, and make answers say when data is missing |
| 4 | Acting through Custom APIs and plugins | Give the agent clear operations that go through your business rules and return real results |
| 5 | Human in the loop | Route risky actions to an approver, with a clear audit trail |
| 6 | Testing, monitoring and cost | Test with real roles, trace what the agent did, and control consumption |
| 7 | Day-2 operations | Handle the problems that appear after go-live, and keep the agent healthy |

Every part has the same structure as my other series: a real scenario, the build, ways it breaks on purpose, Day-2 problems, using AI, a checklist and interview questions.

## Day-2 problems after go-live

These are the problems teams report most often once a Dataverse agent is live. Each one gets a full walkthrough later in the series.

| What users say | Usual cause | How to handle it |
| --- | --- | --- |
| "It works for the maker, but users get nothing" | Users have no security role in the environment, or haven't consented to the connection | Give users a role, then test with a real user account before go-live |
| "It can't find a record I can open in the app" | The table isn't enabled for Dataverse search, which the agent's knowledge relies on | Enable the table and its columns for search, then wait for indexing |
| "It broke after we deployed to test" | Connection references and environment variables weren't set in the target environment | Set them during import, and add a smoke test to the pipeline |
| "The audit log says the service account changed everything" | Actions run with a shared connection, not the user's | Use end-user authentication, so audit shows who actually asked |
| "It worked yesterday, today it fails" | Someone changed a column or a choice value the action depends on | Treat agent actions like integrations: version them and test after schema changes |
| "Bulk requests fail with errors" | Service protection limits (HTTP 429) when the agent calls Dataverse too often | Batch work in one Custom API call, and retry with back-off |

## Using AI to build agents, and where it gets it wrong

AI tools are genuinely useful when you build an agent. They are also confidently wrong in ways that matter for Dataverse.

**Where AI helps:**

- Drafting agent instructions and topic descriptions, which you then test and tighten
- Generating test questions for each role: "Ask this as a loan officer, then as an underwriter"
- Writing the C# for a Custom API or plugin, which you then review line by line
- Summarising audit and trace logs when you investigate a bad answer

**Where it gets it wrong:**

- It suggests a service account or admin connection "to avoid permission errors". That's exactly the shortcut that caused failure 1.
- It mixes old CRM behaviour with today's Dataverse, such as deprecated SDK calls or old security models.
- It assumes a write succeeded unless you make it check the response.
- It writes test questions that only follow the happy path, so they miss the role and data problems.

**Simple rule:** use AI to write the first draft and the test cases. Never let it decide who the agent runs as, or what it's allowed to change.

## Before your agent goes live: a checklist

- [ ] The agent's data actions run as the end user, not the maker or a service account
- [ ] Tested with at least one real user from each role, not as an admin
- [ ] Every table the agent reads has been profiled for missing values
- [ ] Every change goes through a Custom API or the normal save, so plugins and business rules run
- [ ] Every action returns success or a clear reason, and the agent reports it
- [ ] Risky actions (approvals, deletes, amounts) need a person to approve
- [ ] Audit is on for the tables the agent changes
- [ ] Triggers are filtered, limits are set, and someone watches consumption weekly
- [ ] Connection references and environment variables are set in every environment

## Interview questions

**1. An agent shows a user records they shouldn't see. Where do you look first?**

Who the agent's data action runs as. If it uses the maker's or a service account's connection, Dataverse applies that account's role, not the user's. Switch to end-user authentication and retest as that user.

**2. Why route agent changes through a Custom API instead of letting it update columns directly?**

A Custom API is one named operation with clear inputs, your validation, and a clear result. Plugins and business rules still run, and the agent gets a real success or failure to report.

**3. The agent says an update worked, but the record didn't change. What happened?**

Usually the write failed, for example a plugin blocked it, and nothing checked the response. Make the action return the outcome, and make the agent report it.

**4. How do you stop an agent giving confident answers from bad data?**

Profile the data first, make critical columns required, and for important figures return the count of missing records with the answer.

**5. How would you explain "an agent is just another user" to a business stakeholder?**

The agent should only see and do what the person asking could do themselves. Every change it makes goes through the same rules and leaves the same audit trail as a person using the app.

---

*Next: Part 1, Designing the agent's job. Need 1:1 help with Dynamics 365, Power Platform or interview prep? [topmate.io/karthik.ithakota](https://topmate.io/karthik.ithakota)*
