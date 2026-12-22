# Copy and voice

A local credential edit in Studio #178 changed “HATCH Europe - Young Innovators Scholarship” to “HATCH Europe - Young Innovators Scholarship (NextGen)”. Preserve the specific program identifier when editing this entry.

Living preferences; apply to the right context, not mechanically. The existing portfolio writing guide describes the card and editorial format.

## Established direction

- Favor direct, concrete language with a point of view. Explain what happened and why it matters. Avoid generic promotional phrasing, vague abstractions, filler adjectives and invented significance. Keep meaningful existing phrasing.
- Personal creative practices can be written in first person, with details of lived behavior rather than a generic definition of the medium. Collaborative work should distinguish personal contribution from team outcomes.
- Let individual highlights express a memorable idea in their own right; use supporting text to make the idea specific, rather than restating the heading. Vary rhythm and length to suit the idea. Chapter titles can also name the action and scale directly: Cicada Art’s owner-directed headings move from collecting 100,000 shells, to making art, to using data to credit creative collaborators. Let a chapter subtitle answer the question or set the practical scope that the title introduces.
- Prefer a single clear heading to an eyebrow that repeats a metaphorical headline (Cicada Art: “Building a show” replaces “Building a show” + “Give the work a room.”). Give unfamiliar interactive media an explicit, short action cue alongside the explanation, rather than relying on a reader to infer it from the visual.
- Use a supported fact and concrete examples when they carry an abstract value. Give a distinct idea room to stand on its own, even in a compact layout. Preserve copy in layout-only requests.

## Captions, labels and short-form copy

