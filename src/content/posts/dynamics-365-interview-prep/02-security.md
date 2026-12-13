---
title: "Dynamics 365 Security: Concepts and 60 Interview Questions, Core to Expert"
description: "Business units, security roles, access levels, teams, sharing, hierarchy and column security, explained simply with one lending bank. Then 60 interview questions in three levels: core, intermediate and expert."
series: dynamics-365-interview-prep
part: 3
label: "Security · Core to Expert"
pubDate: 2026-12-14
cover: /covers/ip-security.png
tags: [Interview Preparation, Security, Dataverse, Dynamics 365, Power Platform]
---

*Part of Dynamics 365 Interview Prep: From Basics to Architect. This part works differently from the others: first the concepts, explained from zero, then 60 interview questions in three levels. Freshers can stop after Core. Leads and architects should read all three.*

## Why security decides interviews

Security questions look easy. "What's a business unit?" Everyone has an answer.

Then the follow-ups start:

> "So the regional manager needs five branches but not the sixth. How?"
> "The loan officer can see the loan but can't attach a document. Why?"
> "Your integration runs as which user? What can it see?"

Security is where interviewers find out whether you've **designed** it or only **clicked** it. And on real projects, it's the first thing that breaks on go-live day: "it works for me" is always said by an admin.

We'll use the same lending bank as the rest of my series: **400 branches**, loan officers, branch managers, regional managers, an underwriting team, a call centre, and integrations with a credit bureau and the core banking system.

## Part 1: The concepts, from zero

### 1. The big picture: four questions Dataverse asks

Every time someone opens, saves or deletes a record, Dataverse asks:

1. **Who are you?** A user, a team member, or an application (integration).
2. **What are you allowed to do on this table?** Your **security roles** answer this: create, read, write, delete and so on.
3. **How far does that permission reach?** Only your own records? Your branch? Everything? This is the **access level**.
4. **Is there any extra access for this one record?** Through a **team**, **sharing**, or the **manager hierarchy**.

Then one more check on top: **can you see this particular column?** That's **column security**.

Think of a bank building:
- Your **ID badge** says who you are.
- Your **job role** decides which kinds of rooms you can enter (loan files, cash vault, HR files).
- Your **floor access** decides how far: just your desk, your branch, or every branch.
- A **visitor pass** gives one person access to one room for a reason (sharing).
- Some drawers stay locked even inside a room you can enter (column security).

### 2. Business units: the boundary for "how far"

A **business unit (BU)** is a container for users and records. Every environment has one **root business unit**, and you can create child BUs under it.

At the bank:

```
Bank (root BU)
├── South Region
│   ├── Hyderabad branches
│   └── Chennai branches
└── North Region
    ├── Delhi branches
    └── Jaipur branches
```

Rules worth knowing:
- **Every user belongs to exactly one BU.**
- **Every record owned by a user or team also belongs to a BU** (the "owning business unit").
- Each BU automatically gets a **default team** containing its users.

The most important idea: **a business unit is a security boundary, not an org chart.** Create BUs only where data must be separated. If everyone in two departments can see each other's data, they don't need separate BUs.

### 3. Security roles and privileges: "what can you do?"

A **security role** is a list of permissions, table by table. For each table there are eight **privileges**:

| Privilege | Means | At the bank |
| --- | --- | --- |
| **Create** | Make new rows | Create a loan application |
| **Read** | See rows | Open a loan |
| **Write** | Change rows | Update the amount |
| **Delete** | Remove rows | Delete a draft application |
| **Append** | Attach *this* row to another row | Attach a document to a loan |
| **Append To** | Let other rows be attached *to this* | The loan accepts the document |
| **Assign** | Give the row to another owner | Move a loan to another officer |
| **Share** | Give someone else access to one row | Let an underwriter see one loan |

**Append and Append To** confuse almost everyone, so here's the easy way:
- **Append = "I can be attached."** It goes on the child (the note, the document, the loan when you set its Branch).
- **Append To = "things can be attached to me."** It goes on the parent (the loan receiving the note, the branch receiving the loan).

