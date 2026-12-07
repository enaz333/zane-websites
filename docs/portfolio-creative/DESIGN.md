# Design and interaction

Living creative guidance, not a replacement for the executable design system. Keep shared components, responsive behavior and accessibility intact. Treat numeric tuning as project- and breakpoint-specific unless there is strong evidence of a reusable principle.

## Established direction

- Let the subject lead. Avoid ornamental containers, borders and controls when they compete with the content; use structure when it aids comprehension or interaction. Prefer simple navigational affordances and preserve accessible keyboard/touch operation.
- Long documentary stories can use concise, independently expandable chapters with a sticky heading that also collapses the section. Cicada Art pairs a trailer with four complementary stills, then reserves additional documentation for the existing photo viewer. Use this when the owner requests depth without a long initial scroll. Process motion should demonstrate the mechanism: a close, silent loop can replace a placement still. Keep contextual concert footage with the exhibition photographs rather than adding another long section. Preserve subject position when matching the neighboring image crop.
- Owner-approved shared gallery behavior: each project has an optional, initially collapsed Gallery without a subtitle; Photography remains an open gallery. Keep the library and featured slideshow independently ordered. Default landscape slides to filling the frame, preserve portraits without a surrounding box, and offer natural proportions or crop-to-fill overrides. Studio may change a project’s accent with presets or a hex value while retaining the shared gradient system. This updates the earlier Photography-only exception; it does not standardize project colors. Implementation: `lib/model.mjs`, `lib/render.mjs`, `studio-hub/index.html` (Studio usability revision, December 2026).
- Tailor the expanded editorial experience to the story. Shared homepage card geometry is a technical contract, not a mandate to make every project detail identical.
- Choose images for the different evidence they communicate; avoid redundant imagery or an accidental misleading impression. Judge real images, not empty placeholders. Preserve important composition, use cropping intentionally, and let spacing reflect narrative importance. In Cicada Art, the owner’s iteration distinguishes unobstructed artwork views from atmospheric portraits: use the former to compare the paintings, and reserve the latter for the card and exhibition story. Keep the full collection team and material volume visible; crop labels until their writing is legible. Put process titles above their evidence and the map introduction above both paired visuals.
- Make project-local visual changes by default. Desktop and mobile tuning are independent. Prefer the existing palette, typography and component contracts unless the owner explicitly requests a shared change.

## Public examples and early observations

**Photography:** The featured slideshow and full gallery are distinct viewing experiences. Featured images need room to stand on their own; minimal surrounding UI should not compete with the photographs. See [the photography revision](https://github.com/enaz333/zane-websites/commit/1da0e0b22ebd3c17428be13c57eb80654ad2c52d). The owner can curate featured image order without imposing the same composition on non-photography projects.

**Roses of the Rubble:** The existing editorial layout guide notes that actor/audience interaction better conveys participatory theater than a crowd photo that could suggest a party. This illustrates imagery as evidence rather than decoration. The poster-led color palette and composition belong to Roses, not every project.

**Homepage Studio micro-tuning:** [PR #46](https://github.com/enaz333/zane-websites/pull/46) moved the bio below. [PR #55](https://github.com/enaz333/zane-websites/pull/55) changed desktop `philosophyY` to 27 and `bridgeY` to 54 while retaining existing bio and credentials X offsets. These are local settings and evidence of deliberate relative positioning; don't repeat the offsets on other pages or infer a universal preference for more space from one edit. Review future comparable tweaks for patterns.

See the [Cicada Art decision record](CICADAS.md) for the owner-confirmed major choices and detailed refinements, with source evidence and project scope.
