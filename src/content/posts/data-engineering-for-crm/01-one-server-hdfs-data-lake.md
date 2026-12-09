---
title: "Data Engineering for CRM People (Part 1): When One Server Isn't Enough, HDFS and the Data Lake"
description: "Why big data needs many machines, how HDFS splits, copies and finds a file, why the block size is 128 MB, and why most teams now use ADLS Gen2 or S3 instead. Explained for Dynamics 365 people, with a lab and interview questions."
series: data-engineering-for-crm
part: 1
pubDate: 2026-12-09
cover: /covers/de-part1.png
tags: [Data Engineering, HDFS, Data Lake, ADLS Gen2, Dataverse, Dynamics 365]
---

*Part 1 of my series Data Engineering for CRM People. No data engineering knowledge needed. If you know Dynamics 365, you already know more of this than you think.*

> **Split the data. Copy it. Send the code to where it lives.**

## The story: "Every loan since 2014"

The lending bank from my CRM Data Migration series went live on Dynamics 365 a year ago. Loans, customers and repayments all live in Dataverse now, and the business is happy.

Then the risk team sends one message:

**"Show me missed EMIs by branch, for every loan since 2014. Every month."**

That's around 2 TB of repayment history, and it grows every day.

You try the obvious things. An Advanced Find times out. An export to Excel stops at 1,048,576 rows. A SQL Server copy on one big server works, but the report takes hours, and nobody wants to explain what happens when that one server's disk fails.

Dataverse is built for one loan at a time: open it, update it, save it in under a second. It was never built to read ten years of loans at once. That's a different job, and it needs a different kind of system.

This part explains that system from the ground up. By the end you'll be able to:

- explain why one server stops being enough, and what "scale out" means,
- describe how HDFS stores a file across many machines,
- explain why the default block size is 128 MB,
- say what happens when a machine dies, and answer the Secondary NameNode question correctly,
- explain why most teams now use ADLS Gen2 or Amazon S3 instead of HDFS,
- run the basic HDFS commands yourself.

## The change in thinking

In CRM you think in **records**. One customer, one loan, one form, one save.

In data engineering you think in **datasets**. All customers, all loans, all repayments, read together to answer one question.

| In CRM you ask | In data engineering you ask |
| --- | --- |
| What's the status of loan L-2041? | How many loans missed an EMI last month, by branch? |
| Update this customer's phone number | Recalculate the risk score for all 600,000 customers tonight |
| Show me my open cases | Show me 10 years of cases, grouped by product and month |

The first column needs a fast database. The second needs many machines working together.

## Words you need first

| Word | What it means | Dynamics 365 equivalent you already know |
| --- | --- | --- |
| **Cluster** | A group of machines working as one system | An environment (many servers you never see) |
| **Node** | One machine in the cluster | One server behind your environment |
| **HDFS** | Hadoop Distributed File System: stores files across many nodes | Dataverse storage, but for files, not rows |
| **Block** | One piece of a file, 128 MB by default | A batch in a migration package |
| **NameNode** | The master: knows where every block is, holds no data | Dataverse metadata (table definitions, not rows) |
| **DataNode** | A worker that stores the actual blocks | The database that holds the rows |
| **Replica** | A copy of a block on another node | Redundant storage Microsoft keeps for you |
| **Data lake** | Cheap storage for huge amounts of raw files | Where Synapse Link exports your Dataverse tables |

## Step 1: Why one server stops being enough

Data becomes "big" when one machine can't keep up with it. People describe this with three Vs:

- **Volume:** too much data to store or process on one machine.
- **Velocity:** data arriving faster than one machine can handle (payments, clicks, sensor readings).
- **Variety:** not just tables, but JSON, logs, PDFs and images too.

When a system gets too slow, there are only two ways to grow:

**Scale up (vertical):** buy a bigger server, with more CPU, more RAM and more disk. It's simple, and nothing in your code changes. But there's a ceiling (the biggest server you can buy), the price rises much faster than the power, and if that one machine fails, everything stops.

**Scale out (horizontal):** add many ordinary machines and split the work between them. There's no fixed ceiling: need more power, add more machines. And losing one machine doesn't stop the others.

If you've run SSIS packages in parallel to load a huge migration, you've already used the scale-out idea: split the data into chunks and load them side by side.

Every big data system scales out. That means every big data system has to answer two questions:

1. **How do we store data across many machines?** (distributed storage: this part)
2. **How do we process data across many machines?** (distributed processing: the next part)

## Step 2: How HDFS stores a file

