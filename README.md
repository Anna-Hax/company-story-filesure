# Paper Trail

A page that turns one company's filings into a story a business owner can follow year by year. Built for the FileSure take-home project, around the filings of the made-up company Tarangini Packaging Private Limited.

**Live page:** https://company-story-filesure-eight.vercel.app

## The problem it solves

A company files forms every year. The raw list is hard to read for three reasons.

| Problem | What the page does |
| --- | --- |
| The list has no story. Accounts, loans and directors are all mixed together. | Puts everything on one path, year by year. The path is as wide as that year's sales. |
| The numbers do not compare. One year is in rupees, another in lakhs, another in crores. | Converts all of them to one unit before comparing. |
| The data has mistakes, and they are easy to miss. | Finds them, shows them at the year they belong to, and says what was done. |

The page never picks an answer that the file does not give. Every line is one of three things: a filed fact, a calculation from filed numbers, or a gap that is named as a gap.

### What it found in the Tarangini file

| Problem in the data | How it is handled |
| --- | --- |
| `S1081` is in the file twice, with the date written in two ways | Counted once |
| 2021-22 accounts were filed again, marked "Revised" | The revised ones are used, and both are shown |
| 2023-24 sales are 8.91 lakhs, between ₹6.38 crore and ₹11.25 crore | Both readings are shown, lakhs and crores. Neither is used in calculations |
| A loan is marked repaid 204 days before it was registered | Both dates are shown as filed. The page does not say if the loan is open |
| No accounts for 2020-21 | The path is dotted there, and the next year is compared with 2019-20 |
| No annual return for six of the nine years | Shareholder numbers are shown only for the years that have one |
| Accounts are in rupees, lakhs and crores | All converted to one unit |
| Filings are not in date order | Sorted by the date filed |

## How it works inside

Everything runs in the browser. There is no server, no AI call, and no file is uploaded.

```mermaid
flowchart TD
  A["Filings file (JSON)"] --> B["read.ts: can it be opened?"]
  B -- "empty, broken or no filings" --> X["A plain message says what is wrong"]
  B -- "yes" --> C["clean.ts: read each value"]
  C -- "one meaning" --> D["Same value, one way of writing"]
  C -- "two meanings" --> U["Left unread and marked"]
  D --> E["story.ts: checks, maths and text"]
  U --> E
  E --> F["plan.ts: split the years into stops"]
  F --> G["Road.tsx: the path"]
  F --> H["Scenes.tsx: a drawing for each stop"]
  F --> I["Notes, chart and questions"]
```

### From the filings to a year

This is how the page decides if a year can be used in calculations.

```mermaid
flowchart TD
  A["One financial year"] --> B{"Any accounts?"}
  B -- "no" --> M["Missing: dotted path, a question is asked"]
  B -- "one set" --> R{"Can sales and profit be read?"}
  B -- "more than one" --> V{"Is the last one marked Revised?"}
  V -- "yes" --> R
  V -- "no" --> U["Unclear: every reading shown, none used"]
  R -- "no" --> U
  R -- "yes" --> J{"20 times away from the years on both sides?"}
  J -- "yes" --> U
  J -- "no" --> K["Used in calculations"]
```

When a year is 20 times away, the page also tries the other units. It offers one as a second reading only if the result lands within 5 times of the years on both sides. These two limits, 20 and 5, are choices made for this page and can be changed at the top of `story.ts`.

### The rules

There are 43 rules, and all of them are fixed code. The same file always gives the same story.

```mermaid
flowchart LR
  A["7 cleaning rules"] --> B["19 checks"]
  B --> C["11 calculations"]
  B --> D["6 kinds of question"]
  C --> D
```

- **Cleaning** reads different ways of writing the same value. The table is below.
- **Checks** find repeats, conflicts, missing filings, wrong units, unclear dates, and loans or directors that do not match.
- **Calculations** are simple sums on filed numbers, such as profit divided by sales. "Costs" always means sales less profit, because the file does not give costs.
- **Questions** come from gaps. If a year has no accounts, the page asks what sales and profit were in that year.

### What the reader goes through

```mermaid
stateDiagram-v2
  [*] --> Film: first visit
  [*] --> Choice: seen before, or less motion
  [*] --> Story: link to a year
  Film --> Choice: ends or is skipped
  Choice --> Building: sample or own file
  Choice --> Choice: file cannot be read
  Building --> Story: 5 seconds or skipped
  Story --> Building: another file
```

### Where things are

| Folder | What it does |
| --- | --- |
| `src/lib` | Reading, cleaning, checks, maths and the text of the story. No page code, so it is easy to test. |
| `src/road` | The path. `shape.ts` works out its width, `paint.ts` draws it, `Scenes.tsx` draws each stop from the filed numbers and names. |
| `src/intro` | The opening film, the file choice and the company building |
| `src/components` | The chart, the filing window, the questions and the list of filings |
| `tests` | Checks for the rules, the path and every file in `samples` |

There is no 3D or animation library. The drawings are lines worked out from the data. When a device asks for less motion, everything is shown finished.

## Cleaning rules

A rule may change how a value is written, never what it says. Open any filing to see the filed value and how the page shows it.

| Value | Read as the same thing | Left unread and marked |
| --- | --- | --- |
| Date | `2019-10-29`, `29/10/2019`, `29 Oct 2019` | `05/10/2019`, because it could be May or October |
| Financial year | `2016-17`, `2016-2017`, `FY 2016-17` | `2017`, `FY17` |
| Unit | `lakhs`, `Lacs`, `Rs. in Lakhs`, `Cr` | anything else, such as `millions` |
| Number | `1840000`, `"18,40,000"`, `"(3.1)"` for a loss, `Nil` for zero | `1,5`, or a number whose unit goes against the filing |
| Name | `MEERA JOSHI`, `Mr. Meera Joshi`, `Pvt Ltd` | nothing, names in mixed letters stay as filed |
| Field and form names | any capitals, spaces or dashes | a different word, such as `turnover` for `revenue` |
| Revised accounts | a note that says only `Revised` | `Not revised`, `To be revised` |

The page writes money as full rupees below one lakh, then lakh, then crore, with at most two decimals. Dates look like 29 Oct 2019 and years like 2018-19.

## Why it also opens other files

The page is made for the Tarangini filings. The same rules also run on another company's file in the same format, which shows that nothing about Tarangini is written into the code. It is also how to see what the page does when a file is empty, wrong or very long.

The `samples` folder has made-up companies for this: steady growth, falling sales, messy typing, many problems, no accounts, 45 years with a very long name, a cut-off file, an empty list, and field names the page does not know.

## What it does not do

- It does not understand different field names, such as `turnover` for `revenue`. It says it does not know those filings.
- It does not give reasons for a loss or a gap. The file does not have them, so the page asks instead.
- It only finds the kinds of problems it has a check for.

## Run it

```
npm install
npm run dev
npm test
```

## AI chats

All AI chats for this project are in [`ai-chats`](ai-chats).

- The `.md` files have every message I wrote and every reply, word for word. Tool calls are left out so the chat is easy to read.
- The `raw` folder has the full sessions, with every tool call and its result. Only the picture data of screenshots is left out, because it made the file too big for GitHub.

My email address was removed from both. No message was changed or taken out.

To export them again, run `node scripts/export-chats.mjs`.
