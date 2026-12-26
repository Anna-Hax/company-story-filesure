// Copies every Claude Code session for this project into ai-chats/.
// The .md files hold the conversation: every message and every reply, word for word, without the tool work.
// raw/ holds the full sessions with every tool call. Only the picture data of screenshots is left out there.
// The user's email is replaced with [email removed] in both.
// Run: node scripts/export-chats.mjs
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const source = path.join(os.homedir(), '.claude', 'projects', root.replace(/[^a-zA-Z0-9]/g, '-'))
const out = path.join(root, 'ai-chats')
const raw = path.join(out, 'raw')

const fence = (text) => {
  const longest = Math.max(2, ...(text.match(/`+/g) || []).map((m) => m.length))
  const marks = '`'.repeat(longest + 1)
  return `${marks}\n${text}\n${marks}`
}
const details = (title, text) => `<details><summary>${title}</summary>\n\n${fence(text)}\n\n</details>`

// Long pasted text is folded so the typed words are easy to see. Nothing is removed.
const foldPastes = (text) =>
  text.replace(/<pasted_content\b[^>]*>\n?([\s\S]*?)\n?<\/pasted_content[^>]*>/g, (_, t) => details('Pasted text, click to open', t))

// Notes that Claude Code adds by itself are folded too, so they are not mistaken for typed words.
const foldNotes = (text) =>
  text.replace(/<(system-reminder|task-notification|local-command-[a-z]+|command-[a-z]+)>\n?([\s\S]*?)\n?<\/\1>/g, (_, name, t) => details(`Added by Claude Code: ${name}`, t))

function toMarkdown(file) {
  const lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean)
  const md = [`# Chat ${path.basename(file, '.jsonl')}`, 'Every message and reply is here word for word. Tool calls and their results are left out, and can be read in the raw folder.']
  let [bad, tools, speaker] = [0, 0, '']
  for (const line of lines) {
    let e
    try { e = JSON.parse(line) } catch { bad++; continue }
    if (!['user', 'assistant'].includes(e.type) || !e.message) continue
    const c = e.message.content
    const blocks = typeof c === 'string' ? [{ type: 'text', text: c }] : c || []
    tools += blocks.filter((b) => b.type === 'tool_use').length
    const words = blocks.map((b) => (b.type === 'text' ? b.text : b.type === 'image' && e.type === 'user' ? '[picture]' : '')).filter(Boolean).join('\n\n')
    if (!words.trim()) continue
    const added = e.type === 'user' && (e.isMeta || e.isCompactSummary)
    const who = e.type === 'assistant' ? 'Claude' : added ? 'Added by Claude Code' : 'User'
    const body = added ? details(e.isCompactSummary ? 'Summary of the chat so far, written when it got too long' : 'Click to open', words) : who === 'User' ? foldNotes(foldPastes(words)) : words
    if (who !== speaker) md.push(`## ${who}\n\n_${e.timestamp || ''}_`)
    speaker = who
    md.push(body)
  }
  md.push(`---\n\n${tools} tool calls were made in this chat.`)
  if (bad) md.push(`Note: ${bad} lines could not be read. See the raw file.`)
  return md.join('\n\n') + '\n'
}

// Screenshots are most of the size of a session, and GitHub does not take files over 100 MB.
function dropPictures(text) {
  const clean = (v) => {
    if (Array.isArray(v)) return v.map(clean)
    if (!v || typeof v !== 'object') return v
    return Object.fromEntries(Object.entries(v).map(([k, x]) =>
      ['data', 'base64'].includes(k) && typeof x === 'string' && x.length > 1000 && /^[A-Za-z0-9+/=\s]+$/.test(x)
        ? [k, `[picture left out, ${Math.round(x.length * 0.75 / 1024)} KB]`]
        : [k, clean(x)]))
  }
  return text.split('\n').map((line) => {
    if (!/"(data|base64)":"[A-Za-z0-9+/=]{1000}/.test(line)) return line
    try { return JSON.stringify(clean(JSON.parse(line))) } catch { return line }
  }).join('\n')
}

// Claude Code adds the account email to each session. Find it there so it is never written in this file.
const escapeRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
function findEmails(texts) {
  const found = new Set()
  for (const t of texts) {
    for (const m of t.matchAll(/user's email address is ([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/gi)) found.add(m[1])
  }
  return [...found]
}
function redact(text, emails) {
  for (const email of emails) {
    const [name, domain] = email.split('@')
    // Dots may be escaped when the address was typed inside a search pattern.
    const domainRe = domain.split('.').map(escapeRe).join('\\\\*\\.')
    text = text
      .replace(new RegExp(`${escapeRe(name)}(@|%40)${domainRe}`, 'gi'), '[email removed]')
      .replace(new RegExp(domainRe, 'gi'), '[email domain removed]')
      .replace(new RegExp(`(?<![A-Za-z0-9])${escapeRe(name)}(?![A-Za-z0-9])`, 'gi'), '[email name removed]')
  }
  return text
}

if (!fs.existsSync(source)) {
  console.error(`No chats found at ${source}`)
  process.exit(1)
}
fs.mkdirSync(raw, { recursive: true })
const files = fs.readdirSync(source, { recursive: true }).filter((f) => f.endsWith('.jsonl'))
const emails = findEmails(files.map((f) => fs.readFileSync(path.join(source, f), 'utf8')))
if (!emails.length) console.warn('Warning: no account email found, so nothing was removed. Check before publishing.')
let count = 0
for (const rel of files) {
  const from = path.join(source, rel)
  const to = path.join(raw, rel)
  fs.mkdirSync(path.dirname(to), { recursive: true })
  fs.writeFileSync(to, redact(dropPictures(fs.readFileSync(from, 'utf8')), emails))
  fs.writeFileSync(path.join(out, rel.replace(/[\\/]/g, '_').replace(/\.jsonl$/, '.md')), toMarkdown(to))
  count++
}
console.log(`Saved ${count} chat file(s) to ${out}`)
