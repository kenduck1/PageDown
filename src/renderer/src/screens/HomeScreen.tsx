import { useEffect, useRef, useState } from 'react'
import { useAppStore } from '../store/appStore'
import { useDocumentStore } from '../store/documentStore'
import { useThumbnail } from '../hooks/useThumbnail'
import { useCreateDocument } from '../hooks/useCreateDocument'
import { formatRelativeTime } from '../lib/formatRelativeTime'
import { RESUME_TEMPLATE } from '../templates/resume.md'
import { LETTER_TEMPLATE } from '../templates/letter.md'
import { REPORT_TEMPLATE } from '../templates/report.md'
import { COVER_LETTER_TEMPLATE } from '../templates/cover-letter.md'
import { MEETING_NOTES_TEMPLATE } from '../templates/meeting-notes.md'
import { INVOICE_TEMPLATE } from '../templates/invoice.md'
import { NEWSLETTER_TEMPLATE } from '../templates/newsletter.md'
import type { RecentFileEntry, UnsavedDraftMeta } from '../../../preload/index.d'

interface Template {
  id: string
  title: string
  subtitle: string
  content?: string
}

const TEMPLATES: Template[] = [
  { id: 'blank', title: 'Blank', subtitle: 'Start from scratch' },
  { id: 'resume', title: 'Résumé', subtitle: 'One-page résumé', content: RESUME_TEMPLATE },
  { id: 'letter', title: 'Letter', subtitle: 'Formal letter', content: LETTER_TEMPLATE },
  { id: 'report', title: 'Report', subtitle: 'Report with a table', content: REPORT_TEMPLATE },
  {
    id: 'cover-letter',
    title: 'Cover Letter',
    subtitle: 'Job application letter',
    content: COVER_LETTER_TEMPLATE
  },
  {
    id: 'meeting-notes',
    title: 'Meeting Notes',
    subtitle: 'Agenda and action items',
    content: MEETING_NOTES_TEMPLATE
  },
  { id: 'invoice', title: 'Invoice', subtitle: 'Itemized invoice', content: INVOICE_TEMPLATE },
  {
    id: 'newsletter',
    title: 'Newsletter',
    subtitle: 'Multi-section newsletter',
    content: NEWSLETTER_TEMPLATE
  }
]

function TemplateCard({
  template,
  onSelect
}: {
  template: Template
  onSelect: () => void
}): React.JSX.Element {
  const thumbnail = useThumbnail(template.id, () =>
    template.content
      ? window.api.getTemplateThumbnail(template.content)
      : Promise.resolve({ dataUrl: '', pageCount: 0 })
  )

  return (
    <button
      onClick={onSelect}
      className="flex w-[168px] flex-col items-start rounded-md border border-border-subtle bg-page p-3 text-left shadow-flat"
    >
      <div className="mb-2 flex h-[140px] w-full items-center justify-center overflow-hidden rounded-sm bg-canvas">
        {thumbnail.dataUrl && (
          <img src={thumbnail.dataUrl} alt="" className="h-full w-full object-cover object-top" />
        )}
      </div>
      <span className="text-12-5 font-semibold text-text-primary">{template.title}</span>
      <span className="text-11 text-text-tertiary">{template.subtitle}</span>
    </button>
  )
}

