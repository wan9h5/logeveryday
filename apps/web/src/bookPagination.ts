import { getSchema, type JSONContent } from '@tiptap/react'
import { DOMSerializer, type Node as JournalNode } from '@tiptap/pm/model'
import { DailyJournal } from './DailyJournal'
import { journalDocumentExtensions } from './journalExtensions'

const schema = getSchema([...journalDocumentExtensions, DailyJournal])
const serializer = DOMSerializer.fromSchema(schema)
const stampFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

function plainText(block: JSONContent): string {
  if (block.type === 'hardBreak') return '\n'
  return block.text ?? block.content?.map(plainText).join('') ?? ''
}

function bookNode(block: JSONContent) {
  try {
    return schema.nodeFromJSON(block)
  } catch {
    const text = plainText(block)
    return schema.nodes.paragraph.create(null, text ? schema.text(text) : undefined)
  }
}

function readStamp(value: unknown) {
  if (typeof value !== 'string') return null
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? date : null
}

function makeTime(date: Date, label = '') {
  const time = document.createElement('time')
  time.dateTime = date.toISOString()
  time.textContent = label + stampFormat.format(date)
  return time
}

function renderBlock(node: JournalNode, showStamp = true) {
  const element = document.createElement('div')
  element.className = 'book-block'
  element.append(serializer.serializeNode(node))

  const created = showStamp ? readStamp(node.attrs.journalTime) : null
  if (created) {
    const stamps = document.createElement('div')
    stamps.className = 'book-stamps'
    stamps.append(makeTime(created))
    const updated = readStamp(node.attrs.journalUpdatedAt)
    if (updated) stamps.append(makeTime(updated, '更新于 '))
    element.append(stamps)
  }
  return element
}

function isBlank(node: JournalNode) {
  return node.type.name === 'paragraph' && !node.textContent.trim() && !node.attrs.journalTime
}

function splitToFit(block: JournalNode, gauge: HTMLDivElement) {
  const boundaries: number[] = []
  block.forEach((child, offset) => {
    if (block.isTextblock && child.isText) {
      let position = offset
      for (const character of child.text ?? '') {
        position += character.length
        boundaries.push(position)
      }
    } else {
      boundaries.push(offset + child.nodeSize)
    }
  })
  boundaries.pop()

  let lower = 0
  let upper = boundaries.length - 1
  let lastFit = -1
  while (lower <= upper) {
    const middle = Math.floor((lower + upper) / 2)
    const candidate = renderBlock(block.cut(0, boundaries[middle]), false)
    gauge.append(candidate)
    const fits = gauge.scrollHeight <= gauge.clientHeight
    candidate.remove()
    if (fits) {
      lastFit = middle
      lower = middle + 1
    } else {
      upper = middle - 1
    }
  }
  if (lastFit < 0) return null

  const cut = boundaries[lastFit]
  let tail = block.cut(cut)
  if (block.type.name === 'orderedList') {
    tail = block.type.create({ ...block.attrs, start: (block.attrs.start ?? 1) + lastFit + 1 }, tail.content)
  }
  return { head: renderBlock(block.cut(0, cut), false), tail }
}

export function paginateBook(content: JSONContent, gauge: HTMLDivElement) {
  const pages: string[] = []
  const blocks = (content.content ?? []).map(bookNode)
  while (blocks.length && isBlank(blocks[blocks.length - 1])) blocks.pop()
  gauge.replaceChildren()

  const finishPage = () => {
    if (gauge.childElementCount) pages.push(gauge.innerHTML)
    gauge.replaceChildren()
  }

  for (const block of blocks) {
    if (isBlank(block)) {
      if (!gauge.childElementCount) continue
      const blank = renderBlock(block)
      gauge.append(blank)
      if (gauge.scrollHeight > gauge.clientHeight) blank.remove()
      continue
    }

    let remaining = block
    while (true) {
      const element = renderBlock(remaining)
      gauge.append(element)
      if (gauge.scrollHeight <= gauge.clientHeight) break
      element.remove()

      if (gauge.childElementCount) {
        finishPage()
        continue
      }

      const split = splitToFit(remaining, gauge)
      if (!split) {
        // Keep an indivisible, oversized record readable on its own leaf.
        gauge.append(element)
        finishPage()
        break
      }
      gauge.append(split.head)
      finishPage()
      remaining = split.tail
    }
  }
  finishPage()
  return pages
}
