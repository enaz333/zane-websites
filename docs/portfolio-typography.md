# Portfolio typography and rollback

On December 21, 2026, Zane chose Allo throughout the portfolio after comparing the original type, Allo body only and Allo throughout. He preferred sharper titles with more space between letters. The slider screenshot records the first three settings. The fourth preserves the existing project title weight.

| Studio control | Approved value |
| --- | ---: |
| Roundness | 0 of 100 |
| Letter spacing | 1.4% |
| Word spacing | 1.5% |
| Boldness | 700 |

Spacing is relative to the heading’s font size. The roundness slider controls Allo’s ROND axis. Body copy keeps the font’s default roundness and its existing weight hierarchy. Project titles shrink only when needed to fit their available width.

## Revert or compare

1. In Studio, open Projects → Typography.
2. Choose **Original typography** to restore the previous font rules, including the existing project-specific display faces, letter spacing and weights. **Allo body only** keeps the original titles. Both choices preserve the four slider values.
3. Choose **Allo throughout** to resume tuning or **Restore approved Allo settings** to return to the table above.
4. Review the homepage, expanded projects and standalone previews at desktop and mobile sizes. Changes stay in the editor until published through the usual workflow.

For a source rollback, change only `typography.mode` to `original` in `sites/personal/src/portfolio/site/site-config.json`. Rebuild with `node scripts/build_portfolio.mjs` and run `node scripts/check_portfolio.mjs`. No project edits or font removal are needed. A historical configuration without a typography field also renders the original styles.

The website uses [Josh Puckett’s Allo](https://allo.joshpuckett.me/) 1.2.5, hosted locally in `site/homepage/assets/` alongside the SIL Open Font License. The paused print styles and artwork containing lettering are separate.
