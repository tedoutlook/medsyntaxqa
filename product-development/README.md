# Product development resources

Material for planning and shaping MedSyntax (EDITOR) and MedSyntaxMulti (WORKSPACE). Nothing here is loaded by the site.

Suggested contents:

- **Research:** user interviews, librarian or searcher workflows, notes on search-engine syntax (PubMed, Embase, Ovid, ...).
- **Roadmap:** goals, priorities and release plans. The feature list and TODOs are in `FEATURES.md`.
- **Designs:** sketches, mock-ups and screenshots of proposed UI changes.
- **Feedback:** user feedback, issue summaries and conference notes.
- **Example queries:** real-world queries useful for demos and test cases.

Documents:

- [FEATURES.md](FEATURES.md): the feature list, the TODO list and known risks.
- [keyboard-navigation.md](keyboard-navigation.md): requirements for keyboard navigation in the WORKSPACE (built).
- [prototypes/keyboard-navigation.html](prototypes/keyboard-navigation.html): throwaway prototype for it. Open it in a browser; it needs no server.
- [workspace-ux.md](workspace-ux.md): UX requirements for the WORKSPACE: visual style, managing items, and keyboard navigation on top of `keyboard-navigation.md` (built).
- [prototypes/workspace-ux.html](prototypes/workspace-ux.html): throwaway prototype for it. Opens from disk too.
- [workspace-minimal-view.md](workspace-minimal-view.md): requirements for a minimal view of the WORKSPACE, without the buttons that change the list (built).
- [workspace-header-section.md](workspace-header-section.md): requirements for a collapsible section in the WORKSPACE's header with the tool links, colours and help (built).
- [architecture-plan.md](architecture-plan.md): the layered structure of the JavaScript (SOLID), its open points, and how both pages load their ES modules.

Note: only `site/` is published on GitHub Pages, so files here are not on the website. They are still visible to anyone who can see the repo, so don't put private or confidential material in this folder.
