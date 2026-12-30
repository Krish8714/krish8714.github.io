---
title: "A Green Power Automate Run Doesn't Mean the Job Finished"
description: "A 202 Accepted with no Location header, a green run in 2 seconds, and a loan with no credit result. What I tested in my lab, and how to track asynchronous calls in Power Automate and Dataverse."
series: dynamics-365-real-world
part: 8
label: "Part 7"
pubDate: 2027-01-02T02:00:00Z
cover: /covers/rw-part7.png
tags: [Power Automate, Dataverse, HTTP 202, Integration, Async, Dynamics 365]
---

*Part 7 of my Dynamics 365 Real-World Series.*

A loan officer saves a new application. A cloud flow asks the credit bureau for a check. The run history shows **Succeeded** in 2 seconds.

Hours later, underwriting asks: "Where is the credit result?" There isn't one. There is no failed run either.

## What 202 really means

The bureau replied **202 Accepted**. That means "I have your request". It doesn't mean "I have finished".

| Code | In plain words |
|---|---|
| 200 | Done, here is your answer |
| 202 | Received, I'll work on it |

## The part most people miss

Power Automate's HTTP action has a setting called **Asynchronous pattern**, and it is on by default. When a 202 reply includes a **Location** header, the action follows that address and waits for the final answer.

Many APIs send a 202 **without** a Location header. Then the action has no address to follow. So what does it do?

## I tested it

I built two identical flows in my LoanHub lab. Each one starts when a loan is added, calls a public test endpoint that always replies 202 with no Location header, and then marks the loan as pending. The only difference was the setting.

| Asynchronous pattern | Reply | Location header | Run status | Duration |
|---|---|---|---|---|
| On | 202 | None | Succeeded | 2 seconds |
| Off | 202 | None | Succeeded | 1 second |

Both runs were green. Both loans were left without a result, and nothing in the run history warned me.

![The 202 reply with no Location header](/images/rw-part7-raw-202.png)

![Both loans still pending, with no result](/images/rw-part7-loans-pending.png)

The endpoint was a stand-in for a bureau that accepts a request and never comes back. It has no real credit check behind it.

## How to investigate

When someone says "the flow is green but the data is missing":

1. Open the run and look at the HTTP action's **raw outputs**. Is the status 200 or 202?
2. If it is 202, look for a **Location** header.
3. Check the **Asynchronous pattern** setting. If it is off, the action won't wait even when the header is there.
4. Search the other system's logs with your **correlation ID**, not the flow run ID.
5. List the loans that are still pending after the agreed time.

## The fix

**1. Save proof of the request.** Send a correlation ID with the call, and save it on the loan. If the API returns its own ID, save that one too.

**2. Be honest about the status.** Set the loan to **Pending sync**. Leave the result empty until the bureau really answers.

**3. Block the next stage.** Make **Bureau result** a required field in the business process flow stage before underwriting. Don't use the sync status for this: "Pending sync" is a value, so the stage would let the loan through.

If other systems also update loans, add a server-side check in a plugin. Let a loan through only when the sync is **Completed** and a result exists. A **Failed** check goes to manual review.

**4. Go and get the answer.** Either check the bureau's status address on a schedule, or let the bureau call you back.

**5. Look for the stuck ones.** Once a day, find loans that have been pending for too long, and mark them **Reconciliation needed**.

## Polling or callback?

| | Polling | Callback |
|---|---|---|
| Good for | Simple setups, no public endpoint | Fast answers, high volume |
| Watch out for | Delay and extra calls | Checking who is calling, duplicates, wrong order |

Even with callbacks, keep the daily check. Callbacks get lost too.

## Day-2 problems

**The callback arrives before the loan is saved as pending.** The bureau can be faster than your flow. Save the correlation ID on the loan *before* you make the call, and never let a late "Pending" overwrite a "Completed".

**The flow triggers itself.** If it starts on "added or modified" and also updates the loan, it can call the bureau again. Start it only on "added", or choose Select columns.

**Someone resubmits the run.** That sends a second credit check. Look up the correlation ID with the bureau first.

**The status address returns 404.** The job may have expired, or it may never have been created. Treat it as "unknown" and send it to a person.

## Using AI

AI is good at finding the gaps in this kind of design. Try:

> "Here is my flow, and a sanitised 202 response with its headers. List every way this can end green without finishing, and what I need to store to detect each one."

It is also good at writing test cases: a lost callback, a duplicate callback, a timeout, a 404.

Don't trust it on how the connector behaves. The documentation left me unsure what happens when the Location header is missing, and an AI would have to guess. A 10-minute lab gave the real answer.

Remove customer data, addresses and keys before you paste anything.

## Try it yourself

1. Add four columns to your loan table: correlation ID, sync status, last checked and result.
2. Build a flow that starts when a loan is added.
3. Add an HTTP action that calls a test endpoint which returns 202.
4. Update the loan with the correlation ID and **Pending sync**.
5. Add a loan. Look at the run history, then at the loan.

## Remember

- A green run proves that the request was delivered.
- It doesn't prove that the job finished.
- Every 202 needs an ID, an honest status, a gate and a daily check.