![How HDFS stores a 500 MB loan file: split into 128 MB blocks, mapped by the NameNode, stored with 3 copies across two racks](/images/de-part1-hdfs-storage.png)

HDFS has two kinds of machines:

- **One NameNode (the master).** It holds only the map: which blocks make up each file, and which DataNodes hold each block.
- **Many DataNodes (the workers).** They hold the actual blocks.

Take one 500 MB file of loan repayments, `loans.csv`, on a cluster with 4 DataNodes.

**Why not store it whole on one DataNode?** Because then one machine does all the work while the other three sit idle. That's the one-big-server problem again.

**So HDFS splits it into blocks of 128 MB:**

| Block | Size |
| --- | --- |
| Block 1 | 128 MB |
| Block 2 | 128 MB |
| Block 3 | 128 MB |
| Block 4 | 116 MB |

The last block is only as big as the data left over. HDFS doesn't pad it to 128 MB, so no space is wasted.

The blocks are spread across the DataNodes, and the NameNode writes down where each one went. A 1 GB file (1,024 MB) becomes 8 blocks. One DataNode can hold blocks from many files.

**Reading the file back:**

1. The client asks the NameNode: "Where is `loans.csv`?"
2. The NameNode checks its map and returns the location of each block.
3. The client reads the blocks directly from the DataNodes, several at the same time.

The data never passes through the NameNode. It only gives directions, like the index page of a book: the index tells you the page number, and you read the page yourself.

## Step 3: Why the block size is 128 MB

Block size is a trade-off between parallelism and the NameNode's workload. Take a 1 GB file:

| Block size | Blocks for 1 GB | What happens |
| --- | --- | --- |
| 32 MB | 32 | More parallel work, but the NameNode tracks 4 times as many entries |
| 64 MB | 16 | More parallel work, heavier NameNode |
| **128 MB (default)** | **8** | **The balance point** |
| 256 MB | 4 | Lighter NameNode, less parallel work |
| 512 MB | 2 | Lightest NameNode, very little parallel work |

Every block is one entry in the NameNode's memory. Smaller blocks mean more machines can work at once, but the NameNode has to remember far more. Bigger blocks lighten the NameNode, but fewer machines get a share of the work.

## Step 4: What happens when a machine dies

**When a DataNode dies:** every block is stored 3 times by default (the replication factor), on different DataNodes. If one DataNode dies, readers use another copy, and HDFS quietly makes a new copy elsewhere to get back to 3.

**Racks:** a rack is a group of servers in one place, sharing power and network. If all 3 copies sat on one rack, one power failure would take out all of them. So HDFS places them carefully: one copy on one rack, and the other two on a different rack. That survives a whole rack going down without sending every copy across the slower link between racks.

**When the NameNode dies:** without the map, nobody can find any block. This is where many people (and many tutorials) get it wrong:

- The **Secondary NameNode** is NOT a backup that takes over. Its job is housekeeping: it regularly merges the NameNode's change log into a fresh checkpoint so restarts are fast.
- Taking over is the job of a **Standby NameNode**, in a High Availability setup. It stays in sync with the active NameNode and takes over when it fails.

**When the NameNode gets too big:** on very large clusters, one NameNode can't hold all the metadata in memory. **NameNode Federation** splits the namespace across several NameNodes, each managing part of it.

**Not all disk is HDFS.** Each DataNode keeps some space for local use. If 3 DataNodes have 10 TB each and keep 1 TB local, the cluster has 27 TB of HDFS space, not 30 TB. And with 3 copies of everything, that's about 9 TB of actual data.

## Step 5: HDFS vs the cloud data lake

![The same 2 TB of loan history on one server, an HDFS cluster and a cloud data lake](/images/de-part1-three-ways.png)

HDFS solved the one-server problem, but it has one big catch: **storage and compute are tied together.** The disks belong to the cluster's machines.

- Need more storage? You buy more machines, and pay for their CPUs too.
- Delete the cluster (which is exactly what you do with cloud clusters to save money) and the HDFS data goes with it.
- A second cluster can't simply read the first cluster's data.

Cloud data lakes fix this by **separating storage from compute**:

- **Azure: ADLS Gen2** (Azure Data Lake Storage Gen2)
- **AWS: Amazon S3**

They're object storage: each file is an object with an ID, its content and metadata (who can access it, what kind of data it is). The storage lives on its own. A Databricks cluster starts, reads the data, writes results, and shuts down. You pay for storage all the time, but for compute only while the job runs. And any number of clusters can read the same files.

