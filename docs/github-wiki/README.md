# GitHub Wiki source pack

This folder contains the version-controlled Markdown source for the repository's GitHub Wiki pages. Keep it in the main repository so the page content has normal code review, history and backups.

## Publication status

Repository settings confirm that Wiki is enabled. However, GitHub has not initialized the separate `SaaS Platform Backend.wiki` git repository yet: its repository endpoint currently returns 404. GitHub's documented flow requires saving the first page through the repository's **Wiki → New Page → Save Page** UI before the wiki can be cloned.

The connected GitHub integration can create ordinary repository files, branches, issues and PRs, but it does not expose Wiki page creation or a git push to the special `.wiki.git` remote. This source pack is ready; publishing it into the Wiki section requires the one-time first-page initialization and a git push.

## One-time publish

1. Open [the repository Wiki](https://github.com/Saurabh11Sharma/saas-platform-backend/wiki).
2. Select **Create the first page** or **New Page**.
3. Save a simple page titled **Home**. The content can be replaced by `pages/Home.md`.
4. In a Codespace or local clone of the main repository, run:

```bash
git clone https://github.com/Saurabh11Sharma/saas-platform-backend.wiki.git ../saas-platform-backend.wiki
cp docs/github-wiki/pages/*.md ../saas-platform-backend.wiki/
cd ../saas-platform-backend.wiki
git add *.md
git commit -m "docs(wiki): publish project handbook and history"
git push origin HEAD
```

The wiki's default branch is the live version. The first-page initialization must be completed before cloning, as described in [GitHub's Wiki documentation](https://docs.github.com/en/communities/documenting-your-project-with-wikis/adding-or-editing-wiki-pages).

## Pages

- `pages/Home.md`
- `pages/Project-Overview.md`
- `pages/Architecture-and-Project-Structure.md`
- `pages/Development-Setup-and-Usage.md`
- `pages/Field-Operations-Product-Guide.md`
- `pages/Security-and-Tenant-Isolation.md`
- `pages/Release-History-and-Changelog.md`
- `pages/References-and-Architecture-Decisions.md`
- `pages/Roadmap-and-Ongoing-Updates.md`

## Maintenance rule

Update these pages in the same PR as the corresponding roadmap/changelog/daily-log changes. The repository's `docs/wiki/` remains the engineering handbook; this pack is the concise reader-facing GitHub Wiki navigation layer.
