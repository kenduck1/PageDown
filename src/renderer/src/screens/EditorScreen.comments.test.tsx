import { forwardRef, useImperativeHandle } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { MilkdownEditorHandle } from '../milkdown/MilkdownEditor'

// Same module-mock pattern EditorScreen.find.test.tsx already establishes
// (see that file's own comment for the full rationale): EditorScreen owns
// editorRef internally, so there is no prop seam to inject a fake handle
// from outside, and asserting real ProseMirror-computed comment marks under
// jsdom is neither reliable nor necessary to prove the WIRING (as opposed to
// the mark schema/commands themselves, already covered directly by
// commands.test.ts and round-trip.test.ts) is correct.
const mockEditorHandle = vi.hoisted(() => ({
  flush: vi.fn(),
  toggleBold: vi.fn(),
  toggleItalic: vi.fn(),
  toggleInlineCode: vi.fn(),
  toggleStrikethrough: vi.fn(),
  toggleHeading: vi.fn(),
  setParagraph: vi.fn(),
  toggleBulletList: vi.fn(),
  toggleOrderedList: vi.fn(),
  insertLink: vi.fn(),
  insertTable: vi.fn(),
  insertPageBreak: vi.fn(),
  undo: vi.fn(),
  redo: vi.fn(),
  focusEnd: vi.fn(),
  setFindState: vi.fn(),
  replaceActiveMatch: vi.fn(),
  replaceAllMatches: vi.fn(),
  getSelectedText: vi.fn(() => ''),
  getSelectionRect: vi.fn(() => null),
  addComment: vi.fn(() => true),
  resolveComment: vi.fn(),
  unresolveComment: vi.fn(),
  deleteComment: vi.fn(),
  runSlashItem: vi.fn(),
  closeSlashMenu: vi.fn(),
  getSlashItems: vi.fn(() => []),
  insertImages: vi.fn(),
  removeLink: vi.fn(),
  toggleTaskList: vi.fn(),
  addRowBefore: vi.fn(),
  addRowAfter: vi.fn(),
  addColumnBefore: vi.fn(),
  addColumnAfter: vi.fn(),
  deleteRow: vi.fn(),
  deleteColumn: vi.fn(),
  deleteTable: vi.fn(),
  setColumnAlignment: vi.fn(),
  getTableRect: vi.fn(() => null),
  setActiveSlashIndex: vi.fn(),
  setComposerTargetActive: vi.fn()
}))

vi.mock('../milkdown/MilkdownEditor', () => ({
  default: forwardRef<MilkdownEditorHandle, { content: string }>(
    function FakeMilkdownEditor(props, ref) {
      useImperativeHandle(ref, () => mockEditorHandle, [])
      return <div data-testid="fake-milkdown-editor">{props.content}</div>
    }
  )
}))

import EditorScreen from './EditorScreen'
import { useAppStore, initialAppState } from '../store/appStore'
import { useDocumentStore, initialDocumentState } from '../store/documentStore'
import { usePreferencesStore } from '../store/preferencesStore'