| | HDFS | ADLS Gen2 / Amazon S3 |
| --- | --- | --- |
| Type | Distributed file system, data stored as blocks | Object storage: ID, content and metadata |
| Cluster deleted | Data goes with it | Data stays in the lake |
| Storage and compute | Tied together | Separate: pay for each on its own |
| Who can read it | Only that cluster | Any number of clusters |

The ideas from HDFS don't disappear in the cloud, though. Spark still splits files into pieces and reads them in parallel, and the cloud service still keeps copies for you. That's why HDFS is still worth learning, and still asked about in interviews.

## Where Dynamics 365 fits

Back to the risk team's request. Here's how the bank would actually answer it:

1. **Azure Synapse Link for Dataverse** continuously exports the loan, customer and repayment tables from Dataverse into **ADLS Gen2**.
2. A **Databricks** (Spark) job reads 10 years of files in parallel, joins them and calculates missed EMIs by branch.
3. The result lands back in the lake, ready for **Power BI**.
4. Dataverse stays fast for the loan officers, because the heavy reading never touches it.

The bridge from CRM to the lakehouse already exists. Dataverse does what it's good at, one loan at a time, and the lake does what it's good at, all loans at once.

## Set up your lab

You need any Hadoop environment: a cloud practice lab, or a single-node Hadoop setup in Docker on your laptop. Log in to the gateway node (the machine that connects you to the cluster) and open a terminal.

Two home folders to remember:

- **Local (Linux):** `/home/<username>`
- **HDFS:** `/user/<username>`

### Part A: Linux basics

```bash
pwd                         # where am I?
mkdir loanlab && cd loanlab
vi loans.txt                # add a few lines, e.g. L001,Hyderabad,EMI_MISSED
cat loans.txt               # show the file
ls -ltr                     # long list: permissions, owner, size, date
head loans.txt              # first 10 lines
tail loans.txt              # last 10 lines
grep MISSED loans.txt       # lines containing MISSED
cp loans.txt loans_copy.txt
mv loans_copy.txt old_loans.txt
du -sh .                    # disk space used here
```

### Part B: HDFS commands

HDFS commands look like Linux commands with `hadoop fs` (or `hdfs dfs`) in front.

```bash
hadoop fs -ls /                                         # root of HDFS
hadoop fs -mkdir -p /user/<username>/loanlab/raw        # nested folders in one go
hadoop fs -put loans.txt /user/<username>/loanlab/raw   # local to HDFS
hadoop fs -copyFromLocal old_loans.txt /user/<username>/loanlab/raw
hadoop fs -ls /user/<username>/loanlab/raw
hadoop fs -cat /user/<username>/loanlab/raw/loans.txt
hadoop fs -cp /user/<username>/loanlab/raw/loans.txt /user/<username>/loanlab/backup.txt
hadoop fs -mv /user/<username>/loanlab/backup.txt /user/<username>/loanlab/raw/
hadoop fs -get /user/<username>/loanlab/raw/loans.txt ./from_hdfs.txt   # HDFS to local
hadoop fs -copyToLocal /user/<username>/loanlab/raw/old_loans.txt .
```

### Part C: See the blocks for yourself

```bash
hdfs fsck /user/<username>/loanlab/raw/loans.txt -files -blocks -locations
hadoop fs -du -h /user/<username>/loanlab/raw
```

`fsck` shows how many blocks your file has, how many copies of each, and which DataNodes hold them. Upload a bigger file (a few hundred MB) and run it again: you'll see one entry per 128 MB block.

## Break it on purpose: four traps

**1. Mixing up local and HDFS paths.** `put` and `copyFromLocal` go from local to HDFS. `get` and `copyToLocal` go from HDFS to local. Run `put` with an HDFS path as the source and you'll get "No such file or directory", because it's looking on your local disk.

**2. Expecting HDFS to see local files.** `ls` on the gateway node and `hadoop fs -ls` show two different worlds. A file you created with `vi` doesn't exist in HDFS until you `put` it there.

**3. Forgetting `-p` on mkdir.** `hadoop fs -mkdir /user/<username>/a/b` fails if `a` doesn't exist yet. `-p` creates every missing folder on the way.

**4. Using `chmod 777` to fix a permission error.** It works, by giving everyone full access. Fine in a lab, a security finding in production.

## Day 2: what goes wrong after go-live

### 1. "The cluster has plenty of disk, but the NameNode is out of memory"

**What's happening:** someone loaded millions of tiny files, such as one small JSON file per loan event. Every file, folder and block takes memory in the NameNode (roughly 150 bytes each), no matter how small the file is. Millions of 2 KB files can exhaust the NameNode while the disks are nearly empty. This is the **small-files problem**.

