# company-story-filesure

A page that turns one made-up company's filings into a story a business owner can understand in a minute. Built for the FileSure take-home project.

## How it works

The page reads `filings.json` in the browser. There is no server and nothing is uploaded.

1. `src/lib/read.ts` reads the file, dates, years and units. It explains in plain words when a file cannot be read.
2. `src/lib/story.ts` removes repeats, uses revised accounts, finds problems and writes the text.
3. `src/components` shows it.

Every line on the page is a filed fact, a calculation from filed numbers, or a gap. When the file does not settle something, the page shows each reading and leaves it out of the calculations.

## Run it

```
npm install
npm run dev
npm test
```

## AI chats

All AI chats for this project are in [`ai-chats`](ai-chats). The `.md` files are easy to read. The `raw` folder has the full session files.

Only my email address was removed from these chats.

To export them again, run `node scripts/export-chats.mjs`.
