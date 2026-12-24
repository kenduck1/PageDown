import { parserCtx } from '@milkdown/core'
import type { Ctx } from '@milkdown/ctx'
import { Fragment, Slice, type Node, type ResolvedPos } from '@milkdown/prose/model'
import { Plugin, TextSelection, type EditorState, type Transaction } from '@milkdown/prose/state'
import { asPastedUrl, looksLikeMarkdown, pastedImageFiles } from '../lib/paste-text'
import { insertDroppedImages, type DropImageHandlers } from './drop-image'

// Paste handling for the Format canvas. Without this, ProseMirror's default
// inserts plain text verbatim and the serializer then escapes it, so pasting
// `# Title` into a Markdown editor saved `\# Title`; and a pasted screenshot
// did nothing at all.
//
// "Paste and Match Style" stays literal in every case: ProseMirror reports it
// as `plain`, and that is the user's way out of any conversion made here.

function isInsideTableCell($pos: ResolvedPos): boolean {
  for (let depth = $pos.depth; depth > 0; depth--) {
    const name = $pos.node(depth).type.name
    if (name === 'table_cell' || name === 'table_header') return true
  }
  return false
}

function isBlankDocument(doc: Node): boolean {
  return doc.childCount === 1 && doc.firstChild!.isTextblock && doc.firstChild!.content.size === 0
}

/**
 * Parses pasted Markdown with the editor's own parser. Null means "not
 * Markdown, or not something that fits here" and leaves the paste literal.
 */
export function parsePastedMarkdown(ctx: Ctx, text: string, $context: ResolvedPos): Slice | null {
  if (!looksLikeMarkdown(text)) return null
  const parsed = ctx.get(parserCtx)(text.replace(/\r\n?/g, '\n'))
  if (!parsed) return null

  let blocks: Node[] = []
  parsed.forEach((node) => blocks.push(node))
  // Page setup only means anything at the very top of a file. Anywhere else
  // its `---` fences would reparse as a rule and a heading on the next open.
  if (!isBlankDocument($context.doc)) {
    blocks = blocks.filter((node) => node.type.name !== 'frontmatter')
  }
  if (blocks.length === 0) return null

  const onlyParagraph = blocks.length === 1 && blocks[0].type.name === 'paragraph'
  // A GFM cell holds one line of inline content; blocks cannot be saved in it.
  if (isInsideTableCell($context) && !onlyParagraph) return null

  // Open only paragraph edges, so the first and last lines join the text
  // around the caret while a heading or list keeps its own block.
  const openStart = blocks[0].type.name === 'paragraph' ? 1 : 0
  const openEnd = blocks[blocks.length - 1].type.name === 'paragraph' ? 1 : 0
  return new Slice(Fragment.fromArray(blocks), openStart, openEnd)
}

/**
 * A pasted URL links the selected text, or is inserted as a link at a caret.
 * Null when a link is not possible here, or when the selected text is itself
 * a URL (the user is replacing it, not linking it).
 */
export function pasteUrlTransaction(state: EditorState, url: string): Transaction | null {
  const { selection, schema } = state
  const link = schema.marks.link
  if (!link || !(selection instanceof TextSelection)) return null
  const { $from, $to, from, to, empty } = selection
  if (!$from.sameParent($to) || !$from.parent.type.allowsMarkType(link)) return null
  const inlineCode = schema.marks.inlineCode
  const isCode = empty
    ? !!inlineCode?.isInSet(state.storedMarks ?? $from.marks())
    : !!inlineCode && state.doc.rangeHasMark(from, to, inlineCode)
  if (isCode) return null

  const mark = link.create({ href: url })
  if (empty) {
    const marks = mark.addToSet(state.storedMarks ?? $from.marks())
    return state.tr.insert(from, schema.text(url, marks)).removeStoredMark(link).scrollIntoView()
  }
  if (asPastedUrl(state.doc.textBetween(from, to))) return null
  return state.tr.removeMark(from, to, link).addMark(from, to, mark).scrollIntoView()
}

// VS Code always adds syntax-coloured HTML to the clipboard, which would
// otherwise win over the Markdown source it was generated from.
function isMarkdownFromVsCode(data: DataTransfer): boolean {
  const raw = data.getData('vscode-editor-data')
  if (raw === '') return false
  try {
    const { mode } = JSON.parse(raw) as { mode?: unknown }
    return mode === 'markdown' || mode === 'plaintext'
  } catch {
    return false
  }
}

export function createPastePlugin(ctx: Ctx, handlers: DropImageHandlers): Plugin {
  // handlePaste is not told whether this is a match-style paste, but
  // clipboardTextParser is, and ProseMirror runs it first for one.
  let literalPaste = false

  return new Plugin({
    props: {
      handleDOMEvents: {
        paste: () => {
          literalPaste = false
          return false
        }
      },
      // Records the flag only. The Markdown slice is not returned from here
      // because ProseMirror re-opens whatever this returns as far as it will
      // go, which can dissolve the first list item into the caret's paragraph.
      clipboardTextParser: (_text, _$context, plain) => {
        literalPaste = plain
        // A falsy result means "use the default parser"; the published type
        // does not admit it.
        return null as unknown as Slice
      },
      handlePaste: (view, event) => {
        const data = event.clipboardData
        const { $from } = view.state.selection
        if (!data || literalPaste || $from.parent.type.spec.code) return false

        const images = pastedImageFiles(data)
        if (images.length > 0) {
          void insertDroppedImages(view, ctx, view.state.selection.to, images, handlers)
          return true
        }

        const text = data.getData('text/plain')
        const url = asPastedUrl(text)
        const linkTr = url && pasteUrlTransaction(view.state, url)
        if (linkTr) {
          view.dispatch(linkTr.setMeta('paste', true))
          return true
        }

        if (data.getData('text/html') !== '' && !isMarkdownFromVsCode(data)) return false
        const slice = parsePastedMarkdown(ctx, text, $from)
        if (!slice) return false
        view.dispatch(view.state.tr.replaceSelection(slice).scrollIntoView().setMeta('paste', true))
        return true
      }
    }
  })
}