function RecentRow({
  entry,
  onSelect,
  onOpenInNewWindow,
  onRemove
}: {
  entry: RecentFileEntry
  onSelect: () => void
  onOpenInNewWindow: () => void
  onRemove: () => void
}): React.JSX.Element {
  // Product-completeness audit 0.6: skip the thumbnail round trip entirely
  // for a row already known to be missing -- getThumbnail would fail anyway
  // (readFileByPath's own readFile throws ENOENT before it ever reaches
  // thumbnail generation), so this doesn't just avoid a wasted IPC call, it
  // avoids the exact per-row "stat + version-history index read + full
  // snapshot read on cache miss" cost CLAUDE.md's own note on this file
  // flags -- none of that runs for a row we already know is dead.
  const thumbnail = useThumbnail(entry.filePath, () =>
    entry.exists
      ? window.api.getThumbnail(entry.filePath)
      : Promise.resolve({ dataUrl: '', pageCount: 0 })
  )
  const filename = entry.filePath.split(/[/\\]/).pop() ?? entry.filePath

  return (
    // A plain div, not a single row-wide <button> -- Multi-window support
    // added a SECOND, real action (Open in New Window) to this row, and
    // nesting one <button> inside another is invalid HTML. The main open
    // action and the new-window action are now two sibling buttons inside
    // this wrapper instead.
    <div
      className={`flex w-full items-center gap-3 rounded-md px-2 py-2 hover:bg-accent/6 ${
        entry.exists ? '' : 'opacity-60'
      }`}
    >
      <button onClick={onSelect} className="flex flex-1 items-center gap-3 text-left">
        <div className="h-[52px] w-[40px] flex-shrink-0 overflow-hidden rounded-sm bg-canvas">
          {thumbnail.dataUrl && (
            <img src={thumbnail.dataUrl} alt="" className="h-full w-full object-cover object-top" />
          )}
        </div>
        <div className="flex flex-1 flex-col">
          <span className="text-13 font-semibold text-text-primary">{filename}</span>
          {/* Product-completeness audit 0.6: a deleted/moved file previously
          rendered indistinguishably from a normal row (an empty thumbnail
          and "-- pages", per that finding's own description) -- this is the
          one visible marker replacing that. Clicking still works (main's
          existing readFileByPath/openPath error path already surfaces a
          real, if generic, error -- unchanged here), so this is a hint, not
          a disabled state; "Remove from recents" (below) is the actual fix
          for the row. */}
          <span className="text-11-5 text-text-tertiary">
            {entry.exists ? `${thumbnail.pageCount ?? '—'} pages` : 'File not found'}
          </span>
        </div>
      </button>
      <span className="text-11-5 text-text-tertiary">{formatRelativeTime(entry.editedAt)}</span>
      {/* Always visible (not opacity-0-until-hover) -- a hover-only reveal
      for the Split-mode divider was already found, this same session, to
      have a real discoverability problem in its resting state; this button
      stays subtle (text-tertiary) rather than invisible instead.

      Deliberately a GENERIC "Open in new window" label, not "Open
      {filename} in a new window" -- a real regression, not a style
      preference: the filename substring in this button's own name made it
      match the exact same bare `new RegExp(filename)` pattern nine
      pre-existing gate specs already use to click a recent-file row's
      MAIN open button (tests/gates/gate11/14/16/17/18/19/20/22/23), producing a
      genuine Playwright strict-mode ambiguity (two buttons, one name
      match) -- caught by gate14 failing for real, not a flake. A screen
      reader traversing this row already announces the filename via the
      main button immediately before this one, so a generic label here
      reads naturally in context, matching how many real apps label a
      per-row icon action. */}
      <button
        onClick={onOpenInNewWindow}
        title="Open in new window"
        aria-label="Open in new window"
        className="flex-shrink-0 rounded-sm p-1.5 text-text-tertiary hover:bg-accent/9 hover:text-text-primary"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="4" y="4" width="16" height="16" rx="2" />
          <path d="M14 4h6v6" />
          <path d="M20 4l-8 8" />
        </svg>
      </button>
      {/* Same GENERIC-label reasoning as "Open in new window" above -- a
      filename-including label here would collide with the same
      new RegExp(filename) pattern those gate specs use against this row's
      main open button. Always visible for the same discoverability reason
      too, not hover-only. */}
      <button
        onClick={onRemove}
        title="Remove from recents"
        aria-label="Remove from recents"
        className="flex-shrink-0 rounded-sm p-1.5 text-text-tertiary hover:bg-accent/9 hover:text-text-primary"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4 4l16 16M20 4L4 20" />
        </svg>
      </button>
    </div>
  )
}

/**
 * One never-saved document that survived a crash or a force-quit, offered
 * back to the user (src/main/unsaved-drafts.ts).
 *
 * This is the LAUNCH-TIME RECOVERY SURFACE, and Home is where it belongs
 * rather than a startup modal: the drafts list is empty for almost every
 * launch, and a modal that fires on the rare launch where it is not would
 * interrupt someone who was going somewhere else. Home is also already the
 * "pick up where you left off" screen -- it is where Recent lives -- so a
 * recovered draft reads as one more thing to reopen rather than as an alarm.
 *
 * DISCARD IS TWO-STEP, unlike "Remove from recents" one section below, and
 * the asymmetry is deliberate. Removing a recents row deletes nothing and is
 * undone by reopening the file; discarding a draft destroys the only copy of
 * real work that exists anywhere. A native confirmation dialog was the
 * alternative and was rejected: it needs a new IPC channel and a new
 * main-process dialog for one button, while an inline confirm needs neither
 * and puts the question in the same place as the answer.
 */
