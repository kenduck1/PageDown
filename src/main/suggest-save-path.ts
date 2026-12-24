import { basename, dirname, extname, join } from 'node:path'
import { buildDraftPreview } from './unsaved-drafts'

const MAX_NAME_LENGTH = 60

// Illegal in a Windows filename (a superset of what POSIX forbids), plus
// control characters.
// eslint-disable-next-line no-control-regex
const ILLEGAL_CHARACTERS = /[<>:"/\\|?*\u0000-\u001f]/g
const WINDOWS_RESERVED = /^(?:con|prn|aux|nul|com\d|lpt\d)$/i

/** A document's first line of text as a legal filename stem, or ''. */
function titleAsFileName(content: string): string {
  const title = buildDraftPreview(content, Number.POSITIVE_INFINITY)
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1') // links and images: keep the text
    .replace(/<!--.*?-->|<[^>]*>/g, '')
    .replace(/\\$/, '') // a hard line break
    .replace(/[*`~]|\\(?=[^\w\s])/g, '')
    .replace(ILLEGAL_CHARACTERS, ' ')
    .replace(/\s+/g, ' ')
    .slice(0, MAX_NAME_LENGTH)
    .replace(/^[\s._]+|[\s._]+$/g, '') // no hidden files, no trailing dot
  return WINDOWS_RESERVED.test(title) ? '' : title
}

/**
 * What a save or export dialog should open with: next to the document and
 * named after it when it has a file, otherwise named after its first line.
 */
export function suggestSavePath(
  content: string,
  documentPath: string | null,
  extension: string,
  fallback: string
): string {
  if (documentPath) {
    const stem = basename(documentPath, extname(documentPath))
    return join(dirname(documentPath), `${stem}.${extension}`)
  }
  return `${titleAsFileName(content) || fallback}.${extension}`
}
