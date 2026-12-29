# GitHub Wiki source pack

This folder contains the version-controlled Markdown source for the repository's reader-facing GitHub Wiki. Keeping the content in the main repository gives the pages normal code review, history, and backups.

## Publication

The GitHub Wiki was initialized by the repository owner on 29 December 2026. The source pages are under `pages/`.

The workflow [publish-wiki.yml](../../.github/workflows/publish-wiki.yml) publishes them to the Wiki after changes to `docs/github-wiki/pages/**` reach `main`. It uses the repository-scoped `GITHUB_TOKEN` with `contents: write`; it does not require a personal access token or third-party action. The workflow copies the nine maintained pages and preserves any additional Wiki pages that are not part of this source pack.

The initial Home page only needs to be created manually once in GitHub's Wiki UI. That bootstrap step has already been completed.

## Manual publication fallback

Use this only when the sync workflow is disabled or unavailable. Run from the main repository root:

```bash
git clone https://github.com/Saurabh11Sharma/saas-platform-backend.wiki.git ../saas-platform-backend.wiki
cp docs/github-wiki/pages/*.md ../saas-platform-backend.wiki/
cd ../saas-platform-backend.wiki
git add Home.md Project-Overview.md Architecture-and-Project-Structure.md Development-Setup-and-Usage.md Field-Operations-Product-Guide.md Security-and-Tenant-Isolation.md Release-History-and-Changelog.md References-and-Architecture-Decisions.md Roadmap-and-Ongoing-Updates.md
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

## Maintenance rules

1. Update the relevant Wiki source page in the same pull request as its roadmap, implementation, or security documentation change.
2. Record delivery milestones in the root `CHANGELOG.md`; do not invent release versions or tags.
3. Keep the distinction between implemented, in-progress, planned, and blocked capabilities explicit.
4. Preserve Wiki pages not maintained in this source pack; the sync workflow does not delete unrelated pages.
5. Verify the live Home page and navigation after changes to the Wiki structure.

The `docs/wiki/` directory remains the detailed, source-controlled Project Engineering Handbook. This Wiki pack is the shorter public-facing project guide.
