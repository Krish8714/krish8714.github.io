---
title: "The Console App Nobody Talks About: Updating 200,000 Records in Dataverse"
description: "ExecuteMultiple, ExecuteTransaction or UpdateMultiple? How many calls to run at once? A C# console app for bulk updates in Dataverse that finds the exact rows that failed, tested in a lab with two bad rows in a batch of 50."
series: dynamics-365-real-world
part: 7
label: "Part 6"
pubDate: 2026-12-30
cover: /covers/rw-part6.png
tags: [Dataverse, C#, Console App, Bulk Updates, Data Migration, Dynamics 365]
linkedin: "https://www.linkedin.com/pulse/dynamics-365-production-3-console-app-nobody-talks-karthik-ithakota-pqgnf/"
---

*Part 6 of my Dynamics 365 Real-World Series, and edition #3 of my LinkedIn newsletter, Dynamics 365 in Production.*

You have 200,000 account records to update. The business wants new credit limits in Dataverse before the month closes.

You could build a flow. You could build a Durable Function. But this job runs once, and someone needs to watch it, check the failures and rerun them. A plain C# console app fits that well.

A reader, Ankit Saini, asked me to cover this, along with ExecuteMultiple, ExecuteTransaction and Parallel.ForEach. They all come down to two decisions:

1. **What goes in each call?** This is batching.
2. **How many calls run at once?** This is parallelism.

## Why not update one record at a time?

Say one update takes 200 milliseconds, including the network trip. In a simple loop, 200,000 updates take about 11 hours. Most of that time, your app is only waiting for a reply.

Batching reduces the number of trips. Parallelism makes many trips at the same time.

## Decision 1: What goes in each call?

| Message | If one record fails | Use it when |
| --- | --- | --- |
| **ExecuteMultiple** | The others can still save, if ContinueOnError is true | Operations are mixed, or one bad row must not stop the rest |
| **ExecuteTransaction** | Everything rolls back | The records only make sense together, such as a loan and its repayment schedule |
| **CreateMultiple / UpdateMultiple** | On a standard table, the whole batch rolls back | You are loading many rows into one table and expect them to succeed |

ExecuteMultiple and ExecuteTransaction take up to 1,000 requests in a call. That is a limit, not a target.

Two things people miss about UpdateMultiple:

- **Not every standard table supports it.** Check your table first.
- **Duplicates are ignored without an error.** If the same record is in the batch twice, only the first one is used. Remove duplicates before you send.

## Decision 2: How many calls run at once?

- **Ask Dataverse for the number.** RecommendedDegreesOfParallelism gives you a value for your environment. Don't guess one.
- **Turn off the affinity cookie.** By default, your calls prefer one server. Service protection limits apply per server, so spreading the calls helps with both speed and 429s.
- **Pick the right loop for your .NET version.** On .NET Framework with CrmServiceClient, use Parallel.ForEach and give each thread its own Clone(). On modern .NET with ServiceClient, use Parallel.ForEachAsync with the async methods.

## The code

**What this code does:** it reads updates.csv, removes duplicates and splits the rows into batches of 100. The batches run in parallel, using the number Dataverse recommends. Each batch tries the fast bulk update first. If that fails, it goes again with ExecuteMultiple, so the good rows still save. Only the failed rows are written to failed.csv.

```csharp
using System.Collections.Concurrent;
using Microsoft.PowerPlatform.Dataverse.Client;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Messages;

const int BatchSize = 100; // Start small and raise it only after measuring

var connectionString = Environment.GetEnvironmentVariable("DATAVERSE_CONN")
    ?? throw new InvalidOperationException("Set DATAVERSE_CONN first.");

using var client = new ServiceClient(connectionString)
{
    EnableAffinityCookie = false // Spread requests across the servers
};

if (!client.IsReady)
    throw new InvalidOperationException($"Connection failed: {client.LastError}");

List<Entity> records = LoadRecords("updates.csv");
var failed = new ConcurrentBag<(Guid Id, string Error)>();

var options = new ParallelOptions
{
    MaxDegreeOfParallelism = Math.Max(1, client.RecommendedDegreesOfParallelism)
};

await Parallel.ForEachAsync(records.Chunk(BatchSize), options, async (batch, token) =>
{
    try
    {
        // Fast path: one bulk update for the whole batch
        await client.ExecuteAsync(new UpdateMultipleRequest
        {
            Targets = new EntityCollection(batch) { EntityName = batch[0].LogicalName }
        }, token);
    }
    catch (Exception)
    {
        // The batch failed, so retry it row by row to find the bad rows
        await UpdateOneByOneAsync(batch, token);
    }
});

File.WriteAllLines("failed.csv",
    failed.Select(f => $"{f.Id},\"{f.Error.Replace("\"", "\"\"")}\""));

Console.WriteLine($"Total: {records.Count}, failed: {failed.Count}");

async Task UpdateOneByOneAsync(Entity[] batch, CancellationToken token)
{
    var requests = new OrganizationRequestCollection();
    foreach (var record in batch)
        requests.Add(new UpdateRequest { Target = record });

    try
    {
        var response = (ExecuteMultipleResponse)await client.ExecuteAsync(new ExecuteMultipleRequest
        {
            Requests = requests,
            Settings = new ExecuteMultipleSettings
            {
                ContinueOnError = true,  // Save the good rows
                ReturnResponses = false  // Return only the failures
            }
        }, token);

        foreach (var item in response.Responses.Where(r => r.Fault != null))
            failed.Add((batch[item.RequestIndex].Id, item.Fault.Message));
    }
    catch (Exception ex)
    {
        // The whole call failed (timeout, network). Log every row for the rerun.
        foreach (var record in batch)
            failed.Add((record.Id, ex.Message));
    }
}

// updates.csv has a header row, then: accountid,creditlimit
static List<Entity> LoadRecords(string path) =>
    File.ReadLines(path).Skip(1)
        .Select(line => line.Split(','))
        .Select(c => new Entity("account", Guid.Parse(c[0]))
        {
            ["creditlimit"] = new Money(decimal.Parse(c[1],
                System.Globalization.CultureInfo.InvariantCulture))
        })
        .DistinctBy(e => e.Id)
        .ToList();
```

Two details matter here:

- **RequestIndex** tells you which record failed. Don't use the position in the response list. When only failures come back, position 0 is the first failure, not the first record.
- **The second catch** handles a call that fails completely, such as a timeout. Without it, one network problem stops the run and you lose the list of failures.

Sending the same update twice is safe here, because it sets the same value again. Creates are different. A retry after a timeout can create duplicates, so use UpsertMultiple with an alternate key for those.

## Tested in my lab

I tried the same steps on 50 accounts in my Dataverse lab, through the Web API. Every account started with a credit limit of ₹1,000. I sent ₹5,000 for all of them, but put a bad value in rows 17 and 33.

**Step 1: the bulk update.** It failed, and nothing was saved. All 50 accounts still show ₹1,000:

![Account list in the LoanHub app after the failed bulk update: 50 rows, credit limits still 1,000 rupees](/images/rw-part6-after-bulk-update.png)

**Step 2: the same batch, row by row.** 48 accounts moved to ₹5,000. Only 17 and 33 stayed behind, and the response told me exactly which two failed:

![Account list after the row-by-row retry: accounts 17 and 33 still at 1,000 rupees, the rest at 5,000](/images/rw-part6-after-row-by-row.png)

## When something goes wrong

After the last edition, Timir Das made a good point: 429s hurt more than 401 or 403, and people rarely design for them. (That edition was about [401 vs 403](/posts/azure-functions-dynamics-365/07-token-valid-401-403/).)

**You start seeing 429s.** ServiceClient waits and retries for you, so the run gets slower instead of failing. Don't add your own retry loop on top. Big batches use up execution time, and many threads use up concurrent requests, so reduce one of them and measure again.

**The run is slow with no 429s.** Look at the plugins and flows on the table. Your update triggers them for every record. Agree with the business which ones must run. Also send only the columns that change.

**The same rows fail every time.** That is a data problem, not a speed problem. Fix the rows in failed.csv and rerun only those.

## Using AI for this

AI is useful before and after the run:

- **Before:** give it your column list and ask what could fail, such as missing lookups, wrong option values or text that is too long.
- **After:** give it the error messages from failed.csv, without customer data, and ask it to group them by cause. A thousand failures often come from only a few reasons.

Don't let it choose your batch size. Only a test in your own environment can tell you that.

## Console app, Function or flow?

- **Console app:** one-time migrations, backfills and bulk fixes that a person watches.
- **Azure Functions:** work that repeats, runs on a schedule or reacts to events. For long jobs, use Durable Functions.
- **Power Automate:** smaller, event-driven steps that your team wants to maintain without code.

## Before you run it in production

1. Test in a sandbox with a copy of real data.
2. Start with a batch size of 100, or 10 if the table has heavy plugins.
3. Run 1,000 records and check them in the app.
4. Increase the batch size or the threads, but never both together.
5. Save the old values first, so you can go back.

I go deeper into batching, 429s and the three service protection limits in my book, Dataverse + Azure: The Integration Handbook. You can get it on [Topmate](https://topmate.io/karthik.ithakota/2490645) or [Leanpub](https://leanpub.com/dataverse-azure-integration-handbook).

What do you still use console apps for?
