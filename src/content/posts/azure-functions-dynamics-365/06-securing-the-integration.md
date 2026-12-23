---
title: "Securing the Integration: Managed Identity, Key Vault and No Secrets"
description: "The bank's security team asked one question: where are the secrets, and who can see them? Our Azure Function held four, in plain text. Part 6 removes them: managed identity to Dataverse, Service Bus without a connection string, Key Vault references, and a Send-only key for Dataverse."
series: azure-functions-dynamics-365
part: 6
pubDate: 2026-12-03
cover: /covers/azure-part6.png
tags: [Azure Functions, Dataverse, Dynamics 365, Security, Managed Identity, Key Vault]
linkedin: "https://www.linkedin.com/pulse/azure-functions-dynamics-365-securing-integration-managed-ithakota-tbtof/"
---

*Part 6 of "Azure Functions with Dynamics 365", and the last of the outbound parts.*

> **The safest secret is the one that doesn't exist.**

## The audit finding

LoanHub's integration works. When a loan application is created, Dataverse sends an event to Azure Service Bus. An Azure Function picks it up, calls the credit bureau, and writes the credit score back to the loan in Dataverse. It retries what should be retried, and parks what can't be fixed in a dead-letter queue.

Then the bank's security team ran an audit and asked one simple question: **"Where are the secrets, and who can see them?"**

The honest answer was uncomfortable. The Function App's settings held four secrets in plain text:

1. A **client secret** for the app registration the Function uses to log in to Dataverse
2. A **Service Bus connection string** with full Manage rights
3. The **credit bureau's API key**
4. A **function key**, copied into the Dataverse webhook registration

Anyone with Contributor access to the Function App could read all four in the Azure portal. Two of them expired every year, and nobody knew exactly where each one was used. The client secret had already expired once, at 2 AM, and stopped every loan from getting a credit score.

By the end of this part, two of those four secrets are gone completely, the bureau key is locked in Key Vault where only the Function can read it, and the one secret Dataverse still needs is cut down to the smallest rights possible.

## The target design

Here's what happens to each secret:

| Secret today | What replaces it | Secret left? |
| --- | --- | --- |
| Client secret for logging in to Dataverse | The Function's **managed identity**, added to Dataverse as an application user | **None** |
| Service Bus connection string (Manage rights) | An **identity-based connection**: the Function's identity gets only the Data Receiver role on one queue | **None** in the Function |
| Credit bureau API key | Stored in **Key Vault**, read through a Key Vault reference by the Function's identity only | Yes, but locked away and readable only by the Function |
| Function key in the Dataverse webhook | Moved to a request header, one key per function, with a rotation plan. Or the path moves to Service Bus | Yes, scoped and rotated |

**What a managed identity is, in plain words:** Azure gives your Function App its own identity, like a user account that belongs to the app. There is no password. Azure creates and rotates its credentials in the background, and nobody, including you, ever sees them. You then grant that identity exactly the access it needs.

One thing doesn't change: **Dataverse itself** still needs a way to send events to Service Bus. For that, it uses a Shared Access Signature (SAS) key. You can't remove it, but you can make it nearly useless to an attacker: Send-only, on one queue. Hands-on 4 covers that.

## Hands-on 1: The Function logs in to Dataverse with no secret

### Step 1: Turn on the managed identity

In the Azure portal, open the Function App, go to **Identity**, set **System assigned** to **On**, and save. Azure creates the identity and shows its Object (principal) ID.

### Step 2: Find the identity's Application ID

Dataverse needs the **Application (client) ID**, not the Object ID. In Microsoft Entra ID, open **Enterprise applications**, change the filter to **Managed Identities**, and search for your Function App's name. Copy its Application ID.

### Step 3: Make it an application user in Dataverse

In the Power Platform admin center, open your environment, then **Settings > Users + permissions > Application users > New app user**. Add the app by the Application ID from Step 2, pick the business unit, and assign a security role.

**Don't give it System Administrator.** Create a role for this one job, such as "LH Integration – Credit Score", with only:

- **Read** on Loan Application, to fetch the applicant details
- **Write** on Loan Application, to save the credit score

Nothing else. If the Function is ever compromised, the attacker can touch one table, not the whole bank.

### Step 4: Change the connection code

