# company-story-filesure

A page that turns one made-up company's filings into a story a business owner can understand in a minute. Built for the FileSure take-home project.

## How it works

The page reads `filings.json`, or a file you give it, in the browser. There is no server and nothing is uploaded.

The page opens with a film of about 15 seconds, then asks for a file or the sample, then shows the chosen company's own building for 5 seconds. All of this is in `src/intro` and each part has a Skip button. The film plays once in a visit. A device that asks for less motion goes straight to the choice.

1. `src/lib/clean.ts` holds every cleaning rule, and `src/lib/read.ts` applies them to each filing. It explains in plain words when a file cannot be read.
2. `src/lib/story.ts` removes repeats, uses revised accounts, finds problems and writes the text.
3. `src/road` turns the story into a road with stops.
   - `plan.ts` splits each year into stops and picks a picture for each one from the filings.
   - `shape.ts` works out the road. It is as wide as sales, on one scale, with profit or loss as a strip inside it.
   - `paint.ts` paints it as a bundle of fine lines. It is dotted where accounts are missing and dashed where the file is unclear.
   - `iso.tsx` is a small kit for technical drawings, and `Scenes.tsx` uses it to draw each stop from the filed numbers, names and dates.
4. `src/components` holds the chart, the filing window and the list of all filings.

There is no 3D or animation library to load. Each drawing builds itself once when it comes into view. When a device asks for less motion, everything is shown finished.

Every line on the page is a filed fact, a calculation from filed numbers, or a gap. When the file does not settle something, the page shows each reading and leaves it out of the calculations.

## Cleaning rules

The sample and any other file go through the same rules. A rule may change how a value is written, never what it says. Open any filing to see the filed value and how the page shows it.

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

## Files to try

The `samples` folder has made-up companies that each show a different result: steady growth, falling sales, messy typing, many problems, no accounts, 45 years with a very long name, a cut-off file, an empty list, and field names the page does not know yet.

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