function UnsavedDraftRow({
  draft,
  onRecover,
  onDiscard
}: {
  draft: UnsavedDraftMeta
  onRecover: () => void
  onDiscard: () => void
}): React.JSX.Element {
  const [confirmingDiscard, setConfirmingDiscard] = useState(false)

  return (
    <div className="flex w-full items-center gap-3 rounded-md border border-border-subtle bg-page px-3 py-2">
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-13 font-semibold text-text-primary">
          {/* An empty preview is possible (a draft that is only whitespace),
          so it cannot be the only label -- fall back to naming what the row
          IS rather than rendering a blank line. */}
          {draft.preview || 'Untitled document'}
        </span>
        <span className="text-11-5 text-text-tertiary">
          Never saved · {formatRelativeTime(draft.updatedAt)}
        </span>
      </div>
      {confirmingDiscard ? (
        <>
          <span className="text-11-5 text-text-secondary">Discard permanently?</span>
          <button
            onClick={onDiscard}
            className="whitespace-nowrap rounded-sm px-2 py-1 text-11-5 font-semibold text-red-600 hover:bg-accent/9"
          >
            Discard
          </button>
          <button
            onClick={() => setConfirmingDiscard(false)}
            className="whitespace-nowrap rounded-sm px-2 py-1 text-11-5 text-text-tertiary hover:bg-accent/9 hover:text-text-primary"
          >
            Keep
          </button>
        </>
      ) : (
        <>
          <button
            onClick={onRecover}
            className="whitespace-nowrap rounded-md bg-accent px-3 py-1.5 text-11-5 font-semibold text-on-accent"
          >
            Recover
          </button>
          <button
            onClick={() => setConfirmingDiscard(true)}
            className="whitespace-nowrap rounded-sm px-2 py-1 text-11-5 text-text-tertiary hover:bg-accent/9 hover:text-text-primary"
          >
            Discard
          </button>
        </>
      )}
    </div>
  )
}

