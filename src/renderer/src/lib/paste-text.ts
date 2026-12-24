// Pure classification of pasted plain text, shared by the Format canvas
// (milkdown/paste-plugin.ts) and Source mode (components/SourceEditor.tsx).

// Deliberately limited to schemes that are safe to turn into a clickable link
// without asking. A `javascript:`/`file:` string stays ordinary text.
const LINKABLE_URL = /^(?:https?:\/\/|mailto:)[^\s<>]+$/i

/** The pasted text as a link target, or null unless it is exactly one URL. */
export function asPastedUrl(text: string): string | null {
  const trimmed = text.trim()
  return LINKABLE_URL.test(trimmed) ? trimmed : null
}

// Each pattern needs syntax that ordinary prose does not produce by accident.
// The cost of a false negative is what the app did before (literal text); the
// cost of a false positive is text silently restructured, so weak signals are
// excluded on purpose: a lone `*`, `_snake_case_`, `#hashtag`, `a | b`.
const MARKDOWN_SIGNALS: readonly RegExp[] = [
  /^ {0,3}#{1,6}[ \t]+\S/m, // heading
  /^[ \t]*[-*+][ \t]+\S/m, // bullet or task item
  /^[ \t]*\d{1,9}[.)][ \t]+\S/m, // ordered item
  /^ {0,3}>[ \t]?\S/m, // blockquote
  /^ {0,3}(?:```|~~~)/m, // code fence
  /^[ \t]*\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)+\|?[ \t]*$/m, // table delimiter row
  /\*\*[^\s*](?:[^\n]*?[^\s*])?\*\*/, // bold
  /~~[^\s~](?:[^\n]*?[^\s~])?~~/, // strikethrough
  /`[^`\n]+`/, // inline code
  /!?\[[^\]\n]*\]\([^)\s]+(?:[ \t]+"[^"\n]*")?\)/, // link or image
  /^<!--[ \t]*(?:pagebreak|toc)[ \t]*-->[ \t]*$/im // this app's own markers
]

/** Whether plain text is recognisably Markdown source rather than prose. */
export function looksLikeMarkdown(text: string): boolean {
  return MARKDOWN_SIGNALS.some((pattern) => pattern.test(text))
}

// Office apps and spreadsheets put a rendered PICTURE of the copied text or
// cells on the clipboard next to the real content. The picture must only win
// when there is no real content to paste. A browser's "Copy image" does add
// HTML, but nothing in it except the <img> itself.
function hasTextualContent(data: DataTransfer): boolean {
  if (data.getData('text/plain').trim() !== '') return true
  const html = data.getData('text/html')
  if (html === '') return false
  const body = new DOMParser().parseFromString(html, 'text/html').body
  return (body.textContent ?? '').trim() !== '' || body.querySelector('table') !== null
}

/**
 * The image files a paste is genuinely about, renamed so they land in the
 * document's folder under a recognisable name: every browser calls a pasted
 * screenshot `image.png`. Existing files are never overwritten; the main
 * process numbers a colliding name.
 */
export function pastedImageFiles(data: DataTransfer | null): File[] {
  if (!data) return []
  const images = Array.from(data.files).filter((file) => file.type.startsWith('image/'))
  if (images.length === 0 || hasTextualContent(data)) return []
  return images.map((file) => {
    if (!/^image\.\w+$/i.test(file.name)) return file
    const extension = file.name.slice(file.name.lastIndexOf('.'))
    return new File([file], `pasted-image${extension}`, { type: file.type })
  })
}