Add the **Azure.Identity** and **Microsoft.PowerPlatform.Dataverse.Client** NuGet packages, then create the `ServiceClient` with a token provider instead of a client secret:

```csharp
using Azure.Core;
using Azure.Identity;
using Microsoft.PowerPlatform.Dataverse.Client;

var credential = new DefaultAzureCredential();
var dataverseUrl = new Uri(Environment.GetEnvironmentVariable("DataverseUrl")!);

var service = new ServiceClient(
    dataverseUrl,
    async (string instanceUri) =>
    {
        var scope = $"{new Uri(instanceUri).GetLeftPart(UriPartial.Authority)}/.default";
        var token = await credential.GetTokenAsync(
            new TokenRequestContext(new[] { scope }), default);
        return token.Token;
    },
    useUniqueInstance: true);
```

Register it once as a singleton in `Program.cs`, so the Function doesn't create a new connection for every message.

**How it works:** `DefaultAzureCredential` tries several ways to get a token. In Azure it uses the Function's managed identity. On your laptop it uses your own Azure login from Visual Studio or the Azure CLI, so your own account needs access to the dev environment.

### Step 5: Remove the old secret

Delete the `ClientId` and `ClientSecret` app settings, then delete the client secret from the old app registration. Once nothing else uses that app registration, remove its Dataverse application user too. A secret you forget to delete is still a secret.

## Hands-on 2: Service Bus without a connection string

The Function's trigger currently reads a setting called `ServiceBusConnection`, which holds a connection string with **Manage** rights. With it, anyone could read, delete or redirect every message. The Function only ever needs to **receive** from one queue.

### Step 1: Give the identity one role, on one queue

Open the Service Bus namespace, then the `loan-events` queue (not the whole namespace), and go to **Access control (IAM) > Add role assignment**. Choose **Azure Service Bus Data Receiver** and assign it to the Function App's managed identity.

If the Function also sends messages, for example to replay dead letters, add **Azure Service Bus Data Sender** on that queue too. Role changes can take a few minutes to apply.

### Step 2: Swap the setting

The trigger code doesn't change:

```csharp
[Function("ProcessLoanEvent")]
public async Task Run(
    [ServiceBusTrigger("loan-events", Connection = "ServiceBusConnection")]
    ServiceBusReceivedMessage message,
    ServiceBusMessageActions actions)
```

Only the app settings change. Delete `ServiceBusConnection` and add one setting with a double underscore in its name:

| Name | Value |
| --- | --- |
| `ServiceBusConnection__fullyQualifiedNamespace` | `loanhub-sb.servicebus.windows.net` |

The Functions runtime sees the `__fullyQualifiedNamespace` suffix, finds no connection string, and logs in with the managed identity instead. This needs version 5 or later of the Service Bus extension.

For local testing, put the same setting in `local.settings.json`, and give your own account the Data Receiver role on the dev queue.

### Step 3: Retire the old key

In the namespace's **Shared access policies**, regenerate the key behind the old connection string. Anything still using it, like an old test tool or a copy in someone's notes, stops working right away. That's the point.

**Careful:** if your Dataverse service endpoint uses the same policy (often `RootManageSharedAccessKey`), regenerating it also stops Dataverse sending events. Do Hands-on 4 first, so Dataverse has its own Send-only policy, then regenerate the old key.

## Hands-on 3: Key Vault for the secret that has to stay

The credit bureau gives LoanHub an API key. You can't replace it with a managed identity, because the bureau isn't in your Azure tenant. So it moves to Key Vault, and the Function reads it there.

### Step 1: Put the key in Key Vault

