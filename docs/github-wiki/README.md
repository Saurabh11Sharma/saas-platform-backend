# GitHub Wiki source pack

This folder contains the version-controlled Markdown source for the repository's reader-facing GitHub Wiki. Keeping the content in the main repository gives the pages normal code review, history, and backups.

## Publication

The GitHub Wiki was initialized by the repository owner on 29 December 2026. The source pages are under `pages/`.

The workflow [publish-wiki.yml](../../.github/workflows/publish-wiki.yml) publishes both language editions after changes to `docs/github-wiki/pages/**` reach `main`. It uses the repository-scoped `GITHUB_TOKEN` with `contents: write`; it does not require a personal access token or third-party action. The workflow publishes 18 reader-facing pages and the dedicated `_Sidebar.md`, while preserving additional Wiki pages that are not part of this source pack.

The initial Home page only needs to be created manually once in GitHub's Wiki UI. That bootstrap step has already been completed.

The source files are authoritative, but their presence in `main` does not by itself prove that the live Wiki is current. After each publishing change, verify that the `Publish GitHub Wiki` Actions run completed successfully and check the affected live page and sidebar before reporting the update as published.

## Manual publication fallback

Use this only when the sync workflow is disabled or unavailable. Run from the main repository root:

```bash
git clone https://github.com/Saurabh11Sharma/saas-platform-backend.wiki.git ../saas-platform-backend.wiki
cp docs/github-wiki/pages/*.md ../saas-platform-backend.wiki/
cd ../saas-platform-backend.wiki
git add _Sidebar.md Home.md Project-Overview.md Architecture-and-Project-Structure.md Development-Setup-and-Usage.md Field-Operations-Product-Guide.md Security-and-Tenant-Isolation.md Release-History-and-Changelog.md References-and-Architecture-Decisions.md Roadmap-and-Ongoing-Updates.md Hindi-Home.md Hindi-Project-Overview.md Hindi-Architecture-and-Project-Structure.md Hindi-Development-Setup-and-Usage.md Hindi-Field-Operations-Product-Guide.md Hindi-Security-and-Tenant-Isolation.md Hindi-Release-History-and-Changelog.md Hindi-References-and-Architecture-Decisions.md Hindi-Roadmap-and-Ongoing-Updates.md
git diff --cached --quiet || git commit -m "docs(wiki): publish project handbook and history"
git push origin HEAD
```

If the Wiki repository is already cloned, pull its latest default-branch changes before copying the source pages.

## Maintained pages

- `pages/Home.md`
- `pages/Project-Overview.md`
- `pages/Architecture-and-Project-Structure.md`
- `pages/Development-Setup-and-Usage.md`
- `pages/Field-Operations-Product-Guide.md`
- `pages/Security-and-Tenant-Isolation.md`
- `pages/Release-History-and-Changelog.md`
- `pages/References-and-Architecture-Decisions.md`
- `pages/Roadmap-and-Ongoing-Updates.md`
- `pages/Hindi-Home.md` and eight `pages/Hindi-*.md` guides — a separate, Hindi-only reader edition.
- `pages/_Sidebar.md` — two distinct navigation groups: English and सरल हिन्दी.

## Language separation

The English pages remain English-only. The Hindi edition has its own landing page (`Hindi-Home.md`) and its own sidebar group. Only the English Home page provides a separate language entry point; Hindi articles do not embed English article translations or require users to navigate the English section. Keep technical identifiers, commands and official product names unchanged where translating them would make instructions ambiguous.

## Maintenance rules

1. Update the relevant Wiki source page in the same pull request as its roadmap, implementation, or security documentation change.
2. Record delivery milestones in the root `CHANGELOG.md`; do not invent release versions or tags.
3. Keep the distinction between implemented, in-progress, planned, and blocked capabilities explicit.
4. Preserve Wiki pages not maintained in this source pack; the sync workflow does not delete unrelated pages.
5. Verify both Home pages, the English and Hindi sidebar groups, and all page links after changes to the Wiki structure.
6. Update both language editions for meaningful product/status changes; keep the Hindi wording simple and preserve the same implementation boundaries.

The `docs/wiki/` directory remains the detailed, source-controlled Project Engineering Handbook. This Wiki pack is the shorter public-facing project guide.
