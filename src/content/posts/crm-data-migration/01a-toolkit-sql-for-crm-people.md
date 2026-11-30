---
title: "CRM Data Migration, Beginner Toolkit: SQL for CRM People"
description: "Never used SQL? Learn the eight queries every CRM migration needs, on a real 12-year-old lending database: counting, filtering, grouping, joining, finding duplicates, and the traps that hide bad data."
series: crm-data-migration
part: 3
label: "Beginner toolkit"
pubDate: 2026-12-01
cover: /covers/dm-toolkit-sql.png
tags: [Data Migration, SQL Server, SQL, Dataverse, Dynamics 365]
---

*Beginner toolkit for my series CRM Data Migration: From Legacy to Dataverse. Read it before Part 2. No SQL knowledge needed: every query is explained line by line, on the same lending bank's data.*

> **You can't migrate data you haven't counted. SQL is how you count it.**

## The story: "Just tell me the numbers"

The lending bank from Part 1 has given you a copy of its old CRM: a SQL Server database called **LendingStaging**. Tomorrow morning is the mapping meeting. The migration lead sends you one message:

**"Before the meeting, tell me: how many customers, how many duplicates, how many loans have no customer, and who owns the loans."**

You're a CRM developer. You know Dynamics 365 inside out: tables, views, Advanced Find. But this is SQL Server, and there's no Advanced Find.

This part teaches you exactly enough SQL to answer that message, and every other question a migration will throw at you. Eleven queries, on a real database with **610,000 customers and 1.15 million loans**, dirty on purpose, the way old systems really are.

By the end of this part you'll be able to:

- look at any table and count what's in it,
- filter rows, and handle empty values without falling into the NULL trap,
- group and count, and see the messy values that a normal count hides,
- join two or more tables, and find the rows that don't match,
- ask a question inside a question (subqueries),
- find duplicate customers, and pick the one to keep,
- work with dates, so "inactive for 7 years" becomes a query,
- build a long query step by step with a CTE, like the ones in Part 1.

## The change in thinking

In Dynamics 365 you **click** to see data: open a view, add a filter, export to Excel. That works for a few thousand rows.

In a migration you **ask** the data questions, and SQL is the language you ask in. A query doesn't change anything. It just answers a question:

| You ask in plain words | You write in SQL |
| --- | --- |
| Show me some customers | `SELECT TOP 10 * FROM src.customer` |
| How many customers are there? | `SELECT COUNT(*) FROM src.customer` |
| Which customers have no PAN? | `... WHERE pan IS NULL` |
| How many loans are in each status? | `... GROUP BY status` |
| Which loans have no customer? | `... LEFT JOIN ... WHERE c.customer_id IS NULL` |

If you can say the question in one sentence, you can write the query.

## Words you need first

| Word | What it means | Dynamics 365 equivalent |
| --- | --- | --- |
| **Database** | A container of tables. Ours is LendingStaging. | An environment |
| **Schema** | A folder inside the database. Ours is `src` (the raw copy). | Close to a solution, for grouping |
| **Table** | Rows and columns, like a spreadsheet | A table |
| **Row** | One record | A record |
| **Column** | One field | A column |
| **NULL** | "No value". Not zero, not an empty string: nothing. | An empty field |
| **Query** | A question you ask the database | A view or Advanced Find |

## Set up your lab (one time, about 45 minutes)

Everything here is free.

1. **Install SQL Server Developer Edition** (2022 or later). It's the full product, free for development and testing, with no database size limit. Choose the **Basic** installation.
2. **Install SQL Server Management Studio (SSMS).** This is the tool you'll type queries in.
3. **Build the LoanHub Legacy database.** My data generator creates the old CRM with fake but realistic data, including the mess: duplicates, missing PANs, users who left, loans with no customer.