Create a Key Vault (or use the team's existing one) with **Azure role-based access control** as its permission model. Add a secret called `CreditBureauApiKey`.

### Step 2: Let only the Function read it

On the Key Vault, go to **Access control (IAM)** and give the Function App's managed identity the **Key Vault Secrets User** role. That role can read secrets, nothing more. Developers don't need it in production.

### Step 3: Point the app setting at the vault

Change the value of the `CreditBureauApiKey` app setting from the real key to a Key Vault reference:

```text
@Microsoft.KeyVault(SecretUri=https://loanhub-kv.vault.azure.net/secrets/CreditBureauApiKey/)
```

Your code doesn't change at all. It still reads `Environment.GetEnvironmentVariable("CreditBureauApiKey")`, and the platform fills in the real value from the vault.

### Step 4: Check it resolved

Open the Function App's **Environment variables** page. The setting should show a green tick with **Key vault Reference**. A red cross means the Function can't read it; the Day-2 section lists the usual causes.

Leaving the version out of the URL, as above, means the Function picks up the newest version after you rotate the key. The platform refreshes references periodically, and a restart picks up the new value straight away.

## Hands-on 4: Lock the doors into Azure

The Function no longer holds secrets. Now make sure the ways **into** Azure are as narrow as possible.

### Door 1: Dataverse to Service Bus (a Send-only key)

Dataverse sends events to Service Bus with a SAS key. Give it the weakest key that still works:

1. On the `loan-events` **queue** (not the namespace), add a shared access policy called `dataverse-send`, with **Send** ticked and nothing else.
2. In the Plugin Registration Tool, edit the Service Bus endpoint to use this policy's name and key.
3. Test by creating a loan application, and check the message arrives.

If this key ever leaks, the attacker can only drop messages into one queue. They can't read loan data or delete anything.

**Rotating it without downtime:** each policy has a primary and a secondary key. Switch the endpoint to the secondary key, regenerate the primary, then switch back next time. Put the rotation date in your team calendar; don't wait for an audit to remind you.

### Door 2: The webhook (if you still use one)

Some teams keep a webhook for on-demand calls, like a "Refresh credit score" button. Dataverse webhooks authenticate with a key, so:

- **Send the key in a header,** not in the URL. Register the webhook with the HttpHeader option and the `x-functions-key` header. URLs end up in logs; headers usually don't.
- **Use a named function key** called something like `dataverse`, only on that one function. Never use the host or master key.
- **Rotate with two keys:** add a new named key, update the webhook registration, test, then delete the old key.

If you can move the call to Service Bus instead, this door closes completely.

### Door 3: The network

- **A Function triggered only by Service Bus doesn't need any inbound traffic.** It pulls messages from the queue. You can block public HTTP access to it with **Access restrictions**, and the trigger keeps working.
- **A Function that receives webhooks must accept calls from Dataverse.** Azure publishes service tags for Microsoft services, which you can use in access restrictions. Check Microsoft's current documentation for the right tag before relying on it, because these change.

### Door 4: Your own logs

Security also means not leaking data by accident. Never log tokens, keys, or personal data like PAN numbers or income. Log the loan ID and the outcome, which is enough to investigate any failure.

## Common mistakes

- **Giving the identity System Administrator** "just to get it working". Build the small role from the start; widening it later is easy, narrowing it later never happens.
- **Assigning Azure roles too broadly,** on the subscription or the whole namespace. Assign them on the one queue and the one vault.
- **Using the Object ID in Dataverse.** The application user needs the Application (client) ID.
- **Deleting the old secret first.** Switch to the identity, test, and only then delete. Otherwise you get the 2 AM outage this part is meant to prevent.

## Day-2 problems

| What happens | Usual cause | How to handle it |
| --- | --- | --- |
| Key Vault reference shows a red cross | The identity lacks Key Vault Secrets User, the vault uses the old access-policy model, the vault firewall blocks the Function, or the secret URI has a typo | Check each in that order. The error detail on the Environment variables page usually names the cause |
| Dataverse returns 401, or "user is not a member of the organization" | No application user for this identity in **this** environment, or it has no security role | Add the application user in each environment (dev, test, prod) and assign the role |
| Service Bus trigger stops after the switch | Role not applied yet, assigned on the wrong queue, a single underscore in the setting name, or an older extension version | Wait a few minutes, then check the role scope, the setting name and the extension version |
| Works in production, fails in a deployment slot | Each slot has its **own** system-assigned identity | Give the slot's identity the same roles and its own Dataverse application user, or use one user-assigned identity for both |
| Everything broke after the Function App was recreated | A new app means a new system-assigned identity, so every role and the app user point at the old one | For apps that get rebuilt, use a user-assigned identity, which survives the app being deleted |
| Dataverse stopped sending events after a key rotation | The service endpoint still has the old SAS key | Update the endpoint with the new key, and rotate primary and secondary keys in turn |
| Works on your laptop, fails in Azure (or the other way round) | Locally, `DefaultAzureCredential` uses **your** login; in Azure it uses the Function's identity. One of them is missing access | Give both the access they need, and check which identity the error names |

## Using AI with this part

**Where AI helps:**

- Writing the `ServiceClient` token code and the `Program.cs` registration
- Listing which Azure role each resource needs, which you then check against Microsoft Learn
- Writing a rotation runbook: which key, where it's used, the steps, and who to tell
- Reviewing your app settings export for anything that still looks like a secret

**Where it gets it wrong:**

- It suggests **Owner or Contributor** roles because they "always work". They work because they allow everything. Ask for the smallest role by name.
- It often writes code with a **client secret** out of habit, because older examples used one. Check that no secret appears anywhere in the result.
- It mixes up **access policies and RBAC** for Key Vault, and suggests settings from the model you aren't using.
- It forgets that **Dataverse permissions are separate from Azure permissions.** An Azure role never gives access to Dataverse data; the application user and security role do.

**Simple rule:** let AI draft the code and the checklist, but you choose every permission yourself.

## Interview questions

**1. How does an Azure Function connect to Dataverse without a client secret?**

With a managed identity. Turn it on for the Function App, add its Application ID to Dataverse as an application user with a small security role, and create the `ServiceClient` with a token provider that uses `DefaultAzureCredential`.

**2. What's the difference between a system-assigned and a user-assigned managed identity?**

A system-assigned identity belongs to one app and is deleted with it, and each deployment slot gets its own. A user-assigned identity is a separate resource you can attach to several apps, and it survives if the app is recreated.

**3. Why can't Dataverse use a managed identity to send events to Service Bus in this design?**

The service endpoint authenticates with a SAS key. You can't remove it, so you limit it: a Send-only policy on one queue, rotated with the primary and secondary keys.

**4. An API key from a third party can't be replaced with an identity. Where does it go?**

Into Key Vault. The Function's identity gets only the Key Vault Secrets User role, and the app setting holds a Key Vault reference instead of the key. The code doesn't change.

**5. Does giving the Function's identity an Azure role give it access to Dataverse data?**

No. Azure roles control Azure resources. Access to Dataverse data comes only from the Dataverse application user and its security role. They're two separate permission systems.

## Checklist

- [ ] Managed identity turned on for the Function App
- [ ] Dataverse application user created with the identity's Application ID, in every environment
- [ ] Custom security role with only the tables the Function needs
- [ ] `ServiceClient` uses `DefaultAzureCredential`; no client secret in code or settings
- [ ] Service Bus: Data Receiver role on one queue; `__fullyQualifiedNamespace` setting
- [ ] Dataverse endpoint uses a Send-only policy on that queue
- [ ] Third-party keys in Key Vault, read via Key Vault references
- [ ] Old secrets and keys deleted or regenerated, after testing
- [ ] Webhook keys in headers, named per function, with a rotation date
- [ ] No tokens, keys or personal data in the logs

## Outbound: what this series has covered

Six parts, one direction: events going out of Dataverse to Azure.

- **Part 1:** the basics: webhooks, Service Bus and Logic Apps
- **Part 2:** high volume: keep the save fast, queue the work, let the Function scale
- **Part 3:** Durable Functions for long-running, multi-step jobs
- **Part 4:** webhooks vs Service Bus, and when to use which
- **Part 5:** when things fail: retries, dead-letter queues and duplicates
- **Part 6:** security: managed identity, Key Vault, Send-only keys, no secrets

One rule ties it together: **Dataverse publishes, Azure delivers.** Keep the save fast, move the heavy work to Azure, and make every piece safe to fail and safe to inspect.

## Next: inbound

Real systems also push data back in: an ERP sending invoices, a payment gateway confirming payments, a partner sending applications. The next parts cover that direction:

- **Part 7:** [the two gates every inbound call must pass: 401 vs 403](/posts/azure-functions-dynamics-365/07-token-valid-401-403/)
- **Part 8:** an HTTP-triggered Function that upserts into Dataverse with alternate keys
- **Part 9:** bulk inbound with UpsertMultiple, inside the service protection limits
- **Part 10:** a secure API for partners: API Management, validation and idempotency
- **Part 11:** scheduled sync with timer triggers and delta tracking

---

*Need 1:1 help with Dynamics 365, Power Platform or interview prep? [topmate.io/karthik.ithakota](https://topmate.io/karthik.ithakota)*
