# Design and interaction

Living creative guidance, not a replacement for the executable design system. Keep shared components, responsive behavior and accessibility intact. Treat numeric tuning as project- and breakpoint-specific unless there is strong evidence of a reusable principle.

## Established direction

- Let the subject lead. Avoid ornamental containers, borders and controls when they compete with the content; use structure when it aids comprehension or interaction. Prefer simple navigational affordances and preserve accessible keyboard/touch operation.
- Tailor the expanded editorial experience to the story. Shared homepage card geometry is a technical contract, not a mandate to make every project detail identical.
- Choose images for the different evidence they communicate; avoid redundant imagery or an accidental misleading impression. Judge real images, not empty placeholders. Preserve important composition, use cropping intentionally, and let spacing reflect narrative importance.
- Make project-local visual changes by default. Desktop and mobile tuning are independent. Prefer the existing palette, typography and component contracts unless the owner explicitly requests a shared change.

## Public examples and early observations

**Photography:** The featured slideshow and full gallery are distinct viewing experiences. Featured images need room to stand on their own; minimal surrounding UI should not compete with the photographs. See [the photography revision](https://github.com/enaz333/zane-websites/commit/1da0e0b22ebd3c17428be13c57eb80654ad2c52d). The owner can curate featured image order without imposing the same composition on non-photography projects.

**Roses of the Rubble:** The existing editorial layout guide notes that actor/audience interaction better conveys participatory theater than a crowd photo that could suggest a party. This illustrates imagery as evidence rather than decoration. The poster-led color palette and composition belong to Roses, not every project.

**Homepage Studio micro-tuning:** [PR #46](https://github.com/enaz333/zane-websites/pull/46) moved the bio below. [PR #55](https://github.com/enaz333/zane-websites/pull/55) changed desktop `philosophyY` to 27 and `bridgeY` to 54 while retaining existing bio and credentials X offsets. These are local settings and evidence of deliberate relative positioning; don't repeat the offsets on other pages or infer a universal preference for more space from one edit. Review future comparable tweaks for patterns.