Download it from GitHub: **[github.com/Krish8714/loanhub-legacy](https://github.com/Krish8714/loanhub-legacy)** (free, MIT licence). You need Python 3.10 or later.

```bash
pip install numpy pandas pyarrow
python generator/generate.py --scale 1.0 --out C:\loanhub --format csv
sqlcmd -S . -i sql/01_create_lendingstaging.sql
sqlcmd -S . -d LendingStaging -v DataPath="C:\loanhub\csv" -i C:\loanhub\bulk_load.sql
```

The first line installs the Python libraries the generator uses. The second makes the data files (about a minute), the third creates the empty tables, and the fourth loads them. Want a quick first try? Use `--scale 0.01` for a 1% copy. Every name, PAN and phone number is generated: none of them belong to real people.

4. **Open SSMS**, connect to your server (`.` or `localhost`), expand **Databases > LendingStaging > Tables**, and click **New Query**. Pick **LendingStaging** in the database dropdown at the top. That's it.

**What you should have:** 15 tables in the `src` schema. These are the row counts after the load:

| Table (schema src) | Rows |
| --- | --- |
| src.app_user | 1,240 |
| src.audit_log | 38,000,000 |
| src.branch | 40 |
| src.call_note | 1,900,000 |
| src.collateral | 527,973 |
| src.credit_check | 1,393,479 |
| src.customer | 609,999 |
| src.disbursement | 626,111 |
| src.document | 420,000 |
| src.loan_application | 1,149,848 |
| src.loan_party | 149,480 |
| src.loan_product | 12 |
| src.payment | 2,046,478 |
| src.repayment_schedule | 4,736,724 |
| src.underwriting_decision | 988,519 |

To run a query: type it, select it, and press **F5**. The results appear in the grid below.

## Query 1: Look before you count

**The question:** what does a customer row actually look like?

```sql
SELECT TOP 10 *
FROM src.customer;
```

**Line by line:**

- `SELECT` means "show me". Every query that reads data starts with it.
- `TOP 10` means "only the first 10 rows". **Always use it the first time you open a table.** On a 38-million-row table, a query without it can run for minutes and fill your screen with nothing useful.
- `*` means "all columns".
- `FROM src.customer` says which table: the `customer` table in the `src` schema.
- `;` ends the statement. SQL Server doesn't always need it, but it's a good habit.

**What you'll see:** 10 customers, and already some mess. Customer 1's mobile is `+91 7618613609`, customer 2's is `6618937113`, and customer 2's PAN, `CXVPY1697`, has only 9 characters. A valid PAN has 10.

**The result** (some columns left out so it fits on the page):

| customer_id | legacy_ref | full_name | pan | mobile | city | kyc_status |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | CUST-0000001 | Teja Ali | DECPO1526C | +91 7618613609 | Visakhapatnam | Verified |
| 2 | CUST-0000002 | Ishaan Menon | CXVPY1697 | 6618937113 | Bengaluru | Verified |
| 3 | CUST-0000003 | Shreya Thomas | SXYPE4419P | 8147365397 | Guntur | Pending |
| 4 | CUST-0000004 | Varun Rao | OGQPZ0565P | 6783282031 | Tirupati | Verified |
| 5 | CUST-0000005 | Sneha Gupta | HPGPJ4280M | 7846057374 | Chennai | Pending |
| 6 | CUST-0000006 | Meera Menon | ISFPA9993F | 9642990436 | Mysuru | Verified |
| 7 | CUST-0000007 | Suresh Mehta | BIXPU1861P | +91 9049245989 | Bengaluru | Verified |
| 8 | CUST-0000008 | Deepa Bose | UOMPF2187T | 6178176085 | Visakhapatnam | Verified |
| 9 | CUST-0000009 | Joseph Yadav |  | 9068548291 | Guntur | Expired |
| 10 | CUST-0000010 | Priya Das | HFAPB4749M | 7294988765 | Kolkata | Expired |

**Lesson:** before you count anything, look at 10 rows. You'll spot problems that no count will show you.

## Query 2: Count the rows

**The question:** how many customers are there?

```sql
SELECT COUNT(*) AS customers
FROM src.customer;
```

- `COUNT(*)` counts rows.
- `AS customers` gives the result column a name. Without it, SQL Server shows "(No column name)".

**Result:** **609,999**.

Now try this:

```sql
SELECT COUNT(*)   AS all_rows,
       COUNT(pan) AS rows_with_pan
FROM src.customer;
```

**Result:** `all_rows` = **609,999**, `rows_with_pan` = **593,520**.

**Why they're different:** `COUNT(*)` counts rows. `COUNT(pan)` counts only the rows where `pan` is **not NULL**. The difference, 16,479, is customers with no PAN at all. One query, and you've found your first data-quality number for the meeting.

## Query 3: Filter rows, and the NULL trap

**The question:** which customers have no PAN?

Most people's first try:

```sql
-- Wrong: returns 0 rows
SELECT COUNT(*) FROM src.customer WHERE pan = NULL;
```

**Result: 0.** But we just saw that 16,479 customers have no PAN.

**Why:** NULL means "unknown". Is an unknown value equal to another unknown value? SQL's answer is "unknown", not "yes", so `= NULL` never matches anything. For NULL you must use `IS NULL`:

```sql
-- Right
SELECT COUNT(*) AS customers_without_pan
FROM src.customer
WHERE pan IS NULL;
```

**Result: 16,479.**

- `WHERE` keeps only the rows where the condition is true.
- `IS NULL` / `IS NOT NULL` are the only correct ways to test for NULL.

A few more filters you'll use every day:

```sql
SELECT COUNT(*) FROM src.app_user WHERE is_active = 0;                  -- users who left: 940
SELECT COUNT(*) FROM src.customer WHERE city = 'Hyderabad';             -- one city
SELECT COUNT(*) FROM src.customer WHERE mobile LIKE '+91%';             -- mobiles typed with +91
SELECT COUNT(*) FROM src.loan_application
WHERE requested_amount BETWEEN 100000 AND 500000;                       -- 1 to 5 lakh, both ends included
```

- `=`, `<>` (not equal), `>`, `<`, `>=`, `<=` compare values.
- `LIKE '+91%'` matches text patterns: `%` means "anything after this".
- `BETWEEN a AND b` includes both ends.
- Combine conditions with `AND` and `OR`, using brackets when you mix them.

## Query 4: Sort, and see the newest rows

**The question:** what are the most recent loan applications?

```sql
SELECT TOP 5 loan_number, status, requested_amount, submitted_on
FROM src.loan_application
WHERE submitted_on IS NOT NULL
ORDER BY submitted_on DESC;
```

- List the columns you want instead of `*`. It's faster and easier to read.
- `ORDER BY submitted_on DESC` sorts newest first. `ASC` (the default) is oldest first.
- The `WHERE` removes drafts that were never submitted. Otherwise their NULL dates would get in the way.

**Result:** the newest applications were submitted on **14 November 2026**, the day before the copy was taken. Good: it confirms the copy is recent.

## Query 5: Group and count, and the mess a normal count hides

**The question:** how many loans are there in each status?

```sql
SELECT status, COUNT(*) AS loans
FROM src.loan_application
GROUP BY status
ORDER BY loans DESC;
```

- `GROUP BY status` puts all rows with the same status together.
- `COUNT(*)` then counts each group.

**Result: 9 statuses.** Closed 532,221, Rejected 356,514, Cancelled 115,199, Disbursed 93,890, Draft 34,522, then Approved, Submitted, Under Review, and one odd one: **`Apprvd`** (32 loans). Someone typed it wrong, years ago.

**The result:**

| status | loans |
| --- | --- |
| Closed | 532,221 |
| Rejected | 356,514 |
| Cancelled | 115,199 |
| Disbursed | 93,890 |
| Draft | 34,522 |
| Approved | 5,862 |
| Submitted | 5,840 |
| Under Review | 5,768 |
| Apprvd | 32 |

Nine looks almost clean. **It isn't.** Run the same query with one change:

```sql
SELECT status COLLATE Latin1_General_CS_AS AS status_exact, COUNT(*) AS loans
FROM src.loan_application
GROUP BY status COLLATE Latin1_General_CS_AS
ORDER BY loans DESC;
```

**Result: 25 different values.** `Closed`, `CLOSED`, `closed ` (with a space at the end), and the same for every status.

**The result** (the backticks show exactly where each value starts and ends, so you can see the trailing spaces):

| status_exact | loans |
| --- | --- |
| `Closed` | 516,379 |
| `Rejected` | 345,792 |
| `Cancelled` | 111,714 |
| `Disbursed` | 91,006 |
| `Draft` | 33,513 |
| `CLOSED` | 10,541 |
| `REJECTED` | 7,160 |
| `Approved` | 5,685 |
| `Submitted` | 5,648 |
| `Under Review` | 5,576 |
| `closed ` | 5,301 |
| `rejected ` | 3,562 |
| `CANCELLED` | 2,273 |
| `DISBURSED` | 1,959 |
| `cancelled ` | 1,212 |
| `disbursed ` | 925 |
| `DRAFT` | 692 |
| `draft ` | 317 |
| `SUBMITTED` | 129 |
| `APPROVED` | 124 |
| `UNDER REVIEW` | 119 |
| `under review ` | 73 |
| `submitted ` | 63 |
| `approved ` | 53 |
| `Apprvd` | 32 |

**What happened:** SQL Server's usual default setting (its **collation**) is **case-insensitive**, and it **ignores spaces at the end** when it compares text. So the first query quietly merged `Closed`, `CLOSED` and `closed ` into one group. `COLLATE Latin1_General_CS_AS` says "compare this case-sensitively", and the real mess appears.

**Why it matters in a migration:** your mapping from these text values to the Dataverse choice column is done by your load tool, and tools like the SSIS Lookup transform compare exactly. `CLOSED` and `closed ` won't match `Closed`. Those rows fail, or worse, land with an empty status. Always profile with an exact comparison, then clean with `UPPER(LTRIM(RTRIM(status)))` before mapping.

**Finding the hidden spaces:** you can't find them with `status <> RTRIM(status)`, because SQL Server ignores trailing spaces in that comparison too. Compare the byte length instead:

```sql
SELECT COUNT(*) AS statuses_with_trailing_space
FROM src.loan_application
WHERE DATALENGTH(status) <> DATALENGTH(RTRIM(status));
```

## Query 6: Join two tables, and find the rows that don't match

**The question:** show each loan with its customer's name. Then: which loans have no customer?

```sql
SELECT TOP 10 l.loan_number, l.status, c.full_name, c.city
FROM src.loan_application AS l
INNER JOIN src.customer AS c
    ON c.customer_id = l.customer_id;
```

- `AS l` and `AS c` are short nicknames (aliases), so you can write `l.loan_number` instead of `src.loan_application.loan_number`.
- `INNER JOIN ... ON ...` connects the tables: for each loan, find the customer whose `customer_id` matches the loan's `customer_id`. This is exactly what a lookup is in Dataverse.

Now count both ways:

```sql
SELECT COUNT(*) FROM src.loan_application;                                -- 1,149,848 loans
SELECT COUNT(*) FROM src.loan_application l
INNER JOIN src.customer c ON c.customer_id = l.customer_id;              -- 1,144,113
```

**5,735 loans disappeared.** An `INNER JOIN` keeps only the rows that match on both sides. Loans whose customer doesn't exist simply vanish from the result, **silently**.

To **find** them, use a `LEFT JOIN`: it keeps every loan, and fills the customer columns with NULL when there's no match.

```sql
SELECT l.loan_id, l.loan_number, l.customer_id
FROM src.loan_application AS l
LEFT JOIN src.customer AS c
    ON c.customer_id = l.customer_id
WHERE c.customer_id IS NULL;
```

**Result: 5,735 orphan loans.** In Dataverse a lookup can't point to a customer that doesn't exist, so every one of these would fail during the load. Now they're a list you can hand to the business: fix, or leave behind.

**The first 8 of the 5,735 rows:**

| loan_id | loan_number | customer_id |
| --- | --- | --- |
| 87 | LN-0000087 | 100778806 |
| 413 | LN-0000413 | 100160838 |
| 557 | LN-0000557 | 100857521 |
| 766 | LN-0000766 | 100060266 |
| 787 | LN-0000787 | 100962344 |
| 955 | LN-0000955 | 100130521 |
| 986 | LN-0000986 | 100847934 |
| 1128 | LN-0001128 | 100274901 |

**The join types you'll use:**

| Join | Keeps | Use it for |
| --- | --- | --- |
| `INNER JOIN` | Only rows that match on both sides | Reading data you know is linked |
| `LEFT JOIN` | Every row from the first (left) table, matched or not | Profiling: finding orphans and missing links |
| `RIGHT JOIN` | Every row from the second table | Rarely: swap the tables and use LEFT JOIN instead, it's easier to read |
| `FULL OUTER JOIN` | Every row from both sides | Comparing two copies: source vs target in reconciliation (Part 10) |

**Joining three tables:** keep adding `JOIN ... ON ...`, one per table. Which products are most popular in Hyderabad?

```sql
SELECT p.product_name, COUNT(*) AS loans
FROM src.loan_application AS l
INNER JOIN src.customer     AS c ON c.customer_id = l.customer_id
INNER JOIN src.loan_product AS p ON p.product_id  = l.product_id
WHERE c.city = 'Hyderabad'
GROUP BY p.product_name
ORDER BY loans DESC;
```

**Result:** Personal Loan 12,842, Gold Loan 8,499, Home Loan 8,375 at the top. Each `JOIN` brings in one more table, and each `ON` says how it connects. Read it from the top: loans, with their customer, with their product.

**The same pattern answers the owner question:**

```sql
SELECT CASE WHEN u.user_id IS NULL THEN 'Unknown user'
            WHEN u.is_active = 1   THEN 'Active'
            ELSE 'Left the bank' END AS owner_state,
       COUNT(*) AS loans
FROM src.loan_application AS l
LEFT JOIN src.app_user AS u ON u.user_id = l.owner_id
GROUP BY CASE WHEN u.user_id IS NULL THEN 'Unknown user'
              WHEN u.is_active = 1   THEN 'Active'
              ELSE 'Left the bank' END;
```

- `CASE WHEN ... THEN ... ELSE ... END` turns values into labels, like a calculated column.

**Result:** **857,644** loans are owned by people who **left the bank**, **274,099** by active users, and **18,105** by users that don't exist at all. In Dataverse every record needs an owner who is a real, enabled user or a team. That's a decision for the mapping meeting: who should own those 875,749 loans?

## Query 7: A question inside a question (subqueries)

A **subquery** is a query in brackets, used inside another query. SQL runs the inner question first and uses its answer in the outer one.

**The question:** which customers have more than 3 loans?

```sql
SELECT COUNT(*) AS customers_with_4_plus_loans
FROM src.customer
WHERE customer_id IN (
    SELECT customer_id
    FROM src.loan_application
    GROUP BY customer_id
    HAVING COUNT(*) > 3
);
```

- The inner query lists every `customer_id` that has more than 3 loans.
- `WHERE customer_id IN ( ... )` keeps the customers whose ID is in that list.

**Result: 73,615 customers.** (The most loans any one customer has is 12.)

**The question:** which customers have **no** loans at all?

```sql
SELECT COUNT(*) AS customers_without_loans
FROM src.customer AS c
WHERE NOT EXISTS (
    SELECT 1
    FROM src.loan_application AS l
    WHERE l.customer_id = c.customer_id
);
```

- `EXISTS ( ... )` is true if the inner query finds **at least one** row. `NOT EXISTS` is true if it finds none.
- `SELECT 1` because we don't care what the inner query returns, only whether it returns anything.
- The inner query uses `c.customer_id` from the outer query. That makes it a **correlated subquery**: it runs once for each customer.

**Result: 93,364 customers have never had a loan.** For the mapping meeting that's a real question: do they belong in the new system?

**Why not `NOT IN`?** You could write `WHERE customer_id NOT IN (SELECT customer_id FROM src.loan_application)`. It works here, but if the inner list ever contains a single NULL, `NOT IN` returns **no rows at all**, for the same NULL reason as Query 3. `NOT EXISTS` doesn't have that problem, so make it your habit.

**One more kind: a subquery that returns one value.** Which loans asked for more than the average for their product?

```sql
SELECT COUNT(*) AS above_product_average
FROM src.loan_application AS l
WHERE l.requested_amount > (
    SELECT AVG(x.requested_amount)
    FROM src.loan_application AS x
    WHERE x.product_id = l.product_id
);
```

**Result: 478,649 loans.** The inner query calculates the average for the outer loan's product, and the outer query compares against it.

## Query 8: Find duplicate customers

**The question:** how many customers share a PAN?

```sql
SELECT pan, COUNT(*) AS customers
FROM src.customer
WHERE pan IS NOT NULL
GROUP BY pan
HAVING COUNT(*) > 1
ORDER BY customers DESC;
```

- `GROUP BY pan` makes one group per PAN.
- `HAVING COUNT(*) > 1` keeps only the groups with more than one row. `HAVING` is `WHERE` for groups: `WHERE` filters rows before grouping, `HAVING` filters groups after.

**Result: 13,110 PANs** are used by two customers each, so **26,220 rows** are involved.

Look at one pair:

```sql
SELECT customer_id, full_name, pan, mobile, date_of_birth
FROM src.customer
WHERE pan = 'AABPA0063M';
```

Customer 99937 is `Kiran Naidu`; customer 608899 is `Kiran Naidu ` (with a space at the end). Same PAN, same mobile, same date of birth. It's the same person, entered twice.

**Careful:** PAN is the best match key, but 16,479 customers have no PAN, and some PANs are invalid. Duplicates hide there too, so Part 3 of the series builds a fuller matching rule (name + date of birth + mobile). For the meeting, "at least 13,110 duplicates by PAN" is an honest number.

## Query 9: Dates, and "inactive for 7 years"

**The question:** how many customers haven't been touched for 7 years?

```sql
DECLARE @AsOf date = '2026-11-15';     -- the day the copy was taken

SELECT COUNT(*) AS customers_untouched_7y
FROM src.customer
WHERE modified_on < DATEADD(YEAR, -7, @AsOf);
```

- `DECLARE @AsOf date = '...'` creates a variable: a named value you can reuse. Using the copy date instead of `GETDATE()` (today) means your numbers don't change every day you run them.
- `DATEADD(YEAR, -7, @AsOf)` means "7 years before the copy date".

**Result: 199,664 customers**, about one third. But this only looks at the customer row itself. A customer whose record didn't change but who took a loan last year is not inactive. Query 10 checks loans and call notes too.

## Query 10: Build a long query in steps (CTE)

The 7-year query above only looks at the customer row. But a customer is really "active" if anything happened: the customer record changed, **or** a loan changed, **or** someone wrote a call note. That needs several steps, and a **CTE** lets you write them one at a time.

A CTE (common table expression) is a named, temporary result that you define with `WITH` and then use like a table, only inside that one query.

```sql
DECLARE @AsOf date = '2026-11-15';

WITH touches AS (                                   -- step 1: every activity date, from three tables
    SELECT customer_id, modified_on AS touched_on FROM src.customer
    UNION ALL
    SELECT customer_id, modified_on               FROM src.loan_application
    UNION ALL
    SELECT customer_id, created_on                FROM src.call_note
),
last_touch AS (                                     -- step 2: the latest date per customer
    SELECT customer_id, MAX(touched_on) AS last_activity
    FROM touches
    GROUP BY customer_id
)
SELECT CASE                                          -- step 3: put each customer in a band
         WHEN lt.last_activity >= DATEADD(YEAR, -2, @AsOf) THEN '1. Last 2 years'
         WHEN lt.last_activity >= DATEADD(YEAR, -5, @AsOf) THEN '2. 2-5 years'
         WHEN lt.last_activity >= DATEADD(YEAR, -7, @AsOf) THEN '3. 5-7 years'
         ELSE '4. Over 7 years'
       END AS activity_band,
       COUNT(*) AS customers
FROM src.customer AS c
INNER JOIN last_touch AS lt ON lt.customer_id = c.customer_id
GROUP BY CASE
         WHEN lt.last_activity >= DATEADD(YEAR, -2, @AsOf) THEN '1. Last 2 years'
         WHEN lt.last_activity >= DATEADD(YEAR, -5, @AsOf) THEN '2. 2-5 years'
         WHEN lt.last_activity >= DATEADD(YEAR, -7, @AsOf) THEN '3. 5-7 years'
         ELSE '4. Over 7 years'
       END
ORDER BY activity_band;
```

**Line by line:**

- `WITH touches AS ( ... )` defines step 1. `UNION ALL` stacks the results of three queries on top of each other: one long list of (customer, date). The three queries must return the same number of columns, in the same order.
- `last_touch AS ( ... )`, after a comma, is step 2. It uses step 1 by name, like a table: the latest date per customer.
- The final `SELECT` uses step 2, and `CASE` turns each date into a band.
- The `CASE` is repeated in `GROUP BY` because SQL Server groups before it knows the column's name `activity_band`.

**Result:**

| Activity band | Customers |
| --- | --- |
| 1. Last 2 years | 191,377 |
| 2. 2-5 years | 130,075 |
| 3. 5-7 years | 88,901 |
| 4. Over 7 years | 199,646 |

About one third, untouched in over 7 years, exactly as Part 1 found. Part 1 writes the same logic with subqueries in one block; the CTE version reads top to bottom, which is why most people find it easier.

**Tip:** build a CTE one step at a time. Write step 1, end the query with `SELECT TOP 10 * FROM touches;`, run it, check it, then add step 2.

## Query 11: Pick the record to keep (ROW_NUMBER)

Query 8 found 13,110 PANs used twice. In the migration, only **one** customer per PAN should go to Dataverse: usually the one updated most recently. `ROW_NUMBER()` numbers the rows inside each group, so you can pick it.

```sql
WITH ranked AS (
    SELECT customer_id, full_name, pan, modified_on,
           ROW_NUMBER() OVER (
               PARTITION BY pan                         -- one group per PAN
               ORDER BY modified_on DESC, customer_id   -- newest first; lowest ID breaks ties
           ) AS rn
    FROM src.customer
    WHERE pan IS NOT NULL
)
SELECT SUM(CASE WHEN rn = 1 THEN 1 ELSE 0 END) AS keep,
       SUM(CASE WHEN rn > 1 THEN 1 ELSE 0 END) AS duplicates_to_merge
FROM ranked;
```

- `ROW_NUMBER() OVER ( ... )` is a **window function**: it calculates something for each row while looking at its group, without collapsing the rows the way `GROUP BY` does.
- `PARTITION BY pan` restarts the numbering for each PAN.
- `ORDER BY modified_on DESC, customer_id` decides who gets number 1: the most recently modified, and the lowest ID if two rows tie. Always add a tie-breaker, or the "survivor" can change between runs.

**Result:** **580,410** rows to keep, **13,110** duplicates to merge. Rows with `rn = 1` are the survivors; in Part 3, the others are mapped to their survivor, so their loans and notes follow them.

## Break it on purpose: six traps that give wrong answers

Each of these runs without an error. That's what makes them dangerous.

| Trap | Wrong query | What goes wrong | Right way |
| --- | --- | --- | --- |
| 1. NULL with `=` | `WHERE pan = NULL` | Always 0 rows | `WHERE pan IS NULL` |
| 2. INNER JOIN to count | `COUNT(*)` over an INNER JOIN | Orphans vanish: 5,735 loans "missing" from your total | Count the main table alone; use LEFT JOIN to find orphans |
| 3. Trusting GROUP BY on text | `GROUP BY status` | 25 values look like 9 | `GROUP BY status COLLATE Latin1_General_CS_AS` |
| 4. COUNT(column) for row counts | `COUNT(pan)` | Skips NULLs: 16,479 rows short | `COUNT(*)` for rows; `COUNT(column)` only when you mean "filled in" |
| 5. No TOP on a huge table | `SELECT * FROM src.audit_log` | 38 million rows, minutes of waiting, SSMS runs out of memory | `SELECT TOP 10` first, then `COUNT(*)` |
| 6. NOT IN with a NULL | `WHERE id NOT IN (SELECT ...)` | One NULL in the list and the answer is 0 rows | `WHERE NOT EXISTS (SELECT 1 ... )` |

**And one rule above all:** in a migration you only **read** `src`. Never run `UPDATE` or `DELETE` on the raw copy. Clean data into a separate schema (`stg`, in Part 3), so you can always go back to the original.

## Day 2: what goes wrong after the queries

### 1. "SQL says 610,000, Dataverse says 596,000"

**What you see:** after the load, the counts don't match, and someone asks where 14,000 customers went.

**Why it happens:** usually nothing is lost. The duplicates were merged, the orphans were left behind on purpose, or a Dataverse view hides inactive records.

**How to handle it:** write the reconciliation as a query **before** the load: source count minus duplicates minus excluded rows = expected count. Then compare with Dataverse's count. A number you predicted is an answer; a number you discover afterwards is a problem. Part 10 is all about this.

### 2. "The query has been running for 20 minutes"

**What you see:** a query on the 38-million-row audit table never finishes, or SSMS freezes.

**Why it happens:** `SELECT *` without `TOP`, or a join between two huge tables on columns with no index.

**How to handle it:** start with `TOP 10` and `COUNT(*)`. Filter as early as you can, with `WHERE` on dates. On the staging copy, it's fine to add an index on the columns you join on (`CREATE INDEX ix_loan_customer ON src.loan_application(customer_id)`). It doesn't change the data; it just helps SQL Server find rows faster.

### 3. "Dates are one day off in Dataverse"

**What you see:** a loan submitted on 5 March in SQL shows as 4 March in a report, or for a user in another country.

**Why it happens:** Dataverse stores date-and-time columns in UTC. If the load tool treats `2026-03-05 00:00` as Indian time (UTC+05:30), it's stored as 18:30 UTC on **4 March**. Users in India still see 5 March, which is why nobody notices at first. Reports, integrations and users elsewhere see the 4th.

**How to handle it:** for pure dates (date of birth, submitted on), use a **Date Only** column in Dataverse, so no time zone applies. For real date-and-times, decide on purpose whether the source is local or UTC, and set that in the load tool. Check a few known records after every test load.

### 4. "Names show up as ????"

**What you see:** names with non-English characters turn into question marks after the load.

**Why it happens:** the column or file was `VARCHAR` (one byte per character) or the CSV was read with the wrong code page, so the characters were lost before they reached Dataverse.

**How to handle it:** use `NVARCHAR` for any text people type, and load CSV files as UTF-8 (`CODEPAGE = '65001'`, as our load script does). Check with `SELECT TOP 10 ... WHERE full_name LIKE N'%[^a-zA-Z ]%'`.

## Using AI with SQL

AI is very good at writing a first draft of a query. It's much worse at knowing your data.

### Where it helps

- **Turning a question into SQL.** Describe the tables and columns, then ask in plain words.
- **Explaining a query** someone else wrote, line by line.
- **Spotting the trap**: ask "what could make this count wrong?"

### Prompts that work (copy and adapt)

```text
I'm migrating a CRM to Dynamics 365. SQL Server table src.loan_application has
columns loan_id, customer_id, owner_id, status, submitted_on, closed_on.
Table src.customer has customer_id, full_name, pan. Write a T-SQL query that
counts loans per status, including loans whose customer doesn't exist.
Explain each line in simple words, and tell me which traps (NULLs, joins,
collation) could make the numbers wrong.
```

```text
Here is a query and its result: <paste>. The total doesn't match the table's
row count. List the likely reasons, and give me one query per reason to check it.
```

### Where AI goes wrong here

- It uses `INNER JOIN` by default, so orphans vanish. Ask for `LEFT JOIN` when you're profiling.
- It doesn't know your collation. It will happily `GROUP BY status` and report clean data.
- It guesses column names. Paste the real column list (from SSMS: right-click the table > Script Table as > CREATE To).
- It sometimes writes MySQL or PostgreSQL syntax (`LIMIT 10` instead of `TOP 10`). Tell it "T-SQL for SQL Server".
- **Never paste real customer data** into an AI tool. Paste column names and made-up sample rows.

## Checklist: before you share any number

- [ ] I looked at `TOP 10` rows of every table first.
- [ ] Row counts use `COUNT(*)` on the main table, not on a join.
- [ ] Every NULL test uses `IS NULL` / `IS NOT NULL`.
- [ ] Text columns were profiled with an exact comparison (`COLLATE ..._CS_AS`) and checked for trailing spaces.
- [ ] Every lookup column was checked with a `LEFT JOIN` for orphans.
- [ ] Duplicates were counted on the best key (PAN), and I said how many rows have no key.
- [ ] "Not in the other table" checks use `NOT EXISTS`, not `NOT IN`.
- [ ] Survivor rules (`ROW_NUMBER`) have a tie-breaker.
- [ ] Dates use a fixed copy date, not `GETDATE()`.
- [ ] I only read `src`. Nothing was updated or deleted.

## Interview questions: the way migration interviews actually ask them

Nobody in a CRM migration interview asks "what is a JOIN?". They describe a problem from a real project and watch how you think. Each answer below is short enough to say out loud, followed by the follow-up the interviewer usually asks next.

**1. "Source has 609,999 customers. After the load, Dataverse has 596,850. Walk me through finding the gap."**

I don't guess; I count at every stage. First the source, then staging after cleaning, then what the load tool sent, then the target. The gap will sit between two of those counts. Here, 13,110 of the gap is expected: those are the duplicates we merged on purpose. For the rest, I LEFT JOIN staging to the load results on the legacy key and look at the rows with no match, then read the error log for those rows.

*Follow-up: "Your join says more rows are missing than the error log shows."* Then the join is lying, not the load. Usually the key doesn't match exactly: trailing spaces, different case, or a number stored as text on one side. I compare with `DATALENGTH` and an exact collation before I trust the result.

**2. "Your GROUP BY shows 9 statuses, but the load fails with 'invalid status'. Why?"**

SQL Server's default collation ignores case and trailing spaces, so `Closed`, `CLOSED` and `closed ` were counted as one group. The load tool compares exactly. I profile with `COLLATE Latin1_General_CS_AS`, which shows the real 25 variants, then trim and standardise them in staging before mapping to the Dataverse choice values.

*Follow-up: "Why not just fix it in the mapping?"* Because the same dirty values will hit every other table that uses status. You clean once, in staging, and the mapping stays simple.

**3. "The business says: don't migrate customers with no activity for 7 years. How do you build that list safely?"**

A customer is inactive only if nothing points to them recently: no loans, no notes, no documents after the cut-off date. I use `NOT EXISTS` for each of those, with one fixed `@AsOf` date so the list doesn't change between runs. Then I check for open loans: an old customer with a running loan must still come across. Finally the business signs off a sample before anything is excluded.

*Follow-up: "Why NOT EXISTS and not NOT IN?"* If the subquery behind `NOT IN` returns even one NULL, `NOT IN` returns no rows at all, and the list comes back empty without any error. `NOT EXISTS` can't be broken by NULLs.

**4. "Two customer records share the same PAN. Which one survives, and what happens to their loans?"**

I pick the survivor with `ROW_NUMBER()`, partitioned by PAN and ordered by the agreed rule, for example the most recently updated record, with the customer ID as a tie-breaker so the result is the same every run. Row 1 survives. The others go into a mapping table, old ID to survivor ID, and every child record (loans, notes, documents) is re-pointed through that table before loading. Nothing is deleted from the source.

*Follow-up: "What if the two records have different mobile numbers?"* That's a business rule, not a SQL decision. I show them a sample of conflicts and they decide: keep the survivor's value, keep the newest, or keep both somewhere.

**5. "It's the Friday before cutover. Your reconciliation query on the 38-million-row audit table never finishes. What do you do?"**

First I stop running `SELECT *` on it. I check what I actually need: usually a count by month or by table, not every row. I filter on an indexed date column, look at the execution plan for a full table scan, and if needed, run it in batches or on a copy outside business hours. And I ask whether this data needs to be reconciled row by row at all, because Dataverse can't load it as real audit history anyway.

*Follow-up: "Would you use NOLOCK to make it faster?"* Only for a rough count on a copy, never for the numbers I sign off. NOLOCK can read rows twice or miss them.

**6. "After go-live, loans submitted on 31 March show as 1 April in Dataverse. Why?"**

The legacy system stored local time without a time zone. Dataverse stores date-time columns in UTC and shows them in the user's time zone, so a value can shift by a day on either side of midnight. For values that are really dates, like a submission date, the Dataverse column should be Date Only, and I load the date itself, not a time. For true date-times, I convert from India time to UTC in staging.

*Follow-up: "How would you catch this before go-live?"* Compare a sample of dates near midnight between source and target in the mock migration. Off-by-one dates are invisible in totals.

**7. "Customer names show as ???? in staging. What happened?"**

Somewhere the text went through a `varchar` column or a non-Unicode file, and characters outside that code page were replaced with question marks. The fix is `nvarchar` in staging, Unicode files for extracts, and the `N'...'` prefix in queries. Once the data is stored as `????`, it can't be recovered: you re-extract from the source.

**8. "How do you prove to the business that every loan arrived correctly?"**

Counts alone aren't proof. I show three things: row counts by product and status in the source and the target; total loan amounts by product, which must match to the rupee; and a random sample of records compared field by field. Anything left out on purpose, such as duplicates or excluded customers, is listed with a reason, so the numbers add up exactly.

**9. Quick-fire round (they often finish with these):**

- **COUNT(\*) vs COUNT(column)?** Rows vs non-empty values. The difference is your number of blanks.
- **WHERE vs HAVING?** WHERE filters rows before grouping; HAVING filters the groups after.
- **INNER vs LEFT JOIN in a migration?** LEFT, whenever you need to see what doesn't match. INNER hides the orphans.
- **CTE vs temp table?** A CTE exists only inside one query and is good for readable steps. A temp table is stored for the session, so you can index it and reuse it across several queries.

## Simple rule to remember

**Look before you count, count before you join, prefer NOT EXISTS, and never trust a group of text until you've compared it exactly.**

## Next in the series

**Part 2: Mapping legacy data to Dataverse.** Fields, option sets, lookups, and what to do with 875,749 loans owned by people who left the bank.
