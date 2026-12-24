import { describe, it, expect } from 'vitest'
import { join } from 'node:path'
import { suggestSavePath } from './suggest-save-path'

const untitled = (content: string): string => suggestSavePath(content, null, 'md', 'Untitled')

describe('suggestSavePath', () => {
  it('puts an export next to its document, under the same name', () => {
    const doc = join('/docs', 'Q3 report.v2.md')
    expect(suggestSavePath('# Other', doc, 'pdf', 'document')).toBe(
      join('/docs', 'Q3 report.v2.pdf')
    )
  })

  it.each([
    ['# Quarterly Report\n\nText', 'Quarterly Report.md'],
    ['---\npage: A4\n---\n\n# **Bold** `title`', 'Bold title.md'],
    ['Jane Doe\\\n12 High Street', 'Jane Doe.md'],
    ['# Q3: plans/ideas?', 'Q3 plans ideas.md'],
    ['# [Project](https://example.com) notes', 'Project notes.md'],
    ['# ../../etc/passwd', 'etc passwd.md'],
    ['# snake_case_name', 'snake_case_name.md'],
    ['# Résumé 履歴書', 'Résumé 履歴書.md']
  ])('names %j as %s', (content, expected) => {
    expect(untitled(content)).toBe(expected)
  })

  it('falls back when there is no usable title', () => {
    for (const content of ['', '\n\n', '# ...', '# CON', '<!-- pagebreak -->']) {
      expect(untitled(content)).toBe('Untitled.md')
    }
  })

  it('caps the length', () => {
    expect(untitled(`# ${'word '.repeat(60)}`).length).toBeLessThanOrEqual(63)
  })
})
