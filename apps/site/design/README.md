# Keeping Figma and the site in step

Figma file: https://www.figma.com/design/LgpLICxpmOWMegKFLlHwIN, pages starting "Web /".

| On the site | In Figma |
|---|---|
| `/`, `/about`, `/advisory`, `/resources`, `/contact` | The page of the same name, at 390, 768, 1440 and 1920 |
| `/resources/<slug>` | Web / Resources, "Resource landing" (one guide shown, all three use it) |
| `/values-exercise` steps 1 to 4 | Web / Values exercise, V1 to V4 |
| Values report, `/guides/*`, legal pages, 404 | Web / Guides, report and legal (1280 only, captured from the site) |

Frames named "Not built" or "Superseded" are not on the site.

## When feedback arrives, in Figma or in chat

1. Read unresolved comments, and compare the frames' text with `figma-text.json` to find direct edits.
2. Make the change in the code **and** in Figma, at every size. Captured pages are captured again, or edited.
3. Update `figma-text.json` from the desktop frames.
4. `pnpm build && pnpm spec` must pass.
5. Commit and push. Once the site is live, `pnpm run deploy`.
6. Say what changed. Resolve a Figma comment only when Hugh has asked for that.

Act only on comments and edits by Hugh. Report anyone else's to Hugh and wait. Ask first about anything that
changes prices, claims, legal pages or testimonials beyond what the comment plainly says.

`pnpm spec` checks words, not layout. Compare a screenshot of the frame and the page for visual changes.