beforeEach(() => {
  useAppStore.setState(initialAppState)
  useDocumentStore.setState(initialDocumentState)
  usePreferencesStore.setState({ preferences: null, loaded: false })
  Object.values(mockEditorHandle).forEach((fn) => fn.mockClear())
  window.api = {
    openFile: vi.fn(),
    openPath: vi.fn(),
    openDroppedFile: vi.fn(),
    saveFile: vi.fn(),
    getRecentFiles: vi.fn(),
    removeRecentFile: vi.fn(),
    clearRecentFiles: vi.fn(),
    getThumbnail: vi.fn(),
    getTemplateThumbnail: vi.fn(),
    getPageCount: vi.fn().mockResolvedValue({ pageCount: 1 }),
    confirmDiscardChanges: vi.fn(),
    exportPdf: vi.fn(),
    exportHtml: vi.fn(),
    exportDocx: vi.fn(),
    showItemInFolder: vi.fn(),
    print: vi.fn(),
    getPreferences: vi.fn(),
    setPreferences: vi.fn(),
    autosaveSnapshot: vi.fn(),
    getVersionHistory: vi.fn(),
    restoreVersionContent: vi.fn(),
    clearPendingAutosave: vi.fn(),
    // Crash protection for never-saved documents. Required (not optional) on
    // FileApi, so a missing entry here is a compile error rather than a
    // runtime surprise -- see index.d.ts for why that tradeoff was taken.
    autosaveUnsavedDraft: vi.fn().mockResolvedValue(null),
    listUnsavedDrafts: vi.fn().mockResolvedValue([]),
    readUnsavedDraft: vi.fn().mockResolvedValue(null),
    discardUnsavedDraft: vi.fn().mockResolvedValue(undefined),
    setSplitPreviewBounds: vi.fn(),
    sendSplitPreviewDocument: vi.fn().mockResolvedValue({ pageCount: 1 }),
    destroySplitPreview: vi.fn(),
    scrollSplitPreviewToPage: vi.fn().mockResolvedValue({ currentPage: 1, pageCount: 0 }),
    getSplitPreviewPage: vi.fn().mockResolvedValue({ currentPage: 1, pageCount: 0 }),
    saveDroppedImage: vi.fn(),
    openInNewWindow: vi.fn(),
    // The application menu's two channels. Both are stubbed in every
    // window.api fixture because window.api is a fully-typed FileApi here --
    // a missing method is a compile error, not just a runtime one.
    // onMenuCommand must return a real unsubscribe FUNCTION: App.tsx and
    // EditorScreen both call it from an effect cleanup, and a bare vi.fn()
    // returning undefined would throw on unmount.
    onMenuCommand: vi.fn().mockReturnValue(() => {}),
    setWindowState: vi.fn(),
    // Preferences broadcast (multi-window): a real unsubscribe function,
    // same contract as the other push channels here.
    onPreferencesChanged: vi.fn().mockReturnValue(() => {}),
    // The window-close guard's two channels. onWindowCloseRequest must
    // return a real unsubscribe FUNCTION -- App.tsx calls it from an effect
    // cleanup, same contract as onMenuCommand above.
    onWindowCloseRequest: vi.fn().mockReturnValue(() => {}),
    respondToWindowClose: vi.fn(),
    getStartupWarnings: vi.fn().mockResolvedValue([]),
    getAppVersion: vi.fn().mockResolvedValue('1.0.0'),
    // In-app auto-update. onUpdateState must return a real unsubscribe
    // FUNCTION -- UpdateBanner calls it from an effect cleanup, same
    // contract (and same reason) as onMenuCommand above.
    onUpdateState: vi.fn().mockReturnValue(() => {}),
    getUpdateState: vi
      .fn()
      .mockResolvedValue({ status: 'idle', version: null, manual: false, dismissed: false }),
    installUpdate: vi.fn().mockResolvedValue(false),
    dismissUpdateNotice: vi.fn().mockResolvedValue(undefined),
    resolveLocalImage: vi.fn()
  }
})

afterEach(() => {
  cleanup()
})

