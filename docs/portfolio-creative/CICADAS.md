# Cicada Art: creative decisions

Owner-confirmed direction from the four-chapter portfolio iteration. The starting main revision is `531e811dec6fcf3bd130282a75fe2c0d9972b8ee`; the first complete draft is [4a4d729](https://github.com/enaz333/zane-websites/commit/4a4d729). These decisions describe this project; they are not a required template for other work. The final implementation is tracked by the Cicada release PR and the source links below. Do not infer a live deployment from a source merge alone.

## Story and structure

| Decision | Reason and scope |
| --- | --- |
| Four independently collapsible chapters: collection; art and exhibition; tree-credit data story; additional documentation. Sticky chapter headings also collapse the section. | Keep a detailed documentary story approachable without removing its depth. |
| Use action-led headings and specific subtitles: “Collecting 100,000 shells,” then art-making, then data that credits trees as creative collaborators. | Give readers a concrete reason to open each chapter; subtitles explain what happened rather than listing categories or tools. |
| Separate support for Diego’s art from Zane’s ownership of the exhibition and data story. | Credit the artist accurately while making Zane’s work clear through evidence: handwriting labels, sorting and digitizing records, and building the map. |
| Explain the material’s mechanism, not just the labor. | Intact hooked feet explain careful collection, sorting, upright preparation, and adhesion to burlap without glue or pins. |
| Keep the data useful to both art-making and attribution. | Variation in shell characteristics informed composition; the outlined painting helps readers see the boundaries between groups of material. It does not identify a particular tree from appearance alone. |

## Image, copy and interaction refinements

| Decision | Reason and scope |
| --- | --- |
| Pair the collection trailer with four complementary photos. Include the shell-covered tree and all three collectors with the full stack of tubs. | Communicate the scale of the emergence and who actually collected the material. Keep the complete team and stack in the crop. |
| Use unobstructed views for Populous and Co-Emergence; reserve the powerful woman-and-painting photo for the first card image. | Comparing the works and conveying their scale are different image jobs. Preserve the pointing visitor in the card rotation; add the collection-team image there too. |
| Minimize pale borders in card photos with small crops; bias the visitor crop toward removing more of the left edge. | Let the image fill its viewing area while preserving the person and painting. This is a Cicada card adjustment, not a global gallery redesign. |
| Show the outdoor LINE cart, coffee-dyed burlap, custom frames, upright shells, and close placement in that order. | Follow the physical making process. Favor the tray slightly in the sorting crop. The frame caption briefly explains the 17:13 ratio. |
| Replace the placement still with a short, silent loop, centered on the shell being placed. Click opens a full-size viewer; no inline play/pause badge. | Demonstrate the attachment mechanism directly without competing controls. Hidden chapters stop playback; reduced-motion preferences retain a deliberate open-to-play path. |
| Put exhibition text above one large ballroom image, then two supporting photos and the concert video in one row. | Show how the room was designed around the work; keep the Too Many Insects performance in that same section rather than creating another long shelf. Sound starts on request. |
| Center process captions and the two painting labels/descriptions under their images, including the description itself. Show Populous at its natural 1200:945 ratio; crop Co-Emergence only slightly to match that ratio without clipping its sides. | Align labels to the actual visual center and preserve the complete artwork. |
| Put “Label,” “Digitize,” and “Map” above the three evidence images. Zoom into the handwritten lid. | Readers should understand the sequence before studying the artifacts; small writing needs to be legible at thumbnail scale. |
| Crop the static overview between the top and bottom red-marker groups and match the neighboring image height. | Preserve the relevant collection regions while keeping the process row compact. Do not cut off either marker group just to fill a rectangle. |
| Use a larger, square what3words detail showing the named address and a neighboring marker. Caption: “Each what3words address marks a single tree.” | Show the granularity of the location system, not just a single isolated pin. |
| Lead with the what3words introduction (text left, example right), then the interactive map (map left, explanation and explicit click instruction right), then the Label → Digitize → Map evidence row, then the outlined Populous painting (image left, “More than just credit” title and explanation right). | Put the working interaction early, make its affordance explicit, then explain the supporting process and why the data mattered beyond attribution. Stack the pairs on narrow screens. |
| Reuse the Photography viewer and Studio photo-management controls for extra documentation. Add a card note crediting Zane’s documentation. | Keep curation familiar and preserve the shared render, preview and download workflow. |
| Describe Populous through vortex/anti-vortex patterns and 23 continuous hours of placement; frame Co-Emergence through the scale of a double emergence. Remove the location/date kicker. | Let the art and its ideas carry the story; retain context where it explains the work. |

## December 7 editorial refinement

| Decision | Reason and scope |
| --- | --- |
| Use a transparent outlined open heading for chapter 01, which overlaps the project gradient; retain the paper fill for the remaining sticky headings. | A solid pale block interrupts the gradient. Preserve collapse behavior and readable contrast. |
| Let standalone chapter prose span the content width; reserve a side column only for a meaningful supplementary visual, such as the what3words example. | Avoid unused right-hand whitespace while keeping evidence beside the relevant paragraph. |
| Fill documentary photo frames by default; use the collection team photo’s natural landscape ratio for the lower row so the full team and tubs remain visible without letterbox bars. The earlier local preference for white rather than tan containment mattes is superseded for photographs by the subsequent explicit no-bars rule in [DESIGN.md](DESIGN.md): crop to fill fixed slots, or allow natural proportions where the complete image matters. | A clean filled frame is preferred, but never crop away the evidence or the edges of an artwork simply to force a uniform box; adjust the frame when necessary. The historical source may still contain legacy containment treatments; the updated rule guides future design work. |
| Replace the small “Building a show” eyebrow and “Give the work a room.” heading with one direct “Building a show” heading. | Prefer a plain, informative title over redundant hierarchy or a decorative metaphor. |

Feedback is owner-confirmed against main revision `37a3c92f162db606ba203409106854400fb2bf11`; implementation is in the linked source files. The revised map placement supersedes the earlier centered two-visual layout.

## Published Studio refinements

- The card gives making and documentation their own beats. “Collecting 100,000 cicada shells to make art and using data to tell the story.” became “Collecting 100,000 cicada shells to make art. Using data to tell the story.” The credit line drops one word, from “All documentation was done by me.” to “All documentation done by me.”
- “Turning the shells into art (+ a gallery show)” names the material directly and stands on its own. “Using data to credit the trees” keeps its subtitle, “Turning handwritten data into an interactive map.” Here the title states the purpose and the subtitle supplies the mechanism. The last chapter is “Additional photos”.
- “I prepped them and he placed them.” makes the collaborators’ division of labor explicit. The expanded sorting paragraph earns its length by tracing the five times each shell was handled and what happened if a leg broke. The longer credit paragraph distinguishes the shared intention from the catalog and map work the author led.
- The three process headings, Label, Digitize and Map, share 125% desktop scale. The first two move 50 pixels right and the third moves 105 pixels right. Mobile keeps its original placement. Preserve this relationship within the three-column composition. The three review records remain available for geometry checks.

[Studio revision and complete manifest changes](https://github.com/enaz333/zane-websites/pull/101)

## Implementation evidence

- [Editorial story](../../sites/personal/src/portfolio/projects/cicadas/content/editorial.html): chapter copy, image roles, process order and map framing.
- [Project manifest](../../sites/personal/src/portfolio/projects/cicadas/project.json): card curation, crops, credit and documentation library.
- [Project styles](../../sites/personal/src/portfolio/projects/cicadas/content/project.css): caption alignment, image crops and responsive composition.
- [Chapter/video component](../../sites/personal/src/portfolio/design-system/components/cicada-chapters.js): sticky collapse, visibility-aware looping and the enlarged video viewer.

The original tree-map component, 24 collection records, immutable archive, print settings, private storage protections and manual engineering-release approval remain technical constraints rather than creative preferences.
