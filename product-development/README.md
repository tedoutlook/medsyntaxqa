# Product development resources

Material for planning and shaping MedSyntax (EDITOR) and MedSyntaxMulti (WORKSPACE). Nothing here is loaded by the site.

Suggested contents:

- **Research:** user interviews, librarian or searcher workflows, notes on search-engine syntax (PubMed, Embase, Ovid, ...).
- **Roadmap:** goals, priorities and release plans. The feature list is in `FEATURES.md`, the TODOs in `BACKLOG.md`.
- **Designs:** sketches, mock-ups and screenshots of proposed UI changes.
- **Feedback:** user feedback, issue summaries and conference notes.
- **Example queries:** real-world queries useful for demos and test cases.

Documents:

- [FEATURES.md](FEATURES.md): the feature list.
- [BACKLOG.md](BACKLOG.md): the TODO list and known risks.
- [KEYBOARD-NAVIGATION.md](KEYBOARD-NAVIGATION.md): requirements for keyboard navigation in the WORKSPACE (built).
- [prototypes/keyboard-navigation.html](prototypes/keyboard-navigation.html): throwaway prototype for it. Open it in a browser; it needs no server.
- [WORKSPACE-UX.md](WORKSPACE-UX.md): UX requirements for the WORKSPACE: visual style, managing items, and keyboard navigation on top of `KEYBOARD-NAVIGATION.md` (built).
- [prototypes/workspace-ux.html](prototypes/workspace-ux.html): throwaway prototype for it. Opens from disk too.
- [WORKSPACE-MINIMAL-VIEW.md](WORKSPACE-MINIMAL-VIEW.md): requirements for a minimal view of the WORKSPACE, without the buttons that change the list (replaced by the rows view of `WORKSPACE-COMPACT-LAYOUT.md`).
- [WORKSPACE-COMPACT-LAYOUT.md](WORKSPACE-COMPACT-LAYOUT.md): requirements for the WORKSPACE's toolbar header, compact cards and rows view, with one row per query (built).
- [WORKSPACE-HEADER-SECTION.md](WORKSPACE-HEADER-SECTION.md): requirements for a collapsible section in the WORKSPACE's header with the tool links, colours and help (built).
- [ICHUSHI-WEB.md](ICHUSHI-WEB.md): Ichushi-Web as an experimental database in the WORKSPACE: decisions, syntax, open questions and sources (built).
- [WORKSPACE-IMPORT-EXPORT.md](WORKSPACE-IMPORT-EXPORT.md): requirements for exporting the WORKSPACE's queries to a CSV or JSON file and importing them (built).
- [MATOMO.md](MATOMO.md): usage statistics with our own Matomo: decisions, checklists and the pull request for the MedSyntax Framework (live since 2026-12-30; the Framework waits for its pull request).
- [OFFLINE-CACHING.md](OFFLINE-CACHING.md): requirements and design for working offline with a service worker (built).
- [ARCHITECTURE-PLAN.md](ARCHITECTURE-PLAN.md): the layered structure of the JavaScript (SOLID), its open points, and how both pages load their ES modules.
- [COMPLEXITY-PLAN.md](COMPLEXITY-PLAN.md): a plan to bring the functions over the cognitive and cyclomatic limits of `npm run code-quality` back under them (not built).

Note: only `site/` is published on GitHub Pages, so files here are not on the website. They are still visible to anyone who can see the repo, so don't put private or confidential material in this folder.
