import { afterEach, describe, it, expect, vi } from 'vitest'
import { editorViewCtx, type Editor } from '@milkdown/core'
import { TextSelection } from '@milkdown/prose/state'
import type { EditorView } from '@milkdown/prose/view'
import { $prose, getMarkdown } from '@milkdown/utils'
import { createTestEditor } from './test-editor'
import { createPastePlugin } from './paste-plugin'

let editor: Editor | undefined
afterEach(async () => {
  await editor?.destroy()
  editor = undefined
})

const onError = vi.fn()

async function open(markdown: string): Promise<EditorView> {
  editor = await createTestEditor(markdown, [
    $prose((ctx) =>
      createPastePlugin(ctx, {
        onDropImage: async (file) => ({ relativePath: file.name }),
        onError
      })
    )
  ])
  return editor.action((ctx) => ctx.get(editorViewCtx))
}

function select(view: EditorView, text: string): void {
  let from = -1
  view.state.doc.descendants((node, pos) => {
    const index = node.isText ? node.text!.indexOf(text) : -1
    if (from === -1 && index !== -1) from = pos + index
  })
  if (from === -1) throw new Error(`"${text}" not found`)
  view.dispatch(
    view.state.tr.setSelection(TextSelection.create(view.state.doc, from, from + text.length))
  )
}

function caretAfter(view: EditorView, text: string): void {
  select(view, text)
  const { to } = view.state.selection
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, to)))
}

function paste(
  view: EditorView,
  data: Record<string, string>,
  options: { files?: File[]; plain?: boolean } = {}
): void {
  const event = new Event('paste', { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'clipboardData', {
    value: { files: options.files ?? [], getData: (type: string) => data[type] ?? '' }
  })
  const input = (view as unknown as { input: { shiftKey: boolean; lastKeyCode: number } }).input
  input.shiftKey = options.plain ?? false
  input.lastKeyCode = 86
  view.dom.dispatchEvent(event)
  input.shiftKey = false
}

const markdown = (): string => editor!.action(getMarkdown())

describe('pasting Markdown', () => {
  it('becomes real formatting in an empty document', async () => {
    const source =
      '# Title\n\nSome **bold** text\n\n- one\n- two\n\n| a | b |\n| - | - |\n| 1 | 2 |\n'
    paste(await open(''), { 'text/plain': source })
    expect(markdown()).toBe(source)
  })

  it('keeps every list item when pasted at the end of a paragraph', async () => {
    const view = await open('Intro\n')
    caretAfter(view, 'Intro')
    paste(view, { 'text/plain': '- one\n- two' })
    expect(markdown()).toBe('Intro\n\n- one\n- two\n')
  })

  it('joins inline formatting into the surrounding sentence', async () => {
    const view = await open('before after\n')
    caretAfter(view, 'before ')
    paste(view, { 'text/plain': 'a **b** c ' })
    expect(markdown()).toMatch(/^before a \*\*b\*\* c ?after\n$/)
  })

  it('keeps page setup only when it lands at the top of an empty document', async () => {
    const source = '---\npage: A4\n---\n\n# Title\n'
    paste(await open(''), { 'text/plain': source })
    expect(markdown()).toBe(source)
    await editor!.destroy()

    const view = await open('Intro\n')
    caretAfter(view, 'Intro')
    paste(view, { 'text/plain': source })
    expect(markdown()).toBe('Intro\n\n# Title\n')
  })

  it('does not put blocks inside a table cell', async () => {
    const view = await open('| a | b |\n| - | - |\n| one | two |\n')
    caretAfter(view, 'one')
    paste(view, { 'text/plain': '# x' })
    expect(markdown()).not.toMatch(/^# x/m)
  })

  it('leaves prose, match-style pastes and code blocks literal', async () => {
    paste(await open(''), { 'text/plain': 'Jane Doe\n12 High Street' })
    expect(markdown()).toBe('Jane Doe\n\n12 High Street\n')
    await editor!.destroy()

    paste(await open(''), { 'text/plain': '# Title' }, { plain: true })
    expect(markdown()).toBe('\\# Title\n')
    await editor!.destroy()

    const view = await open('```\ncode\n```\n')
    caretAfter(view, 'code')
    paste(view, { 'text/plain': '\n# Title' })
    expect(markdown()).toBe('```\ncode\n# Title\n```\n')
  })

  it('prefers rich HTML, except the colouring VS Code adds to Markdown', async () => {
    const html = '<p><strong>rich</strong></p>'
    paste(await open(''), { 'text/plain': '# plain', 'text/html': html })
    expect(markdown()).toBe('**rich**\n')
    await editor!.destroy()

    paste(await open(''), {
      'text/plain': '# plain',
      'text/html': html,
      'vscode-editor-data': '{"mode":"markdown"}'
    })
    expect(markdown()).toBe('# plain\n')
  })
})

describe('pasting a URL', () => {
  const url = 'https://example.com'

  it('links the selected text', async () => {
    const view = await open('see the docs today\n')
    select(view, 'the docs')
    paste(view, { 'text/plain': url })
    expect(markdown()).toBe(`see [the docs](${url}) today\n`)
  })

  it('inserts a working link at a caret, and typing after it is not linked', async () => {
    const view = await open('see \n')
    caretAfter(view, 'see')
    paste(view, { 'text/plain': url })
    view.dispatch(view.state.tr.insertText('!'))
    expect(markdown()).toContain(`](${url})!`)
  })

  it('replaces a selected URL instead of linking it', async () => {
    const view = await open('go https://old.example\n')
    select(view, 'https://old.example')
    paste(view, { 'text/plain': url })
    expect(markdown()).not.toContain('old.example')
  })

  it('never links a script URL', async () => {
    const view = await open('click me\n')
    select(view, 'click')
    paste(view, { 'text/plain': 'javascript:alert(1)' })
    expect(markdown()).not.toContain('](javascript')
  })
})

it('saves and inserts a pasted screenshot', async () => {
  const view = await open('Before\n')
  caretAfter(view, 'Before')
  paste(view, {}, { files: [new File(['x'], 'image.png', { type: 'image/png' })] })
  await vi.waitFor(() => expect(markdown()).toContain('![pasted-image.png](pasted-image.png)'))
  expect(onError).not.toHaveBeenCalled()
})
