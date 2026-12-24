import { describe, it, expect } from 'vitest'
import { asPastedUrl, looksLikeMarkdown, pastedImageFiles } from './paste-text'

function clipboard(files: File[], data: Record<string, string> = {}): DataTransfer {
  return { files, getData: (type: string) => data[type] ?? '' } as unknown as DataTransfer
}
const png = (name = 'image.png'): File => new File(['x'], name, { type: 'image/png' })

describe('looksLikeMarkdown', () => {
  it.each([
    '# Title',
    'intro\n\n- one\n- two',
    '1. first',
    '> quoted',
    '```js\nx\n```',
    '| a | b |\n|---|:-:|\n| 1 | 2 |',
    'some **bold** text',
    'a [link](https://example.com)',
    'run `pnpm dev`',
    '<!-- pagebreak -->'
  ])('recognises %j', (text) => {
    expect(looksLikeMarkdown(text)).toBe(true)
  })

  it.each([
    'Jane Doe\n12 High Street\nLondon',
    '2 * 3 * 4 = 24',
    'use snake_case_names here',
    '#hashtag and #another',
    'cats | dogs',
    '-5 degrees',
    '3.14 is pi',
    'a ** b ** c'
  ])('leaves %j as prose', (text) => {
    expect(looksLikeMarkdown(text)).toBe(false)
  })
})

describe('asPastedUrl', () => {
  it('accepts a single web or mail address', () => {
    expect(asPastedUrl(' https://example.com/a?b=1 \n')).toBe('https://example.com/a?b=1')
    expect(asPastedUrl('mailto:a@example.com')).toBe('mailto:a@example.com')
  })
  it('rejects other schemes and text that merely contains a URL', () => {
    expect(asPastedUrl('javascript:alert(1)')).toBeNull()
    expect(asPastedUrl('file:///etc/passwd')).toBeNull()
    expect(asPastedUrl('see https://example.com')).toBeNull()
  })
})

describe('pastedImageFiles', () => {
  it('takes a screenshot and gives it a recognisable name', () => {
    expect(pastedImageFiles(clipboard([png()])).map((f) => f.name)).toEqual(['pasted-image.png'])
  })
  it('keeps the real name of a copied file', () => {
    expect(pastedImageFiles(clipboard([png('chart.png')])).map((f) => f.name)).toEqual([
      'chart.png'
    ])
  })
  it('takes a browser "Copy image", whose HTML is only the img', () => {
    const data = { 'text/html': '<meta charset="utf-8"><img src="https://e.com/a.png">' }
    expect(pastedImageFiles(clipboard([png()], data))).toHaveLength(1)
  })
  it('ignores the picture Office adds beside real text or cells', () => {
    expect(pastedImageFiles(clipboard([png()], { 'text/plain': 'a\tb' }))).toEqual([])
    const data = { 'text/html': '<table><tr><td></td></tr></table>' }
    expect(pastedImageFiles(clipboard([png()], data))).toEqual([])
  })
})
