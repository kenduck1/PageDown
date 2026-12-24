# Changelog

Notable changes per release. Dates are release dates, not development dates.

This project is pre-1.0: minor versions may contain breaking changes, and the
Markdown a document round-trips to is not yet frozen (see the note on
normalisation under 0.1.0).

## Unreleased

### Added

- **Paste understands Markdown.** Pasting Markdown source into the Format
  canvas now produces real headings, lists, tables and emphasis; it used to
  insert the raw symbols and save them escaped (`\# Title`). Ordinary prose is
  left alone, and pasting with Shift held pastes literally.
- **Paste a screenshot** or copied image into a saved document. It is written
  next to the document, exactly as a dropped image is.
- **Paste a URL over selected text** to link it. With nothing selected, a
  pasted URL becomes a working link.
- `Cmd/Ctrl+K` inserts or edits a link.
- **Reopen Closed Tab** (`Cmd/Ctrl+Shift+T`), including a never-saved document
  closed with "Don't Save". Next/Previous Tab (`Ctrl+Tab`, `Ctrl+Shift+Tab`).
- Drop a `.md` file anywhere on the window to open it.
- The status bar counts the words in the current selection.

### Fixed

- Save, Save As and every export suggest a real filename, from the document's
  own name or its first line, instead of always `Untitled` or `document`.
  Exports open in the document's folder.
- Address blocks in the Letter and Cover Letter templates printed as one
  run-on line.
- Submitting a URL in the link popover with nothing selected did nothing.
- Home-screen thumbnails cut off the top of the page, hiding the title,
  and on Windows and Linux included a scrollbar.

## 0.1.1 — 2026-08-18

macOS builds are now **signed and notarized**, and open normally on first
launch.

### Added

- **In-app updates.** The app checks for a new release, downloads it in the
  background, and offers to restart and install. Never installs without an
  explicit click. Requires a public repository to function.
- **Comment history.** Resolve, unresolve and delete are now three distinct
  actions; resolved comments stay in the document and collapse into their own
  section rather than being destroyed.
- Comments can span more than one paragraph.
- Clicking a highlighted comment in the document reveals it in the sidebar.

### Fixed

- The selected text stays visible while the comment or link composer has focus.
- Running headers and footers now render in the Format canvas, not only in the
  paginated preview and exported output.
- The frontmatter placeholder box no longer paints onto page 1 of the editor
  canvas; it renders as nothing, matching every output surface.
- macOS `Info.plist` usage descriptions were nested under a stray `"0"` key and
  so were invisible to the OS. Camera and microphone declarations, inherited
  from a project template and never used, are removed.

### Changed

- Electron 39 → 43. Electron 39 was out of support and no longer receiving
  Chromium security fixes. No page count changed across the reference corpus.

## 0.1.0 — 2026-08-16

First public build. PageDown has been in development for some time; this is the
first version packaged for download rather than run from source.

### Editing

- Three modes — **Format** (WYSIWYG canvas), **Source** (raw Markdown), and
  **Split** (editor plus live paginated preview).
- Real page boundaries drawn in the Format canvas, recovered from the same
  pagination engine that produces the PDF rather than computed separately.
- Formatting toolbar, `/` slash palette, selection bubble menu with table
  row/column/alignment editing, Find & Replace, and inline comments stored in
  the Markdown itself.
- Tabs, multiple windows, outline sidebar, word and character counts.

### Layout

- Page size (Letter, A4, Legal, Custom), orientation, per-side margins.
- Running headers and footers with real page numbering, rendered on every
  surface including the editor canvas.
- Typography themes and document fonts, with bundled OFL typefaces so text
  metrics — and therefore page counts — do not vary by machine.
- Page breaks, table of contents with real page numbers, image sizing and
  drag-to-resize.

### Output

- PDF export and native printing, both driven through the same render context
  as the live preview.
- Self-contained HTML export with embedded fonts and inlined local images.
- Word (`.docx`) export.

### Safety

- Autosave with crash recovery and version history for saved documents; a
  separate draft store protects never-saved documents.
- Prompts before closing or quitting with unsaved work.
- External-change detection on save, so two windows editing one file cannot
  silently clobber each other.
- Document content renders in a sandboxed, separate-origin context with no IPC
  or filesystem access. Remote images are blocked by default per document.

### Known limitations

- **No auto-update.** Watch releases for new versions.
- **The first edit to a document normalises its whole Markdown file** to the
  editor's canonical form — bullet style, emphasis markers, fence style, a
  trailing newline. An untouched file's bytes are preserved exactly; an edited
  one is not guaranteed byte-identical outside the edit. Inherent to WYSIWYG
  over Markdown.
- **Split mode re-paginates the whole document per settled edit.** Around 170ms
  for 20 pages, ~2.5s for 300 — fine for reports and letters, degrading for
  very long documents.
- Orphan and widow control is not implemented.
- Split mode's two panes follow each other by page rather than scrolling in
  exact sync, and can drift on documents with heavy break avoidance.
