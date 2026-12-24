import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import EditorSidebar from './EditorSidebar'
import { useAppStore, initialAppState } from '../store/appStore'

const SOURCE = '# Executive Summary\n\n## Key Findings\n\nBody text.'

beforeEach(() => {
  useAppStore.setState(initialAppState)
})

afterEach(() => {
  cleanup()
})

describe('EditorSidebar', () => {
  it('starts on the Pages tab by default, matching initialAppState', () => {
    render(
      <EditorSidebar
        content={SOURCE}
        onSelectHeading={vi.fn()}
        currentPage={1}
        onSelectPage={vi.fn()}
        filePath={null}
        onRestoreVersion={vi.fn()}
        onSelectComment={vi.fn()}
        onResolveComment={vi.fn()}
        onUnresolveComment={vi.fn()}
        onDeleteComment={vi.fn()}
      />
    )

    expect(useAppStore.getState().sidebarTab).toBe('pages')
    expect(screen.getByRole('button', { name: 'Pages' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Outline' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'History' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('clicking the Outline pill switches sidebarTab in the store and renders outline content', async () => {
    const user = userEvent.setup()
    render(
      <EditorSidebar
        content={SOURCE}
        onSelectHeading={vi.fn()}
        currentPage={1}
        onSelectPage={vi.fn()}
        filePath={null}
        onRestoreVersion={vi.fn()}
        onSelectComment={vi.fn()}
        onResolveComment={vi.fn()}
        onUnresolveComment={vi.fn()}
        onDeleteComment={vi.fn()}
      />
    )

    await user.click(screen.getByRole('button', { name: 'Outline' }))

    expect(useAppStore.getState().sidebarTab).toBe('outline')
    expect(screen.getByRole('button', { name: 'Executive Summary' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Key Findings' })).toBeInTheDocument()
  })

  it('clicking back to the Pages pill switches sidebarTab back and hides outline content', async () => {
    const user = userEvent.setup()
    useAppStore.setState({ sidebarTab: 'outline' })
    render(
      <EditorSidebar
        content={SOURCE}
        onSelectHeading={vi.fn()}
        currentPage={1}
        onSelectPage={vi.fn()}
        filePath={null}
        onRestoreVersion={vi.fn()}
        onSelectComment={vi.fn()}
        onResolveComment={vi.fn()}
        onUnresolveComment={vi.fn()}
        onDeleteComment={vi.fn()}
      />
    )

    await user.click(screen.getByRole('button', { name: 'Pages' }))

    expect(useAppStore.getState().sidebarTab).toBe('pages')
    expect(screen.queryByRole('button', { name: 'Executive Summary' })).not.toBeInTheDocument()
  })

  it('forwards onSelectHeading and activeSourceOffset through to the Outline tab', async () => {
    const user = userEvent.setup()
    const onSelectHeading = vi.fn()
    useAppStore.setState({ sidebarTab: 'outline' })
    render(
      <EditorSidebar
        content={SOURCE}
        onSelectHeading={onSelectHeading}
        activeSourceOffset={0}
        currentPage={1}
        onSelectPage={vi.fn()}
        filePath={null}
        onRestoreVersion={vi.fn()}
        onSelectComment={vi.fn()}
        onResolveComment={vi.fn()}
        onUnresolveComment={vi.fn()}
        onDeleteComment={vi.fn()}
      />
    )

    await user.click(screen.getByRole('button', { name: 'Key Findings' }))

    expect(onSelectHeading).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Executive Summary' }).className).toContain(
      'bg-accent/9'
    )
  })

  it('shows an honest "not available" note on the Pages tab when pageCount is not supplied', () => {
    render(
      <EditorSidebar
        content={SOURCE}
        onSelectHeading={vi.fn()}
        currentPage={1}
        onSelectPage={vi.fn()}
        filePath={null}
        onRestoreVersion={vi.fn()}
        onSelectComment={vi.fn()}
        onResolveComment={vi.fn()}
        onUnresolveComment={vi.fn()}
        onDeleteComment={vi.fn()}
      />
    )

    expect(screen.getByText(/page count is not available yet/i)).toBeInTheDocument()
  })

  it('renders the real page list on the Pages tab when pageCount is supplied, without inventing thumbnails', () => {
    render(
      <EditorSidebar
        content={SOURCE}
        onSelectHeading={vi.fn()}
        pageCount={6}
        currentPage={1}
        onSelectPage={vi.fn()}
        filePath={null}
        onRestoreVersion={vi.fn()}
        onSelectComment={vi.fn()}
        onResolveComment={vi.fn()}
        onUnresolveComment={vi.fn()}
        onDeleteComment={vi.fn()}
      />
    )

    expect(screen.getAllByRole('button', { name: /^Page \d+$/ })).toHaveLength(6)
    expect(screen.getByRole('button', { name: 'Page 1' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Page 6' })).toBeInTheDocument()
  })

  it('renders exactly one page row for a pageCount of exactly 1', () => {
    render(
      <EditorSidebar
        content={SOURCE}
        onSelectHeading={vi.fn()}
        pageCount={1}
        currentPage={1}
        onSelectPage={vi.fn()}
        filePath={null}
        onRestoreVersion={vi.fn()}
        onSelectComment={vi.fn()}
        onResolveComment={vi.fn()}
        onUnresolveComment={vi.fn()}
        onDeleteComment={vi.fn()}
      />
    )

    expect(screen.getAllByRole('button', { name: /^Page \d+$/ })).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Page 1' })).toBeInTheDocument()
  })

  it('renders the real page list in the Pages tab', async () => {
    const user = userEvent.setup()
    const onSelectPage = vi.fn()
    render(
      <EditorSidebar
        content={SOURCE}
        onSelectHeading={vi.fn()}
        pageCount={3}
        currentPage={1}
        onSelectPage={onSelectPage}
        filePath={null}
        onRestoreVersion={vi.fn()}
        onSelectComment={vi.fn()}
        onResolveComment={vi.fn()}
        onUnresolveComment={vi.fn()}
        onDeleteComment={vi.fn()}
      />
    )

    await user.click(screen.getByRole('button', { name: 'Pages' }))
    await user.click(screen.getByRole('button', { name: 'Page 2' }))

    expect(onSelectPage).toHaveBeenCalledWith(2)
  })

  it('clicking the History pill switches sidebarTab and renders the History tab', async () => {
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
      getPageCount: vi.fn(),
      confirmDiscardChanges: vi.fn(),
      exportPdf: vi.fn(),
      exportHtml: vi.fn(),
      exportDocx: vi.fn(),
      showItemInFolder: vi.fn(),
      print: vi.fn(),
      getPreferences: vi.fn(),
      setPreferences: vi.fn(),
      autosaveSnapshot: vi.fn(),
      getVersionHistory: vi.fn().mockResolvedValue([]),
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
      sendSplitPreviewDocument: vi.fn(),
      destroySplitPreview: vi.fn(),
      scrollSplitPreviewToPage: vi.fn(),
      getSplitPreviewPage: vi.fn(),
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
    const user = userEvent.setup()
    render(
      <EditorSidebar
        content={SOURCE}
        onSelectHeading={vi.fn()}
        currentPage={1}
        onSelectPage={vi.fn()}
        filePath="/a.md"
        onRestoreVersion={vi.fn()}
        onSelectComment={vi.fn()}
        onResolveComment={vi.fn()}
        onUnresolveComment={vi.fn()}
        onDeleteComment={vi.fn()}
      />
    )

    await user.click(screen.getByRole('button', { name: 'History' }))

    expect(useAppStore.getState().sidebarTab).toBe('history')
    expect(await screen.findByText('No saved versions yet.')).toBeInTheDocument()
  })

  it('forwards filePath and onRestoreVersion through to the History tab', () => {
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
      getPageCount: vi.fn(),
      confirmDiscardChanges: vi.fn(),
      exportPdf: vi.fn(),
      exportHtml: vi.fn(),
      exportDocx: vi.fn(),
      showItemInFolder: vi.fn(),
      print: vi.fn(),
      getPreferences: vi.fn(),
      setPreferences: vi.fn(),
      autosaveSnapshot: vi.fn(),
      getVersionHistory: vi.fn().mockResolvedValue([]),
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
      sendSplitPreviewDocument: vi.fn(),
      destroySplitPreview: vi.fn(),
      scrollSplitPreviewToPage: vi.fn(),
      getSplitPreviewPage: vi.fn(),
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
    useAppStore.setState({ sidebarTab: 'history' })
    render(
      <EditorSidebar
        content={SOURCE}
        onSelectHeading={vi.fn()}
        currentPage={1}
        onSelectPage={vi.fn()}
        filePath="/a.md"
        onRestoreVersion={vi.fn()}
        onSelectComment={vi.fn()}
        onResolveComment={vi.fn()}
        onUnresolveComment={vi.fn()}
        onDeleteComment={vi.fn()}
      />
    )

    expect(window.api.getVersionHistory).toHaveBeenCalledWith('/a.md')
  })

  // Product-completeness audit 2.4 reported the History panel as "stays and
  // shows nothing" after switching to an Untitled tab, and read that as a
  // reason to make `sidebarTab` per-tab. The panel selection is deliberately
  // staying per-WINDOW (see appStore's own comment: it is a workspace choice
  // like a devtools tab, and all four panels are already document-aware), so
  // this pins the fact the decision rests on -- an unsaved document gets a
  // real explanation, not a blank rail. If that ever regresses to genuinely
  // showing nothing, the per-window decision has to be revisited, and this
  // failing is the signal.
  it('explains an unsaved document’s empty History rather than showing nothing', () => {
    useAppStore.setState({ sidebarTab: 'history' })
    render(
      <EditorSidebar
        content={SOURCE}
        onSelectHeading={vi.fn()}
        currentPage={1}
        onSelectPage={vi.fn()}
        filePath={null}
        onRestoreVersion={vi.fn()}
        onSelectComment={vi.fn()}
        onResolveComment={vi.fn()}
        onUnresolveComment={vi.fn()}
        onDeleteComment={vi.fn()}
      />
    )

    expect(
      screen.getByText('Save this document first to start keeping version history.')
    ).toBeInTheDocument()
  })
})
