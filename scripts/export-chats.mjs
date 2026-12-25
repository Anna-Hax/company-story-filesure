// Copies every Claude Code session for this project into ai-chats/.
// raw/ holds full copies. The .md files are a readable view of the same chats.
// The only change made is that the user's email is replaced with [email removed].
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

function block(b) {
  if (b.type === 'text') return foldPastes(b.text)
  if (b.type === 'tool_use') return details(`Tool call: ${b.name}`, JSON.stringify(b.input, null, 2))
  if (b.type === 'tool_result') {
    const parts = Array.isArray(b.content) ? b.content : [{ type: 'text', text: String(b.content ?? '') }]
    return details('Tool result', parts.map((p) => (p.type === 'text' ? p.text : `[${p.type}, see raw file]`)).join('\n'))
  }
  if (b.type === 'image') return '[image, see raw file]'
  return ''
}

function toMarkdown(file) {
  const lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean)
  const md = [`# Chat ${path.basename(file, '.jsonl')}`]
  let bad = 0
  for (const line of lines) {
    let e
    try { e = JSON.parse(line) } catch { bad++; continue }
    if (!['user', 'assistant'].includes(e.type) || !e.message) continue
    const c = e.message.content
    const blocks = typeof c === 'string' ? [{ type: 'text', text: c }] : c || []
    const body = blocks.map(block).filter(Boolean).join('\n\n')
    if (!body) continue
    const isTool = blocks.some((b) => b.type === 'tool_result')
    const who = e.type === 'assistant' ? 'Claude' : isTool ? 'Tool' : e.isMeta ? 'Added by Claude Code' : 'User'
    md.push(`## ${who}\n\n_${e.timestamp || ''}_\n\n${body}`)
  }
  if (bad) md.push(`Note: ${bad} lines could not be read. See the raw file.`)
  return md.join('\n\n') + '\n'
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
  fs.writeFileSync(to, redact(fs.readFileSync(from, 'utf8'), emails))
  fs.writeFileSync(path.join(out, rel.replace(/[\\/]/g, '_').replace(/\.jsonl$/, '.md')), toMarkdown(to))
  count++
}
console.log(`Saved ${count} chat file(s) to ${out}`)