Use the role of the text to choose its wording. These are working defaults, not fixed templates or length targets.
- In the [Agentic Portfolio Studio film](AGENTIC-STUDIO.md), the narration explains the tool. Zane changed the yellow credit from “built by Zane Giordano. See more at Zanegiordano.com” to “Built by Zane Giordano.” with “Zanegiordano.com” alone on the next line. Capitalize the credit and let the address stand on its own. In shot four, “a first draft of your page” became “a first draft of that project.” Name the unit someone can repeat, then show the next one. For steps that work across tools, Zane changed “Codex” to “your AI agent.” Keep tool names inside the two diagrams where the specific setup matters.
- A caption should orient the reader or add useful context, a mechanism, scale, attribution or an interesting detail not obvious from the visual. If simple identification is sufficient, keep it simple. Avoid repeating nearby prose, generic praise, or explaining the visible image at unnecessary length. A caption is not alt text; preserve descriptive accessibility text separately.
- Use the most natural, specific words that do the job. Prefer straightforward explanation over clever-but-vague phrasing when the reader needs to understand something. A fragment, one-word label, or full sentence can all work; do not mechanically force one format.
- Process labels can be short action words when the sequence and supporting captions provide context. In a teaching example, state the actual action before offering an intuition or heuristic for doing it; BuildFest’s Step 1 starts with finding a moment when a problem manifests, then suggests looking for strong emotions. See [BuildFest decisions](BUILDFEST.md). Artwork titles and credits may simply identify the work or contributor; explain a material or conceptual detail when that adds meaning.
- For a student gallery card, lead with the human benefit or what the project lets a person do. Keep a concrete detail if it explains the benefit. Leave the walkthrough for the project pop-up. See [BuildFest project gallery](BUILDFEST.md#project-gallery).
- For each meaningful owner revision, examine the exact wording removed, added or substituted, as well as the surrounding content. Retain a small selection of real before/after pairs with the role, evidence, inferred or explicit reason, and scope. Consolidate repeated tendencies instead of accumulating bans on individual words or rigid rules. Do not rewrite existing approved text merely to conform to a learned tendency.

**Cicada Art — map caption** ([first complete draft](https://github.com/enaz333/zane-websites/blob/4a4d729588359ce815b5d13478029ca0a03fa7cf/sites/personal/src/portfolio/projects/cicadas/content/editorial.html), [revised source](https://github.com/enaz333/zane-websites/blob/c2c97febb24c7aa84d977cb3710154213ea2265b/sites/personal/src/portfolio/projects/cicadas/content/editorial.html), what3words detail figure).

Before: “Three words. One collection location.”

After: “Each what3words address marks a single tree.”

Observed change: the revised caption replaces a punchy but ambiguous two-fragment line with a plain sentence naming the system and the unit it identifies. The project decision record confirms the goal of showing location granularity. Transferable preference: when a caption explains how a system works, prioritize the specific relationship over a slogan. This does not prohibit fragments or playful phrasing in other roles.

**Cicada Art captions.** “Coffee gave the burlap its color.” became “Used coffee ground from local cafes gave the burlap its color.” The added detail identifies the source of the dye. “Give visitors a way back to the source.” became “A map graphic that became a part of the gallery show”. The second caption names the object and tells readers where it appeared. When a caption sits beside an artifact, look for the material, provenance or use that the reader cannot see. Keep short action words such as “Label,” “Digitize,” and “Map” where the neighboring evidence supplies the detail. [Published Studio edits](https://github.com/enaz333/zane-websites/pull/101)

The BuildFest card changed “Program designer & facilitator” to “Founder & Lead Facilitator” through its displayed Role metadata. Keep the specific, owner-supplied contribution credit for that project. The capitalization belongs to that credit. The [BuildFest decision record](BUILDFEST.md) also documents the shift from an aspirational opening to a specific invitation and the separate jobs of a disclosure title and subtitle. [Studio PR #81](https://github.com/enaz333/zane-websites/pull/81)

## Public examples and early observations

**Cool Strangers Club.** In [Studio PR #161](https://github.com/enaz333/zane-websites/pull/161), “I started this project because it’s really hard to make new friends as a young adult.” became “A fun way for me to make new friends”. The subtitle leads with the personal payoff and leaves the steps to the story. The closing link gained “Learn more at” before the domain. [Studio PR #166](https://github.com/enaz333/zane-websites/pull/166) added a period to “A fun way for me to make new friends.” Keep that punctuation on this card.

**Photography — personal meaning over catalog description** ([before](https://github.com/enaz333/zane-websites/blob/c050fad3d5599233ff26640cc2abd4ebb36eeb04/sites/personal/src/portfolio/projects/photography/project.json), [after](https://github.com/enaz333/zane-websites/blob/1da0e0b22ebd3c17428be13c57eb80654ad2c52d/sites/personal/src/portfolio/projects/photography/project.json), `description`).

Before: “A selection of photographs by Zane Giordano.”

After: “I love how having a camera in my hand changes the way I walk through the world. I’m more observant of the world around me and more willing to climb that rock, strike up a conversation, or take the unfamiliar street.”

This is a real source comparison, not a claim that the earlier wording was the original AI draft. For the [Photography card](../../sites/personal/src/portfolio/projects/photography/project.json), Zane wants the observation and its examples to read as one reflection. Keep the paragraph break inside one unlabeled Additional text field and leave the subtitle empty. The current project also uses “Documentation is my love language.” and “Photographs age like wine.” as memorable, personal highlight headings. Use the principle of a distinctive point of view, not these phrases as a formula.

**Homepage — micro-level Studio revision** ([PR #56](https://github.com/enaz333/zane-websites/pull/56), `opening.json`, philosophy Repeat step).

Before: “Appreciate the impact you had and celebrate the people who helped you.”

After: “Own the impact you had. Celebrate the people who helped you.”

Tentative lesson: decisive verbs and short independent sentences can make a personal principle more immediate; don't mandate choppy prose. The same PR calls the four words a “family mantra” and changes “move through the world” to “walk through the world today.” Observe the more natural, personally grounded phrasing; don't globally ban the former words.

**Latest source refinements:** [PR #68](https://github.com/enaz333/zane-websites/pull/68) names the project “Cicada Art” and connects the 100,000-shell collection with data storytelling in its subtitle. [PR #65](https://github.com/enaz333/zane-websites/pull/65) puts the audience entering the story before its consequence; [PR #67](https://github.com/enaz333/zane-websites/pull/67) gives “Ask good questions.” its own sentence. These support clear subjects and direct verbs; they do not establish a fixed sentence length. Photography [PR #61](https://github.com/enaz333/zane-websites/pull/61) shortened the subtitle and moved the personal detail into additional card text, while promoting three images in the gallery. Treat those placement and image choices as local curation. Awards reordered in #66 are content hierarchy, not a broad visual preference.

**Homepage micro-edit:** [PR #74](https://github.com/enaz333/zane-websites/pull/74) added “A” before the professional description and deliberate line breaks after “Producer” and “organizations”. Treat these as local voice/line-composition choices, not mandatory grammar or line lengths.

See the [Cicada Art decision record](CICADAS.md) for the owner-confirmed major choices and detailed refinements, with source evidence and project scope.

BuildFest’s published Studio edit changed “Our design approach” to “The design workshop” and its subtitle to “The "Math Problem" approach to ideation”. For this chapter the heading names the session and the subtitle names the method. The other three story chapters hide their subtitles. [Published revision](https://github.com/enaz333/zane-websites/commit/1ad9b9d)

In BuildFest, “Two kinds of mentorship.” became “Two kinds of mentorship for more accessible, impactful innovation.” The separate takeaway disappeared. In Roses of the Rubble, “Participatory Theater” became “The Storytelling Power of Participatory Theater”. Both headings give readers a reason to explore the section. When a heading carries the point, check whether the closing line still adds anything. [Studio PR #155](https://github.com/enaz333/zane-websites/pull/155) · [Studio PR #151](https://github.com/enaz333/zane-websites/pull/151)

### Voice in a personal reflection

Let Zane be candid about an idea he doubted and a decision he pushed for. Name who took which action. In the ARRR.duino reflection, “I brought us back to the brief” gives him responsibility for intervening. “our collective commitment” gives the team credit for following through. A modest voice can make a strong claim. Preserve words such as “impactful” when the owner explains the criterion and applies it to a real choice. Automatic synonym swaps can erase deliberate emphasis.

Spoken feedback often contains both a proposed sentence and an explanation of why it matters. Remove the false starts, keep the reasoning, and preserve the strength of the conclusion. Read for rhythm: a short intervention after a long setup, a frank question answered by the next sentence, or a final concrete action after an abstract claim. In short copy, carry only the meaningful distinction: “3. Build” became “3. Build in real life.” [Exact examples and scope](ARRRDUINO.md)

For Roses of the Rubble, the owner selected a previously reviewed portfolio piece as the copy backbone. Preserve its section wording and closing reflection when adapting it to the web. Use the extra room for a specific contribution or documentary photo. For this class production, keep the opening inside the story world. Credit the class and the production lead in the process chapter. Pair the finished bar with the drawing and its surrounding materials list, so the reader can recognize the working document and see how the team used it.

In Studio PR #106, ARRR.duino’s “1. Learn” became “1. Learn the basics”, and “how we could use the tech to meet their actual needs” became “how we could use the tech to meet their real needs.” Keep walkthrough labels specific enough to orient a newcomer, and favor everyday words in a first-person reflection.

In Cicada Art, “Our collection process, on film.” became “Video shot and edited by me.” and “Diego with Populous.” became “Diego making sure Populous had the perfect lighting on it.” When the artifact already shows the subject, the caption can identify who made it or what the person pictured was doing. [Studio PR #114](https://github.com/enaz333/zane-websites/pull/114)

In Neighbors of the Past, “Find your historic neighbor” became “Meet your "historic neighbor"”, and “Ask him a question” became “Get to know him”. The labels name the human encounter and leave the literal interaction to the screenshots and supporting copy. Treat the numerals in “7th and 8th grade students” as the owner’s wording for this prompt, not a portfolio-wide number style. [Studio PR #116](https://github.com/enaz333/zane-websites/pull/116)

In TEDx, “On the red dot at TEDxUTAustin.” became “Me on the red dot at TEDxUTAustin”. The added “Me” identifies the person in the wide shot and gives the caption a first-person voice. In “The *true* role of a creative director...”, the italic and pause set up the distinction the next paragraphs make between producing assets and helping the team decide what to say. Keep that emphasis with the section it introduces. [Studio PR #129](https://github.com/enaz333/zane-websites/pull/129)

In the TEDx stage chapter, “I led a team of students in building a giant X.” became “My team built a giant X.” Zane moved the team into the subject of the sentence while keeping the materials and lighting details. In the graphic design chapter, “Unmute · 2021 event identity” became “Unmute · 2021 event identity based around our experience with the Covid-19 Pandemic”. The longer caption gives readers the context behind the mark.

In Neighbors of the Past, “Get to know him” became “Get to know Fontaine” and “Complete his mission” became “Complete Fontaine's mission”. Keep the invitation, and name the person when a reader could enter the walkthrough midway. The BuildFest subtitle gained “university students” after “teaching”, naming who the series serves. Use a name or audience when it helps the reader orient themselves. [Studio PR #143](https://github.com/enaz333/zane-websites/pull/143) · [Studio PR #140](https://github.com/enaz333/zane-websites/pull/140)
