# Portfolio design conventions

These technical conventions describe the shared website and editor. Private feedback, personal planning, candidate preferences and revision history are maintained outside public Git.

- Keep the homepage, standalone project pages and print output connected to the same editable source and shared renderer.
- Preserve V29 desktop cards: 2:1 geometry, gallery left, copy right and aligned underlined actions.
- Preserve mobile cards: centered single-line title, gallery, left-aligned description, optional metadata and unboxed actions.
- Keep desktop and mobile tuning independent. Maintain the existing palette, typography, gradients and motion unless a shared design change is explicitly requested.
- Keep gallery dots, keyboard/pointer navigation, caption toggles and image selection state.
- Align the right edge of “Full project details” with the subtitle box by default on desktop and mobile. Only projects with `highlightsEnabled: true` show “What makes it cool?” alongside it. Opening highlights replaces the desktop copy panel or the full mobile card while keeping the actions in place.
- Expand project details inline without automatic scrolling. Support independently open shelves and synchronized collapse.
- Preserve each project's independently linkable short route and return-to-home anchor.
- Metadata is optional and ordered. An explicit empty metadata array stays empty.
- Use project-specific display fonts with the shared body typography; do not add unlicensed font binaries.
- Keep the opening full-width and square-cornered, with its existing 20:9 video and independent device tuning.
- Opening order moves the biography/credentials banner as one unit. Expanded-content spacing remains one shared setting.
- Keep editor alignment guides out of generated public output.
- Export individual landscape Letter PDFs with a separate cover, one-line fitted title, and one or two cover images. Current stories use explicit print pagination; do not clip content.
- Save and PDF export are separate actions. Retain previous approved PDFs when making web-only edits.
- Use the current executable CSS/JS and design-system contract for exact dimensions and timing. Do not add historical tuning offsets a second time.
- Keep project art direction local unless a shared change is requested. Do not silently turn a local exception into a global rule.

Keep Contact to the left of Projects at the upper right, visible over the opening video and in the pinned header. Both use plain text with an underline on hover or keyboard focus. Center exploration progress below the name and actions on small screens, and between them on wider screens. Project names scroll to their homepage cards. The separate link icons copy those cards’ addresses.