function HomeScreen(): React.JSX.Element {
  const goEditor = useAppStore((state) => state.goEditor)
  const goSettings = useAppStore((state) => state.goSettings)
  const homeActiveSection = useAppStore((state) => state.homeActiveSection)
  const setHomeActiveSection = useAppStore((state) => state.setHomeActiveSection)
  const openFile = useDocumentStore((state) => state.openFile)
  const openPath = useDocumentStore((state) => state.openPath)
  const error = useDocumentStore((state) => state.error)
  const clearError = useDocumentStore((state) => state.clearError)
  // Shared with File > New in the application menu (App.tsx) -- see
  // useCreateDocument's own comment for why this moved out of this component
  // rather than being reimplemented for the menu.
  const handleNewDocument = useCreateDocument()

  // Crash protection for never-saved documents: recovery is a real document
  // operation (it opens a tab), so it goes through the store, while listing
  // and discarding are app-level list management with no document state --
  // called directly on window.api, matching this component's own established
  // treatment of the recents list right beside it.
  const recoverUnsavedDraft = useDocumentStore((state) => state.recoverUnsavedDraft)

  const [recentFiles, setRecentFiles] = useState<RecentFileEntry[]>([])
  const [recentFilter, setRecentFilter] = useState('')
  const [unsavedDrafts, setUnsavedDrafts] = useState<UnsavedDraftMeta[]>([])
  const templatesSectionRef = useRef<HTMLElement>(null)
  const recentSectionRef = useRef<HTMLElement>(null)

  useEffect(() => {
    window.api.getRecentFiles().then(setRecentFiles)
  }, [])

  // A SEPARATE effect from the recents fetch above, not a combined one: these
  // are two independent round trips into two unrelated stores, and folding
  // them together would make a failure in either hide the other's result.
  // Refetched on every mount of this screen (not once per app run), so
  // returning to Home after saving a recovered draft shows it gone.
  useEffect(() => {
    window.api
      .listUnsavedDrafts()
      .then(setUnsavedDrafts)
      .catch((err: unknown) => {
        // Best-effort, matching this file's established "log and move on"
        // treatment for its other list fetches: worst case the recovery
        // section is absent for this visit, which is the same as the (very
        // common) no-drafts case rather than a broken screen.
        console.error('Failed to list unsaved documents', err)
      })
  }, [])

  const handleNavClick = (section: 'recent' | 'templates'): void => {
    setHomeActiveSection(section)
    const target = section === 'recent' ? recentSectionRef.current : templatesSectionRef.current
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const handleOpenFile = async (): Promise<void> => {
    const loaded = await openFile()
    if (loaded) goEditor()
  }

  const handleOpenRecent = async (filePath: string): Promise<void> => {
    const loaded = await openPath(filePath)
    if (loaded) goEditor()
  }

  // Fire-and-forget in the sense that a SUCCESSFUL open touches nothing about
  // this window's own state -- it stays exactly where it was (Home), which is
  // the whole point of opening a second document in its OWN window rather
  // than navigating away from this one. Product-completeness audit Tier 3,
  // B.2: it was previously ALSO fire-and-forget about a FAILED open -- a bare
  // `void`, no `.catch()` at all -- so a rejection (the new window failing to
  // create, or the target path failing its own re-validated isKnownPath
  // check inside that new window) became an unhandled promise rejection with
  // literally nothing surfacing anywhere: not this window's UI, not even a
  // console.error a developer could find. The button just looked dead.
  // Logs (matching handleRemoveRecent/handleClearRecents' own established
  // "log and move on" precedent just below) AND surfaces a generic error via
  // the existing error banner -- unlike those two, a completely silent
  // failure here has no OTHER visible symptom at all (no row disappears, no
  // list fails to update), so console-only would still leave a real user
  // with a click that appears to do nothing.
  const handleOpenInNewWindow = (filePath: string): void => {
    window.api.openInNewWindow(filePath).catch((err: unknown) => {
      console.error('Failed to open in new window', err)
      useDocumentStore.setState({
        error: 'Could not open this document in a new window.'
      })
    })
  }

  // Product-completeness audit 0.6. Low-stakes, deliberately no confirmation
  // dialog: this touches only this app's own recents list, never a real
  // document or file on disk, and removing a path can never be a data-loss
  // mistake the way discarding an edit is -- opening that file again via a
  // real native dialog immediately re-adds it (isKnownPath never loses the
  // ABILITY to open a file, only this app's own memory that it was opened
  // recently). Sets state directly from the call's own response rather than
  // a second getRecentFiles round trip.
  const handleRemoveRecent = async (filePath: string): Promise<void> => {
    try {
      const updated = await window.api.removeRecentFile(filePath)
      setRecentFiles(updated)
    } catch (err) {
      // Best-effort, matching this app's established "log and move on"
      // treatment for non-critical persistence failures elsewhere (window
      // bounds, recording a just-opened file, etc.) -- worst case here is a
      // stale row survives, exactly today's pre-existing status quo, not a
      // regression.
      console.error('Failed to remove recent file', err)
    }
  }

  // Second-pass product-completeness audit: the reasoning above --
  // "recoverable by reopening" -- covers a REMOVED path but was silently
  // wrong for a CLEARED one, because isKnownPath IS the recents list
  // (recent-files.ts's own comment). Wiping it out from under a document
  // that's open RIGHT NOW, in this window or any other, is not cosmetic:
  // version history starts returning empty, the four autosave/version-
  // history IPC handlers all drop-not-throw with no message (autosave
  // snapshots silently stop being written), the next Cmd+S downgrades to a
  // Save-As dialog with no explanation, and a dropped image fails with the
  // misleading "Save the document before adding images" -- none of which
  // "you can always reopen it" covers, because the document never closed.
  //
  // Three fixes were weighed: a confirmation dialog naming the consequence
  // when a document is open, re-adding an open path immediately after
  // wiping the list, or excluding open paths from the clear in the first
  // place. Excluding won. It's a strictly better OUTCOME than re-add-after
  // (re-adding leaves a real window, between the wipe and the re-add, where
  // isKnownPath doesn't yet recognize a path this app still has open --
  // excluding never creates that window), and it's genuinely CHEAP rather
  // than new mechanism: Multi-window support already made every window
  // report its own open tabs' paths to main, so main can compute "which
  // paths are open ANYWHERE" from state it already has and just not clear
  // those (see the file:clearRecents handler's own comment in
  // src/main/index.ts, and clearRecentFiles' in recent-files.ts, for the
  // mechanism). A confirmation dialog was rejected because it would need to
  // re-explain isKnownPath's consequences in prose every time, for an
  // action a user reasonably expects to be as low-stakes as the single-item
  // remove above -- and excluding open paths is what makes that expectation
  // true again instead of merely asserted.
  //
  // Returns the SURVIVING list (not necessarily []) for the same reason
  // handleRemoveRecent reads its own response above: state is set from what
  // main actually did, never assumed.
  const handleClearRecents = async (): Promise<void> => {
    try {
      const updated = await window.api.clearRecentFiles()
      setRecentFiles(updated)
    } catch (err) {
      console.error('Failed to clear recent files', err)
    }
  }

  // Removes the row optimistically on success only. A draft that could not be
  // read (already recovered in another window, or discarded there) resolves
  // false rather than throwing, and the row is dropped either way -- it names
  // something that is no longer there.
  const handleRecoverDraft = async (draftId: string): Promise<void> => {
    const recovered = await recoverUnsavedDraft(draftId)
    setUnsavedDrafts((drafts) => drafts.filter((draft) => draft.draftId !== draftId))
    if (recovered) goEditor()
  }

  // The row's own two-step confirm is what makes this safe to run without a
  // dialog -- see UnsavedDraftRow's comment. Fire-and-forget on the IPC and
  // remove the row regardless: the decision is already final, and a failed
  // delete leaves a row that reappears on the next visit rather than blocking
  // the user here.
  const handleDiscardDraft = (draftId: string): void => {
    window.api.discardUnsavedDraft(draftId).catch((err: unknown) => {
      console.error('Failed to discard unsaved document', err)
    })
    setUnsavedDrafts((drafts) => drafts.filter((draft) => draft.draftId !== draftId))
  }

  // Matches against the same basename RecentRow itself displays (not the
  // full path) -- filtering on a directory segment the user never sees
  // would be confusing when it silently included or excluded a row.
  const trimmedFilter = recentFilter.trim().toLowerCase()
  const filteredRecentFiles = trimmedFilter
    ? recentFiles.filter((entry) => {
        const filename = entry.filePath.split(/[/\\]/).pop() ?? entry.filePath
        return filename.toLowerCase().includes(trimmedFilter)
      })
    : recentFiles

  return (
    <div className="flex h-full bg-chrome-light font-sans text-text-primary">
      <nav className="flex w-[220px] flex-shrink-0 flex-col gap-1 border-r border-border-subtle p-4">
        <span className="mb-4 text-15 font-bold">PageDown</span>
        <button
          onClick={() => handleNewDocument()}
          className="mb-2 rounded-md bg-accent px-4 py-2 text-13 font-semibold text-on-accent"
        >
          New document
        </button>
        <button
          onClick={handleOpenFile}
          className="mb-4 rounded-md border border-border-subtle px-4 py-2 text-13 font-semibold text-text-primary"
        >
          Open file…
        </button>
        {/* Templates BEFORE Recent, matching the order `main` below actually
        renders them in ("Start new" gallery, then "Recent"). These two items
        are scroll links into those sections, so listing them in a different
        order than the sections appear is a straightforward contradiction: the
        second nav item scrolled UP, and the highlight tracked a position the
        page was not in.

        Reordering the NAV rather than the CONTENT, deliberately. Templates-first
        is what the page already does and is the more common "start here"
        layout; it also groups all three ways to begin something (New document,
        Open file…, Templates) contiguously, leaving Recent as the one
        "come back to something" entry. Moving Recent to the top instead would
        have pushed an eight-card template gallery below the fold for exactly
        the users who have recents, and would have put the page's primary call
        to action under a list. Both orders remove the contradiction; only this
        one leaves the content alone. */}
        <button
          onClick={() => handleNavClick('templates')}
          className={`rounded-md px-3 py-2 text-left text-13 ${homeActiveSection === 'templates' ? 'bg-accent/9 font-semibold text-accent' : 'text-text-primary'}`}
        >
          Templates
        </button>
        <button
          onClick={() => handleNavClick('recent')}
          className={`rounded-md px-3 py-2 text-left text-13 ${homeActiveSection === 'recent' ? 'bg-accent/9 font-semibold text-accent' : 'text-text-primary'}`}
        >
          Recent
        </button>
        <button
          onClick={goSettings}
          className="rounded-md px-3 py-2 text-left text-13 text-text-primary"
        >
          Settings
        </button>
      </nav>

      <main className="flex-1 overflow-auto p-6">
        {/* Product-completeness audit Tier 3, B.1 -- same fix, same reasoning,
        as EditorScreen's identical error banner: a discrete failure (an
        open/thumbnail/etc. error) with nothing announcing its own
        appearance to a screen reader. */}
        {error && (
          <div role="alert" className="mb-4 flex items-center gap-3 text-13 text-red-600">
            <span>{error}</span>
            <button onClick={clearError} className="font-semibold">
              Dismiss
            </button>
          </div>
        )}

        {/* FIRST on the page, above both Templates and Recent, and rendered
        only when there is genuinely something to recover. Position is the
        argument: this is work that would otherwise be lost, it appears on a
        small minority of launches, and burying it under an eight-card
        template gallery would make the one launch it matters on the one
        launch the user scrolls past it. It takes no space at all otherwise.

        No nav entry beside Templates/Recent, deliberately: those two are
        permanent destinations with a persisted active-section highlight
        (appStore's homeActiveSection), and a third item that exists only
        sometimes would leave that highlight pointing at a section that is
        not there. */}
        {unsavedDrafts.length > 0 && (
          <section className="mb-8">
            <h2 className="mb-1 text-11 font-bold uppercase tracking-[.05em] text-text-secondary">
              Unsaved documents
            </h2>
            <p className="mb-3 text-11-5 text-text-tertiary">
              These were never saved to a file. PageDown kept a copy.
            </p>
            <div className="flex flex-col gap-2">
              {unsavedDrafts.map((draft) => (
                <UnsavedDraftRow
                  key={draft.draftId}
                  draft={draft}
                  onRecover={() => void handleRecoverDraft(draft.draftId)}
                  onDiscard={() => handleDiscardDraft(draft.draftId)}
                />
              ))}
            </div>
          </section>
        )}

        <section ref={templatesSectionRef} className="mb-8">
          <h2 className="mb-3 text-11 font-bold uppercase tracking-[.05em] text-text-secondary">
            Start new
          </h2>
          <div className="flex flex-wrap gap-4">
            {TEMPLATES.map((template) => (
              <TemplateCard
                key={template.id}
                template={template}
                onSelect={() => handleNewDocument(template.content)}
              />
            ))}
          </div>
        </section>

        <section ref={recentSectionRef}>
          <div className="mb-3 flex items-center justify-between gap-4">
            <h2 className="text-11 font-bold uppercase tracking-[.05em] text-text-secondary">
              Recent
            </h2>
            {recentFiles.length > 0 && (
              <div className="flex items-center gap-3">
                <input
                  type="text"
                  value={recentFilter}
                  onChange={(e) => setRecentFilter(e.target.value)}
                  placeholder="Filter by filename…"
                  aria-label="Filter recent documents"
                  className="w-48 rounded-sm border border-border-subtle bg-page px-2 py-1 text-11-5 text-text-primary placeholder:text-text-tertiary"
                />
                {/* Product-completeness audit 0.6's "Clear recents" fix.
                Gated behind the same recentFiles.length > 0 check as the
                filter input just above -- no point offering to clear an
                already-empty list. No confirmation dialog -- see
                handleClearRecents' own comment for why this is safe. */}
                <button
                  onClick={handleClearRecents}
                  className="whitespace-nowrap text-11-5 text-text-tertiary hover:text-text-primary"
                >
                  Clear all
                </button>
              </div>
            )}
          </div>
          {recentFiles.length === 0 ? (
            <p className="text-13 text-text-tertiary">No recent documents yet</p>
          ) : filteredRecentFiles.length === 0 ? (
            <p className="text-13 text-text-tertiary">
              No recent documents match &ldquo;{recentFilter.trim()}&rdquo;
            </p>
          ) : (
            <div className="flex flex-col">
              {filteredRecentFiles.map((entry) => (
                <RecentRow
                  key={entry.filePath}
                  entry={entry}
                  onSelect={() => handleOpenRecent(entry.filePath)}
                  onOpenInNewWindow={() => handleOpenInNewWindow(entry.filePath)}
                  onRemove={() => handleRemoveRecent(entry.filePath)}
                />
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  )
}

export default HomeScreen