**How to handle it:** combine small files into bigger ones before or after landing them, and design pipelines to write fewer, larger files. In the cloud, the same problem shows up as slow Spark jobs, which is why table formats like Delta Lake have commands to compact files.

### 2. "We deleted the cluster over the weekend and the data is gone"

**What's happening:** the team used HDFS on a cloud cluster as if it were permanent storage. HDFS lives on the cluster's own disks, so deleting the cluster deleted the data.

**How to handle it:** keep the real data in ADLS Gen2 or S3, and use the cluster's HDFS only for temporary work.

### 3. "One DataNode is full, the others are half empty"

**What's happening:** new DataNodes were added, but existing blocks stay where they were. Over time the old nodes fill up while the new ones sit empty.

**How to handle it:** run the HDFS **balancer**, which moves blocks between DataNodes until disk use is even.

### 4. "A DataNode died, and now we have under-replicated blocks"

**What's happening:** some blocks have only 2 copies until HDFS makes new ones. This is normal for a short while after a failure.

**How to handle it:** check with `hdfs fsck /`. If the count doesn't go down, find out why HDFS can't place new copies (often: not enough DataNodes or disk space left).

## Using AI with HDFS and data lakes

### Where it helps

- Explaining a concept with your own example: "Explain HDFS blocks using a loan repayments file."
- Translating a CRM idea into the data engineering one, and back again.
- Writing and explaining commands you haven't used before.
- Turning your notes into interview questions to practise with.

### Prompts that work

- "I'm a Dynamics 365 developer. Explain how HDFS stores and reads a 500 MB file, step by step, using Dataverse terms where they fit."
- "Give me 5 interview questions on HDFS fault tolerance, with model answers. Then check my answers."
- "What's the difference between the Secondary NameNode and a Standby NameNode? Answer in 3 sentences."

### Where AI goes wrong here

- **The Secondary NameNode myth.** Many AI answers repeat that it "takes over when the NameNode fails". It doesn't. Always check against the Hadoop documentation.
- **Old defaults.** Older answers say the default block size is 64 MB. That was Hadoop 1. It's 128 MB now.
- **"HDFS data is lost when the cluster restarts."** Restarting doesn't delete data. Deleting the cluster does. Precise wording matters in interviews.

Use AI to explain and to quiz you. Check every number and every "always" against the documentation.

## Checklist

- [ ] I can explain scale up vs scale out with an example.
- [ ] I can draw the NameNode, DataNodes and blocks for a 500 MB file.
- [ ] I can explain why 128 MB is the default block size.
- [ ] I know what happens when a DataNode dies, and when the NameNode dies.
- [ ] I can say the difference between the Secondary and Standby NameNode in one sentence.
- [ ] I can explain why teams use ADLS Gen2 or S3 instead of HDFS.
- [ ] I've run `put`, `get` and `fsck` myself.

## Interview questions

**1. Explain HDFS architecture in two minutes.**
A master-worker design. The NameNode holds the metadata: which blocks make up each file and which DataNodes hold them. DataNodes hold the blocks. Files are split into 128 MB blocks, and each block is replicated, 3 copies by default, across DataNodes and racks. A client asks the NameNode for block locations, then reads directly from the DataNodes.

**2. A 1 GB file is stored with default settings. How many blocks, and how much raw disk does it use?**
1,024 MB / 128 MB = 8 blocks. With a replication factor of 3, that's 24 block copies, about 3 GB of raw disk.

**3. Why is the default block size 128 MB? What happens if you change it?**
It balances parallelism against NameNode memory. Smaller blocks give more parallel tasks but many more metadata entries. Larger blocks lighten the NameNode but reduce parallelism.

**4. What's the difference between the Secondary NameNode and a Standby NameNode?**
The Secondary NameNode only checkpoints: it merges the edit log into the file system image so restarts are fast. A Standby NameNode, in a High Availability setup, stays in sync and takes over when the active NameNode fails.

**5. Why do most teams use ADLS Gen2 or S3 instead of HDFS today?**
They separate storage from compute. Data survives when clusters are deleted, you pay for compute only while jobs run, and many clusters can read the same data.

**Architect follow-up:** "When would you still choose HDFS?" On-premises, in regulated environments with an existing Hadoop investment, or where data must stay in your own data centre.

## Simple rule to remember

**Split the data. Copy it. Send the code to where it lives.**

## Next in the series

Part 2: processing data across many machines. We'll take the risk team's report and see how MapReduce, and then Spark, read thousands of blocks in parallel, and why "send the code to the data" is the idea that makes it fast.