![Append vs Append To: a note needs Append to be attached to a loan, and the loan needs Append To. Setting a loan's Branch lookup needs Append on the loan and Append To on Branch](/images/ip-security-append.png)

**Roles add up.** If a user has two roles, they get the combination of both. Nothing is ever subtracted: there's no "deny" in Dataverse security roles.

A user with **no security role** can't use the app at all.

### 4. Access levels: "how far does it reach?"

Each privilege has a level. The circles you see in the role editor mean:

| Level | Reaches | At the bank |
| --- | --- | --- |
| **None** | Nothing | Call centre can't delete loans |
| **User** | Rows you own, plus rows shared with you or your teams | A loan officer's own loans |
| **Business Unit** | All rows in your BU | Branch manager sees the branch's loans |
| **Parent: Child Business Units** | Your BU and every BU below it | Regional manager sees all branches in the region |
| **Organization** | Every row | Head office risk team |

A common pattern: **Read at Business Unit level, Write at User level.** The officer can see all branch loans but only change her own.

![How far Priya's access reaches at each level: User covers her own loans, Business Unit covers Hyderabad, Parent: Child covers her BU and below, Organization covers the whole bank](/images/ip-security-bu-levels.png)

### 5. Table ownership: user-owned vs organization-owned

When a table is created, you choose:
- **User or team owned:** each row has an Owner. All five access levels apply. Use for business data: loans, customers, cases.
- **Organization owned:** no owner. Only **None** or **Organization** apply: you see all rows or none. Use for reference data: loan products, interest rate tables, branch list.

This choice **can't be changed later**. Decide before you build.

### 6. Teams: access for groups of people

There are three kinds of teams, and they solve different problems.

**Owner team**
- Can **own records** and have **security roles**.
- Use when a group, not a person, owns work. *Example: the "Underwriting Queue" team owns loans waiting for review, so any underwriter can pick them up.*

**Access team**
- **Can't own records** and **has no security roles**.
- Gives a few people access to **one specific record**, with rights set by an **access team template**.
- *Example: each big corporate loan has its own deal team (relationship manager, credit analyst, legal) who all need to edit that loan, and only that loan.*

**Microsoft Entra ID group team**
- Linked to a group in Microsoft Entra ID (formerly Azure AD). Membership comes from the group, so IT manages it in one place.
- Can work as an owner team or an access team.
- *Example: when HR moves a user into the "South Region Managers" group, she gets the right Dataverse access automatically. When she leaves, she loses it.*

One setting matters on owner teams: **member's privilege inheritance**.
- **Team privileges only:** members can use the team's role only for records the team owns.
- **Direct user (basic) access level and team privileges:** members also get the team role's User-level privileges for their own records. This lets you give access entirely through teams, with no roles assigned to individual users.

### 7. Sharing: a visitor pass for one record

**Sharing** gives a user or team access to **one record**, with chosen rights (read, write, append and so on).

*Example: a branch manager shares one loan with a credit specialist from head office for a second opinion.*

Sharing is fine for exceptions. As a design, it's dangerous:
- Every share creates a row in a hidden table (**PrincipalObjectAccess**). Millions of shares make the whole system slower.
- Nobody can easily see who has access to what.
- Cascading relationships can share child records automatically, multiplying the rows.

**Rule:** if you share the same kind of record with the same kind of people every day, you need a team, a BU or the hierarchy, not sharing.

### 8. Hierarchy security: managers see their people's work

Two models, both turned on in **Hierarchy security** settings:

- **Manager hierarchy:** uses the **Manager** field on the user. A manager gets access to the records of the people who report to them.
- **Position hierarchy:** uses **positions** you define (Loan Officer → Branch Manager → Regional Manager). Works **across business units**, regardless of who manages whom on paper.

How much access:
- For **direct reports**, the manager can read and change their records (Read, Write, Append, Append To).
- For people **further down**, read-only.
- You can limit how many levels deep it goes.
- The manager still needs at least **User-level** privileges on that table in a role.

*Example: the Hyderabad branch manager sees and updates loans of his 12 officers, and can read loans of the trainees reporting to them.*

### 9. Column security: locked drawers inside the room

Some data needs extra protection even from people who can see the record. At the bank: the **PAN number**, **bank account number** and **salary**.

**Column security** works like this:
1. Turn on **column security** for the column.
2. Create a **column security profile** (for example "KYC Team").
3. Give the profile **Read**, **Create** and/or **Update** on that column.
4. Add users or teams to the profile.

Everyone else sees the field empty or masked, **in every channel**: forms, views, Excel export, the Web API, search.

**Hiding a field on the form is not security.** The data is still in the API, Advanced Find, Excel export and any flow. Only column security protects it.

System Administrators can always see secured columns.

### 10. Who are integrations and automations running as?

Security doesn't only apply to people:
- **Plugins** run as the **calling user** by default. That can be changed to a fixed user in the step registration. Code can also create a service as the **SYSTEM** user, which skips security completely: use it only when you must.
- **Power Automate cloud flows** use the **connection's user**, usually the flow owner, not the person who triggered them.
- **Integrations** (like the credit bureau Function) should use an **application user**: a non-human user linked to an app registration, with its own minimal security role.
- **Copilot Studio agents** can act with the **end user's identity** or the **maker's connection**. Only the first one respects what the end user is allowed to see.

This is where most real security holes come from: not the roles for people, but what the automation runs as.

### 11. Putting it together: how Dataverse decides "can she see this loan?"

Access is granted if **any** of these is true:
1. Her roles' access level covers the loan's owner or BU.
2. A team she belongs to owns it, or has a role that covers it.
3. It's shared with her or one of her teams (including an access team).
4. Hierarchy security gives her access through someone below her.

Then **column security** decides which secured fields she can see on it.

![How Dataverse decides access: roles, teams, sharing or hierarchy; any one is enough, then column security filters secured fields like PAN](/images/ip-security-decision.png)

**Try it yourself:** the [Security Playground](/security-playground/) lets you change Priya's roles, teams and settings and watch exactly which loans she can see, edit or attach to, and why.

Most environments also let you open a record and use **Check access** to see a specific user's access and where it comes from. That's the fastest way to answer "why can't she see this?"

---

## Part 2: 60 interview questions

Each answer is short enough to say out loud in 30 seconds. The **follow-up** is what the interviewer usually asks next. The **trap** is the answer that sounds right and loses the round.

## Core (questions 1–20): freshers and functional consultants

### 1. How does security work in Dataverse, in 30 seconds?

**Answer:** Users get security roles, which say what they can do on each table, and how far: their own records, their business unit, their BU and below, or the whole organisation. On top of that, teams, sharing and hierarchy can give extra access, and column security protects sensitive fields.

**Follow-up:** "Where does a user's access usually come from on your project?" Name the real mechanism: roles through teams, BUs per region, and so on.

### 2. What is a business unit?

**Answer:** A container for users and records that acts as a security boundary. Every user belongs to one BU, and access levels like "Business Unit" or "Parent: Child BU" are measured from it.

**Trap:** "It's our company structure." A BU is for separating data, not copying the org chart.

### 3. What is a security role?

**Answer:** A set of privileges per table (create, read, write, delete, append, append to, assign, share), each with an access level. Users and owner teams get roles.

### 4. Name the privileges on a table.

**Answer:** Create, Read, Write, Delete, Append, Append To, Assign and Share.

### 5. Name the access levels.

**Answer:** None, User, Business Unit, Parent: Child Business Units, and Organization.

**Follow-up:** "What does User level actually include?" Records you own, plus records shared with you or owned by your teams.

### 6. What's the difference between Append and Append To?

**Answer:** Append is on the record being attached (the child). Append To is on the record receiving it (the parent). To attach a note to a loan, you need Append on notes and Append To on loans.

**Trap:** mixing them up, or saying "Write covers it". It doesn't.

### 7. A user has two roles. One gives Read at User level, the other at Organization level. What does she get?

**Answer:** Organization. Roles add up and the widest access wins. There's no deny.

### 8. What happens if a user has no security role?

**Answer:** She can't open the app or see any data, even if she's licensed and in the right BU.

### 9. User-owned vs organization-owned tables?

**Answer:** User-owned tables have an Owner and support all access levels. Organization-owned tables have no owner, so access is all or nothing. Use them for reference data like loan products.

**Follow-up:** "Can you change it later?" No. Decide when you create the table.

### 10. What is a team in Dataverse?

**Answer:** A group of users. Owner teams can own records and have roles. Access teams give access to specific records. Entra ID group teams take their members from a Microsoft Entra ID group.

### 11. What's the default team?

**Answer:** Every business unit automatically has a team with all its users. You can give it a role, but it's usually better to create your own teams so access is deliberate.

### 12. What is sharing?

**Answer:** Giving a user or team access to one specific record, with chosen rights like read or write.

**Follow-up:** "Would you design a solution around sharing?" Only for exceptions. For everyday access, use teams, BUs or hierarchy.

### 13. What is column security?

**Answer:** Protecting individual columns, like PAN or salary, so only users in a column security profile can read, create or update them.

### 14. If I hide a field on the form, is the data secure?

**Answer:** No. It's still available through views, Advanced Find, Excel export, the Web API and flows. Only column security protects it.

**Trap:** "Yes, users can't see it." This answer alone can fail a security round.

### 15. What's a System Administrator vs a System Customizer?

**Answer:** System Administrator has full access to all data and settings. System Customizer can customise the system (tables, forms, solutions), and has full access to customisation but limited access to other users' data.

**Follow-up:** "Who gets System Administrator on your project?" Very few people, never "to fix a permission error".

### 16. What role should a new user get to start with?

**Answer:** **Basic User** (or your project's base role) gives the minimum to use the app, plus a role for their job. Build up from the minimum, don't start from admin and remove.

### 17. Can a user belong to more than one business unit?

**Answer:** No, exactly one. But through teams in other BUs, or roles assigned in other BUs (in environments using modern business units), she can access data elsewhere.

### 18. What does the Assign privilege allow?

**Answer:** Changing the owner of a record, for example moving a loan from one officer to another.

**Follow-up:** "What happens to child records?" It depends on the relationship's cascade settings: they can follow the parent or stay.

### 19. Where do you check why a user can't see a record?

**Answer:** Open the record as an admin and use **Check access** for that user. It shows whether access comes from a role, a team, sharing or nothing. Then check her roles, BU and teams.

### 20. Security roles vs form access: what's the difference?

**Answer:** Roles control data. Forms can be limited to certain roles so people see a layout that fits their job, but that's about the user interface, not security. The data is still reachable another way if the role allows it.

## Intermediate (questions 21–40): developers and consultants with 2–5 years

### 21. A loan officer can see a loan but can't attach a document. Why?

**Answer:** Linking needs two privileges: Append on the note (or document) table and Append To on the loan. She probably has Read on the loan but not Append To.

**Trap:** "Give her Write on the loan." That lets her change loan details and still doesn't fix it.

### 22. Setting the Branch lookup on a loan fails with a privilege error. Which privileges?

**Answer:** Append on the loan (the record getting the link) and Append To on the Branch table (the record being pointed to). Plus Read on Branch so she can pick it.

**Follow-up:** "How do you read the error?" It names the privilege, like `prvAppendToxyz_branch`, which tells you the table and the missing right.

### 23. Owner team vs access team: when do you use each?

**Answer:** An owner team when a group owns a set of records and needs a role (the underwriting queue). An access team when a few people need rights on one specific record (the deal team for one corporate loan).

### 24. How do access teams work technically?

**Answer:** You enable access teams on the table and create an **access team template** with the rights (read, write, and so on). A subgrid on the form lets users add members. Dataverse creates a system-managed team per record behind the scenes.

**Trap:** expecting access team members to need a role on that table. The template grants the record access, though users still need basic access to open the app.

### 25. What's an Entra ID group team, and why use it?

**Answer:** A Dataverse team linked to a Microsoft Entra ID security or Microsoft 365 group. Members come from the group. IT manages joiners, movers and leavers in one place, and Dataverse follows.

**Follow-up:** "When does a membership change take effect?" When the user next signs in or accesses Dataverse, not instantly.

### 26. What does "member's privilege inheritance" on a team mean?

**Answer:** It decides whether members can use the team's User-level privileges for their own records, or only for records the team owns. With "direct user access level and team privileges", you can give all access through teams and assign no roles to individuals.

### 27. A user moves from Hyderabad to Delhi. What happens when you change her BU?

**Answer:** By default, her security roles are removed and must be reassigned, because roles belong to a BU. Her existing records may move with her depending on settings, so check ownership after the move.

**Trap:** changing the BU on a Friday evening without reassigning roles. On Monday she can't open the app.

### 28. What's the manager hierarchy?

**Answer:** Hierarchy security using the user's Manager field. A manager gets read and write access to direct reports' records, and read-only access further down, up to the depth you configure.

### 29. Manager hierarchy vs position hierarchy?

**Answer:** Manager hierarchy follows the Manager field and stays inside the usual structure. Position hierarchy uses positions you define and works across business units. Use positions when reporting lines don't match the BU structure.

### 30. Why is heavy sharing bad for performance?

**Answer:** Every share is a row in the PrincipalObjectAccess table, and cascading shares create more. With millions of rows, every query has to check them, so views and searches slow down.

**Follow-up:** "What do you use instead?" Owner teams, access teams, BUs or hierarchy, depending on the pattern.

### 31. How do column security profiles work?

**Answer:** You turn on column security for the column, create a profile, give it Read, Create or Update on that column, and add users or teams. Users outside every profile can't read the value anywhere.

### 32. Does column security apply to the Web API and Excel export?

**Answer:** Yes. It's enforced by the platform, so APIs, exports, views, search and flows running as that user all respect it.

### 33. Does a plugin respect the user's security?

**Answer:** By default it runs as the calling user, so its data access is limited by her privileges. You can register it to run as a specific user, or create a service as SYSTEM in code, which skips security.

**Trap:** using SYSTEM "because of permission errors". You've hidden a design problem and opened a hole.

### 34. Does a Power Automate flow respect the triggering user's security?

**Answer:** Not usually. Automated flows run with the **connection's user**, often the flow owner. If the owner is an admin, the flow can read and change anything, whoever triggered it.

**Follow-up:** "How do you control that?" Use a dedicated service account or application user with a minimal role, owned by a team, not a person.

### 35. What is an application user?

**Answer:** A non-human Dataverse user linked to an app registration in Microsoft Entra ID. Integrations sign in as it. You give it a custom role with only the tables and privileges the integration needs.

### 36. What role should the credit bureau integration's application user get?

**Answer:** A custom role: read on loans and customers, write only on the credit score fields' table (or the loan), nothing else. No delete, no admin.

**Trap:** "System Administrator, so it doesn't fail." If its secret leaks, the attacker owns the environment.

### 37. Are security roles part of solutions?

**Answer:** Yes. Roles move through solutions like other components, so dev, test and production get the same definitions. Which users have which roles is data, not part of the solution, so that's set per environment.

### 38. How do you test security properly?

**Answer:** With real test users for each role, never as admin. Test the paths that matter: create, view, update, attach, reassign, and the screens a role shouldn't see. Repeat after every release.

### 39. A user sees a loan in a view but gets an error opening it. What could cause it?

**Answer:** Often a related record she can't access, like a lookup or a form script reading another table, or a subgrid on the form for a table where she has no Read. The form load fails even though the loan itself is readable.

### 40. What's the difference between Business Unit and Parent: Child BU levels?

**Answer:** Business Unit covers only records in her own BU. Parent: Child BU covers her BU plus every BU below it. A regional manager in "South Region" with Parent: Child sees Hyderabad and Chennai branches.

## Expert (questions 41–60): leads and architects

### 41. Design security for the bank: 400 branches, branch staff see only their branch, regional managers see their region, head office sees everything.

**Answer:** BUs per region and per branch (or branch groups) under the root. Branch staff: Read at BU level, Write at User level. Regional managers sit in the region BU with Parent: Child BU read. Head office: Organization read through a role, write only where needed. Give access through Entra ID group teams so joiners and leavers are handled by IT.

**Follow-up:** "400 BUs is a lot. Would you do it differently?" If branches don't truly need separation from each other, one BU per region plus owner teams per branch is simpler.

### 42. One regional manager covers five branches in two different regions. How?

**Answer:** Options: add her to owner teams in those branches, use position hierarchy, or (with modern business units) assign roles in each of those BUs. I'd choose based on how often it changes: teams for flexible coverage, roles per BU for stable ones.

**Trap:** sharing every loan in five branches with her. It works for a week, then performance and maintenance suffer.

### 43. What are modern business units (record ownership across business units)?

**Answer:** An environment setting that lets a user hold roles in BUs other than her own, and lets a record's owning BU differ from its owner's BU. It supports matrix organisations without creating teams just to cross BU lines.

**Follow-up:** "What do you lose?" Simplicity. You must be disciplined about which BU each record really belongs to.

### 44. The PAN number must be visible only to the KYC team, everywhere. Design it.

**Answer:** Column security on PAN with a "KYC" profile giving Read and Update, assigned to an Entra ID group team. Check integrations and flows: anything running as an admin or broad service account can still read it, so their identities must be scoped too. Mask it in non-production copies.

### 45. An auditor asks: "Who changed this user's roles, and when?" How do you answer?

**Answer:** Turn on auditing, including for security role and user changes, and check the audit history. For ongoing control, review role assignments regularly and manage them through groups, so changes leave a trail in Entra ID too.

### 46. How do you stop people being added to a production environment at all?

**Answer:** Assign an **environment security group** in the Power Platform admin center. Only members of that Entra ID group can be added as users, so a licence alone isn't enough.

### 47. How do you design security for a Copilot Studio agent that reads loans?

**Answer:** The agent must act with the **end user's identity** for Dataverse, so it only sees what that user can see. If it uses the maker's connection, a branch officer could get answers about another region's loans. Changes should go through Custom APIs or the normal save, so plugins and checks still run.

**Trap:** "The agent has its own admin connection so it never fails." That's the most common agent data leak.

### 48. A plugin needs to update a record the user can't write. What do you do?

**Answer:** Register the step to run as a specific limited user, or use a Custom API that runs the specific operation with elevated rights and validates the request first. Keep the elevation narrow and log it.

**Trap:** switching the whole plugin to SYSTEM. Now every path through it ignores security.

### 49. How do you audit a security design for over-permission?

**Answer:** List roles and their privileges (XrmToolBox tools help), look for Organization-level Write or Delete, Assign and Share given widely, admins outside the core team, flows owned by admins, and application users with broad roles. Compare with what each job actually needs.

### 50. Sharing has grown to 40 million rows. How do you fix it?

**Answer:** Find what's creating the shares (cascading relationships, a plugin or a flow), stop it, and replace the pattern with owner teams, access teams or hierarchy. Then clean up old shares in batches. Check cascade settings, since a "share cascades to children" setting can multiply rows.

### 51. When would you use position hierarchy instead of BUs?

**Answer:** When access follows a reporting line that crosses BUs, like a credit approver hierarchy across regions, and you don't want to redesign the BU tree for it.

### 52. A business unit restructure merges two regions. What's your plan?

**Answer:** Map old BUs to new ones, decide the new owner BU for records, move users (and reassign roles, since a BU change can remove them), update teams, and test with real users before and after. Run it outside business hours and have a rollback plan.

### 53. How do you give a partner company limited access to some loan data?

**Answer:** Usually not as internal Dataverse users. Use Power Pages with web roles and table permissions, or an API through API Management with an application user that exposes only the fields they need.

### 54. What security do integrations need for upserts with alternate keys?

**Answer:** The application user needs Read plus Create and Write on the target table, Read on lookup targets, and Append/Append To for the relationships it sets. Missing Append To is the usual cause of "works for create, fails when setting the lookup".

### 55. How do you secure environments themselves, beyond records?

**Answer:** Separate environments (dev, test, prod), environment security groups, Managed Environments, data loss prevention (DLP) policies for connectors, and limiting who has System Administrator or Environment Maker in production.

### 56. A user leaves the bank. What happens to her records, flows and access?

**Answer:** Disable or remove her in Entra ID so she can't sign in. Reassign her records to a manager or team. Reassign flows she owned, or they stop when her account is disabled. Check connections and any application access she set up.

### 57. How do you explain "least privilege" in a Dynamics project?

**Answer:** Every person and every integration gets only what its job needs, nothing "just in case". Start from a minimal role and add, test as the real user, and review regularly. The admin role is for admins.

### 58. Security in dev vs production: should they be the same?

**Answer:** Role definitions should be identical, moved by solutions. User assignments differ: developers can have wide access in dev, but not in production. Test environments should use real roles with test users, so security bugs appear before go-live.

### 59. How do you handle "it works for me but not for the user" in a release?

**Answer:** Assume it's security until proven otherwise. Reproduce with a test user in her role, use Check access on the record, read the exact privilege in the error, and fix the role, not the user. Then add that path to the security test list.

### 60. What would you design first on a new Dynamics project, forms or security?

**Answer:** The security model: who the users are, which data must be separated, and how access will be managed. Forms are easy to change later. BU structure, table ownership and team design are expensive to change after go-live.

---

## How to practise with AI

AI is good for drilling these, if you make it act like a real interviewer.

**Prompt that works:**
> "You are interviewing me for a Dynamics 365 developer role. Ask me one security question at a time about Dataverse. After my answer, ask a follow-up that tests whether I've used it in a real project. Don't give me the answer until I ask."

Then try:
- "Give me a scenario where a user can't see a record, and let me debug it by asking you questions."
- "Here's my security design for a 400-branch bank. Find the weaknesses."

**Where AI goes wrong:**
- It sometimes mixes up **Append** and **Append To**. Check against the definitions above.
- It uses old terms (Azure AD instead of Microsoft Entra ID, "field security" for column security). Know both names.
- It suggests "make it System Administrator" or "run the plugin as SYSTEM" to solve errors. That's the trap, not the answer.
- It can describe features that have changed. Check anything that sounds new against Microsoft Learn.

## Before your interview: security checklist

- [ ] I can explain the four questions Dataverse asks, in 30 seconds.
- [ ] I can draw a BU tree for a bank and explain why each BU exists.
- [ ] I know the 8 privileges and 5 access levels without thinking.
- [ ] I can explain Append vs Append To with an example.
- [ ] I know when to use owner teams, access teams and Entra ID group teams.
- [ ] I can explain why sharing isn't a design.
- [ ] I know why hiding a field isn't security, and what column security is.
- [ ] I can say what plugins, flows, integrations and agents run as.
- [ ] I've practised the "400 branches" design question out loud.

## Rule of thumb

**A business unit separates data, a role says what you can do, a team says who does it together, and column security locks the drawers. And always ask: who is this automation running as?**

*Next in the series: Level 1, Model-driven apps: forms, views and business process flows. Need 1:1 interview practice for Dynamics 365? [topmate.io/karthik.ithakota](https://topmate.io/karthik.ithakota)*
