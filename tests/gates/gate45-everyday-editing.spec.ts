import { test, expect, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launchIsolatedApp, type IsolatedApp } from './electron-launch'

// Gate 45 -- the parts of paste, file drop and reopen that only exist in the
// real app: Chromium's own clipboard-to-DataTransfer conversion, the preload's
// webUtils.getPathForFile, the native menu, and the native dialogs' arguments.
// The conversion rules themselves are covered in paste-plugin.test.ts.

test.setTimeout(120_000)

let launched: IsolatedApp
let app: ElectronApplication
let win: Page
let dir: string

test.beforeEach(async () => {
  launched = await launchIsolatedApp(['out/main/index.js'])
  app = launched.app
  dir = await mkdtemp(join(tmpdir(), 'pagedown-gate45-'))
  await expect
    .poll(
      () => {
        const found = app.windows().find((candidate) => candidate.url().startsWith('file://'))
        if (found) win = found
        return found !== undefined
      },
      { timeout: 60_000 }
    )
    .toBe(true)
  await win.getByRole('button', { name: 'New document' }).waitFor()
})

test.afterEach(async () => {
  await launched.close()
  await rm(dir, { recursive: true, force: true })
})

async function source(): Promise<string> {
  await win.getByRole('button', { name: 'Source', exact: true }).click()
  const value = await win.getByRole('textbox', { name: 'Markdown source' }).inputValue()
  await win.getByRole('button', { name: 'Format', exact: true }).click()
  await win.locator('.milkdown-mount .ProseMirror').waitFor()
  return value
}

async function newDocument(text = ''): Promise<void> {
  await win.getByRole('button', { name: 'New document' }).click()
  await win.locator('.milkdown-mount .ProseMirror').click()
  if (text) await win.keyboard.type(text)
}

// Chromium's real paste, not a synthetic event. The pause is needed: pasting
// in the same instant as writing makes Chromium see the clipboard change under
// it, and it then hands the page an empty DataTransfer (measured on X11, about
// 4 runs in 10).
async function paste(): Promise<void> {
  await win.waitForTimeout(300)
  await app.evaluate(({ webContents }) => {
    webContents
      .getAllWebContents()
      .find((contents) => contents.getURL().startsWith('file://'))!
      .paste()
  })
}

async function pasteText(text: string): Promise<void> {
  await app.evaluate(({ clipboard }, value) => clipboard.writeText(value), text)
  await paste()
}

async function clickMenu(menu: string, label: string): Promise<void> {
  await app.evaluate(
    ({ Menu }, [menuLabel, itemLabel]) => {
      const item = Menu.getApplicationMenu()!
        .items.find((candidate) => candidate.label === menuLabel)!
        .submenu!.items.find((candidate) => candidate.label === itemLabel)!
      if (!item.enabled) throw new Error(`${itemLabel} is disabled`)
      item.click()
    },
    [menu, label]
  )
}

// A File with a real OS path, which script cannot construct: only a file
// input or a genuine drag produces one.
async function dropRealFile(path: string): Promise<void> {
  await win.evaluate(() => {
    const input = document.createElement('input')
    input.type = 'file'
    input.id = 'gate45-file'
    document.body.append(input)
  })
  await win.setInputFiles('#gate45-file', path)
  await win.evaluate(() => {
    const input = document.querySelector<HTMLInputElement>('#gate45-file')!
    const dataTransfer = new DataTransfer()
    dataTransfer.items.add(input.files![0])
    input.remove()
    document.body.dispatchEvent(
      new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer })
    )
  })
}

test('Gate 45: pasted Markdown is formatted, and a pasted URL links the selection', async () => {
  await newDocument()
  await pasteText('# Title\n\nSome **bold** text\n\n- one\n- two')
  await expect(win.locator('.ProseMirror h1')).toHaveText('Title')
  await expect(win.locator('.ProseMirror li')).toHaveCount(2)
  expect(await source()).toBe('# Title\n\nSome **bold** text\n\n- one\n- two\n')

  await win.locator('.ProseMirror strong').dblclick()
  await expect(win.getByText(/^1 of \d+ words$/)).toBeVisible()
  await pasteText('https://example.com')
  await expect(win.locator('.ProseMirror a[href="https://example.com"]')).toHaveText('bold')
})

test('Gate 45: Ctrl/Cmd+K opens the link field, and works with nothing selected', async () => {
  await newDocument('see ')
  await win.keyboard.press('ControlOrMeta+k')
  await win.getByRole('textbox', { name: 'Link URL' }).fill('https://example.com')
  await win.keyboard.press('Enter')
  await expect(win.locator('.ProseMirror a')).toHaveText('https://example.com')
})

test('Gate 45: a dropped .md file opens, and a pasted screenshot lands beside it', async () => {
  const path = join(dir, 'dropped.md')
  await writeFile(path, '# Dropped\n\nBody\n', 'utf8')
  await dropRealFile(path)
  await expect(win.locator('.ProseMirror h1')).toHaveText('Dropped')

  await win.locator('.ProseMirror p').click()
  await app.evaluate(({ clipboard, nativeImage }) => {
    const pixels = Buffer.alloc(8 * 8 * 4, 200)
    clipboard.writeImage(nativeImage.createFromBitmap(pixels, { width: 8, height: 8 }))
  })
  await paste()
  await expect.poll(() => readdir(dir)).toEqual(['dropped.md', 'pasted-image.png'])
  expect(await source()).toContain('![pasted-image.png](pasted-image.png)')
})

test('Gate 45: a File built in script cannot name a path to open', async () => {
  const result = await win.evaluate(() => {
    const api = (window as unknown as { api: { openDroppedFile: (f: File) => Promise<unknown> } })
      .api
    return api.openDroppedFile(new File(['x'], '/etc/hosts.md'))
  })
  expect(result).toBeNull()
})

test('Gate 45: dialogs suggest a real name, and a closed tab can be reopened', async () => {
  await app.evaluate(({ dialog }) => {
    const seen: (string | undefined)[] = []
    ;(globalThis as unknown as { gate45: typeof seen }).gate45 = seen
    dialog.showSaveDialog = (async (...args: unknown[]) => {
      seen.push((args.at(-1) as { defaultPath?: string }).defaultPath)
      return { canceled: true, filePath: '' }
    }) as typeof dialog.showSaveDialog
  })
  const suggested = (): Promise<(string | undefined)[]> =>
    app.evaluate(() => (globalThis as unknown as { gate45: (string | undefined)[] }).gate45)

  await newDocument('# Quarterly Report')
  await win.getByRole('button', { name: 'Save', exact: true }).click()
  await expect.poll(suggested).toEqual(['Quarterly Report.md'])

  const path = join(dir, 'plan.md')
  await writeFile(path, '# Something else\n', 'utf8')
  await dropRealFile(path)
  await expect(win.locator('.ProseMirror h1')).toHaveText('Something else')
  await clickMenu('File', 'Export as PDF…')
  await expect.poll(suggested).toEqual(['Quarterly Report.md', join(dir, 'plan.pdf')])

  await clickMenu('Window', 'Next Tab')
  await expect(win.locator('.ProseMirror h1')).toHaveText('Quarterly Report')
  await clickMenu('Window', 'Previous Tab')
  await expect(win.locator('.ProseMirror h1')).toHaveText('Something else')
  await clickMenu('File', 'Close Tab')
  await expect(win.locator('.ProseMirror h1')).toHaveText('Quarterly Report')
  await expect(async () => clickMenu('File', 'Reopen Closed Tab')).toPass({ timeout: 10_000 })
  await expect(win.locator('.ProseMirror h1')).toHaveText('Something else')
})