describe('EditorScreen comments', () => {
  it('the toolbar Add Comment button opens the composer row', async () => {
    useDocumentStore.setState({ filePath: '/tmp/report.md', content: '# Report' })
    useAppStore.setState({ viewMode: 'format' })
    const user = userEvent.setup()
    render(<EditorScreen />)

    expect(screen.queryByRole('group', { name: 'Add comment' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Add comment' }))

    expect(screen.getByRole('group', { name: 'Add comment' })).toBeInTheDocument()
  })

  // The comment half of the composer-target highlight's wiring. EditorScreen
  // drives ONE flag from `commentComposerOpen || linkComposerOpen`, so this is
  // not a duplicate of EditorScreen.link.test.tsx's own version: dropping
  // either operand leaves the other file's test green while that composer
  // silently loses the highlight -- which is the entire user-visible defect
  // (open Add comment, and the text you selected is invisible, because the
  // field's own DOM focus destroyed the selection).
  it('turns the composer-target highlight on while the comment composer is open, and off when it closes', async () => {
    useDocumentStore.setState({ filePath: '/tmp/report.md', content: '# Report' })
    useAppStore.setState({ viewMode: 'format' })
    const user = userEvent.setup()
    render(<EditorScreen />)

    expect(mockEditorHandle.setComposerTargetActive).not.toHaveBeenCalledWith(true)

    await user.click(screen.getByRole('button', { name: 'Add comment' }))
    expect(mockEditorHandle.setComposerTargetActive).toHaveBeenCalledWith(true)

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(mockEditorHandle.setComposerTargetActive).toHaveBeenLastCalledWith(false)
  })

  it('submitting the composer calls editorRef.addComment with the typed text and the preferred author name', async () => {
    useDocumentStore.setState({ filePath: '/tmp/report.md', content: '# Report' })
    useAppStore.setState({ viewMode: 'format' })
    usePreferencesStore.setState({
      preferences: {
        spellcheckEnabled: true,
        autosaveIntervalMs: 45_000,
        defaultPageConfig: {
          pageSize: 'Letter',
          orientation: 'portrait',
          theme: 'default',
          fontFamily: 'source-serif-4'
        },
        colorScheme: 'system',
        authorName: 'Kai'
      },
      loaded: true
    })
    const user = userEvent.setup()
    render(<EditorScreen />)

    await user.click(screen.getByRole('button', { name: 'Add comment' }))
    await user.type(screen.getByRole('textbox', { name: 'Comment text' }), 'needs revision')
    await user.click(screen.getByRole('button', { name: 'Add' }))

    expect(mockEditorHandle.addComment).toHaveBeenCalledWith('Kai', 'needs revision')
    // A successful add closes the composer and clears its own state.
    expect(screen.queryByRole('group', { name: 'Add comment' })).not.toBeInTheDocument()
  })

  it('falls back to "You" when no author name preference is set', async () => {
    useDocumentStore.setState({ filePath: '/tmp/report.md', content: '# Report' })
    useAppStore.setState({ viewMode: 'format' })
    const user = userEvent.setup()
    render(<EditorScreen />)

    await user.click(screen.getByRole('button', { name: 'Add comment' }))
    await user.type(screen.getByRole('textbox', { name: 'Comment text' }), 'note')
    await user.click(screen.getByRole('button', { name: 'Add' }))

    expect(mockEditorHandle.addComment).toHaveBeenCalledWith('You', 'note')
  })

  it('shows a real inline error and stays open when the selection is invalid, instead of silently closing', async () => {
    mockEditorHandle.addComment.mockReturnValueOnce(false)
    useDocumentStore.setState({ filePath: '/tmp/report.md', content: '# Report' })
    useAppStore.setState({ viewMode: 'format' })
    const user = userEvent.setup()
    render(<EditorScreen />)

    await user.click(screen.getByRole('button', { name: 'Add comment' }))
    await user.type(screen.getByRole('textbox', { name: 'Comment text' }), 'note')
    await user.click(screen.getByRole('button', { name: 'Add' }))

    expect(screen.getByRole('group', { name: 'Add comment' })).toBeInTheDocument()
    expect(
      screen.getByText('Select some text within a single paragraph first.')
    ).toBeInTheDocument()
  })

  it('Cancel closes the composer without calling addComment', async () => {
    useDocumentStore.setState({ filePath: '/tmp/report.md', content: '# Report' })
    useAppStore.setState({ viewMode: 'format' })
    const user = userEvent.setup()
    render(<EditorScreen />)

    await user.click(screen.getByRole('button', { name: 'Add comment' }))
    await user.type(screen.getByRole('textbox', { name: 'Comment text' }), 'note')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(mockEditorHandle.addComment).not.toHaveBeenCalled()
    expect(screen.queryByRole('group', { name: 'Add comment' })).not.toBeInTheDocument()
  })

  it('the Comments sidebar tab lists a real extracted comment and Resolve calls editorRef.resolveComment', async () => {
    const dataAttr = Buffer.from(
      JSON.stringify({ author: 'Kai', text: 'needs revision', createdAt: '2026-08-09T06:00:00Z' }),
      'utf8'
    ).toString('base64')
    const content = `Some text. <!--comment id="c1" data="${dataAttr}"-->marked span<!--/comment id="c1"-->. More text.`
    useDocumentStore.setState({ filePath: '/tmp/report.md', content })
    useAppStore.setState({ viewMode: 'format' })
    const user = userEvent.setup()
    render(<EditorScreen />)

    await user.click(screen.getByRole('button', { name: 'Comments' }))

    expect(screen.getByText('needs revision')).toBeInTheDocument()
    expect(screen.getByText('"marked span"')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Resolve' }))

    expect(mockEditorHandle.resolveComment).toHaveBeenCalledWith('c1')
    // Resolve must not be wired to the destructive one by accident -- the two
    // buttons sit next to each other in the same row.
    expect(mockEditorHandle.deleteComment).not.toHaveBeenCalled()
  })

  it('Unresolve calls editorRef.unresolveComment for a resolved comment', async () => {
    const dataAttr = Buffer.from(
      JSON.stringify({
        author: 'Kai',
        text: 'needs revision',
        createdAt: '2026-08-09T06:00:00Z',
        resolvedAt: '2026-08-12T14:30:00.000Z'
      }),
      'utf8'
    ).toString('base64')
    const content = `Some text. <!--comment id="c1" data="${dataAttr}"-->marked span<!--/comment id="c1"-->. More text.`
    useDocumentStore.setState({ filePath: '/tmp/report.md', content })
    useAppStore.setState({ viewMode: 'format' })
    const user = userEvent.setup()
    render(<EditorScreen />)

    await user.click(screen.getByRole('button', { name: 'Comments' }))
    await user.click(screen.getByRole('button', { name: 'Resolved (1)' }))
    await user.click(screen.getByRole('button', { name: 'Unresolve' }))

    expect(mockEditorHandle.unresolveComment).toHaveBeenCalledWith('c1')
  })

  // Deleting a comment can leave `activeCommentId` pointing at a mark that no
  // longer exists -- the dangling reference appStore's own comment on that
  // field warns about. Resolving cannot, because the mark is still there.
  it('Delete confirms, calls editorRef.deleteComment, and clears the active comment', async () => {
    const dataAttr = Buffer.from(
      JSON.stringify({ author: 'Kai', text: 'needs revision', createdAt: '2026-08-09T06:00:00Z' }),
      'utf8'
    ).toString('base64')
    const content = `Some text. <!--comment id="c1" data="${dataAttr}"-->marked span<!--/comment id="c1"-->. More text.`
    useDocumentStore.setState({ filePath: '/tmp/report.md', content })
    useAppStore.setState({ viewMode: 'format', activeCommentId: 'c1' })
    const user = userEvent.setup()
    render(<EditorScreen />)

    await user.click(screen.getByRole('button', { name: 'Comments' }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(mockEditorHandle.deleteComment).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Confirm delete' }))

    expect(mockEditorHandle.deleteComment).toHaveBeenCalledWith('c1')
    expect(useAppStore.getState().activeCommentId).toBeNull()
  })

  it('Escape closes the composer, matching Cancel', async () => {
    useDocumentStore.setState({ filePath: '/tmp/report.md', content: '# Report' })
    useAppStore.setState({ viewMode: 'format' })
    const user = userEvent.setup()
    render(<EditorScreen />)

    await user.click(screen.getByRole('button', { name: 'Add comment' }))
    await user.type(screen.getByRole('textbox', { name: 'Comment text' }), '{Escape}')

    expect(screen.queryByRole('group', { name: 'Add comment' })).not.toBeInTheDocument()
  })

  // Product-completeness audit 2.5, the Add-comment half (the Insert-link half
  // is covered the same way in EditorScreen.link.test.tsx, including the
  // same-tab/different-document case and the stale prefill). A comment is a
  // real edit to the document, so landing one in the wrong tab is worse than
  // the link case, not merely equivalent.
  describe('a composer belongs to the document it was opened against', () => {
    function seedTwoTabs(): string {
      useDocumentStore.setState({
        ...initialDocumentState,
        tabs: [
          {
            id: 'tab-a',
            filePath: '/tmp/a.md',
            content: '# A',
            isDirty: false,
            mtimeMs: null,
            remoteImagesAllowed: null,
            currentPage: 1,
            draftId: null
          },
          {
            id: 'tab-b',
            filePath: '/tmp/b.md',
            content: '# B',
            isDirty: false,
            mtimeMs: null,
            remoteImagesAllowed: null,
            currentPage: 1,
            draftId: null
          }
        ],
        activeTabId: 'tab-a',
        filePath: '/tmp/a.md',
        content: '# A'
      })
      return 'tab-b'
    }

    it('closes the row when the user switches to another tab', async () => {
      const second = seedTwoTabs()
      const user = userEvent.setup()
      render(<EditorScreen />)

      await user.click(screen.getByRole('button', { name: 'Add comment' }))
      expect(screen.getByRole('group', { name: 'Add comment' })).toBeInTheDocument()

      act(() => {
        useDocumentStore.getState().switchTab(second)
      })

      expect(screen.queryByRole('group', { name: 'Add comment' })).not.toBeInTheDocument()
      expect(mockEditorHandle.addComment).not.toHaveBeenCalled()
    })

    // The guard on its own, independent of the close above -- see the matching
    // test in EditorScreen.link.test.tsx for why the state is constructed by
    // moving activeTabId WITHOUT bumping revision.
    it('refuses to comment on a document it was not opened against', async () => {
      const second = seedTwoTabs()
      const user = userEvent.setup()
      render(<EditorScreen />)

      await user.click(screen.getByRole('button', { name: 'Add comment' }))
      await user.type(screen.getByRole('textbox', { name: 'Comment text' }), 'needs revision')

      act(() => {
        useDocumentStore.setState({ activeTabId: second, filePath: '/tmp/b.md', content: '# B' })
      })

      await user.click(screen.getByRole('button', { name: 'Add' }))

      expect(mockEditorHandle.addComment).not.toHaveBeenCalled()
      expect(screen.queryByRole('group', { name: 'Add comment' })).not.toBeInTheDocument()
    })
  })
})
