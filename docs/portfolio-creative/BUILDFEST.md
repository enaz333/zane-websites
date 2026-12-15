# Social Impact BuildFest decisions

The seven-round review refined the expanded story. The [starting BuildFest source](https://github.com/enaz333/zane-websites/blob/b471aa9baab4c629ca3c7d1a54bbd03a9bfecc25/sites/personal/src/portfolio/projects/social-impact-buildfest/content/editorial.html) and [integrated editorial source](../../sites/personal/src/portfolio/projects/social-impact-buildfest/content/editorial.html) show the change. Revision 07 is an owner-reviewed starting point for local review.

## Owner direction

- Lead with the founding realization and the decision to drop the word “hackathon.” Set the 50+ majors figure and examples alongside the story. Move the implications of AI into the discussion of design and presentation. One partner heading introduces the logos and years. Campus marks have accessible names.
- Separate the schedule from the argument for designing the event differently. The schedule uses three parallel day-and-photo groups. The design chapter connects the emphasis label directly to Design and Present. The mentorship comparison aligns equivalent headings, text and photos and explains how social-impact expertise improves design decisions.
- Keep the practical explanation of addressing a problem beside the distinct passage on agency. The owner restored that passage after the two were compressed. Keep the three workshop steps together. Follow a broad issue through a precise moment, an AR capability and a sticky-note pairing, then show the actual Giving Voice to History prototype.
- Show what a campus receives and who leads its first event in a single playbook diagram. The owner separated Scaling BuildFest and Project Archive so readers can go straight to student work. The campus playbook and survey responses sit together. Give Design, Build and Present enough size and weight to make the sequence easy to scan.

## Wording and scope

- **Card subtitle.** Zane moved “A hackathon for people who would never go to a hackathon.” from the opening heading to the [card](../../sites/personal/src/portfolio/projects/social-impact-buildfest/project.json). It replaces “A national event series teaching university students how to use emerging technology to make the world a better place.” The new line identifies the audience by how they feel about hackathons. The founding story explains why those people were welcome.
- **Design method.** “Our design approach” gives the chapter its scope. “How we help teams find their project idea.” gives the reader a reason to open it. The owner restored “The math problem approach” as a centered internal heading with a purpose line. See `v-design-title`, `v-design-subtitle`, and `v-math-title`.
- **Card credit.** “Program designer & facilitator” became the displayed “Founder & Lead Facilitator” in Studio. The seven rounds changed the story while the exported card stayed identical. The integrated card retains the latest main description, displayed role and highlights, plus the two earlier local gallery additions. [Studio PR #81](https://github.com/enaz333/zane-websites/pull/81)

The paired portrait videos, centered transitions, note colors, bracket and grid proportions belong to BuildFest. The compact schedule suggests a broader preference for visual alignment when items do the same job. One selection supports that observation. The reused laptop photo documents collaboration between participants. The public Maryland account identifies Johns Hopkins as a co-presenter, which is why the partner heading describes a series with university partners. [UMD event record](https://arts.umd.edu/social-impact-buildfest-2026-umd)

## Production refinement after PR #94

Owner-directed changes, based on [the integrated source](https://github.com/enaz333/zane-websites/blob/d57b51ae376f8c508db2a3ab942b7c7beec05824/sites/personal/src/portfolio/projects/social-impact-buildfest/content/editorial.html):

- Center the heading over the two-column mentorship comparison, not its body text. Enlarge the three workshop step labels so the sequence reads as a hierarchy. Local values and selectors belong in project CSS.
- The owner found the single portrait addressing-problems video too small relative to the two supporting passages. Remove that clip’s visible caption and transcript disclosure and use the freed space for a larger video. Retain native controls, captioned footage, descriptive accessibility information and the existing transcript as an accessible description. Do not apply this to the paired videos or all portfolio video captions.
- Mark only the general-problem sticky note with a translucent red X, retaining its explicit bad-example label and legibility. The overlay communicates the intended comparison without erasing the evidence. No red mark belongs on the good example or the equation.
- The opening statistic no longer needs the extra sentence “Many of whom have never written a line of code.” Keep the statistic and disciplinary examples, and keep the separate technical mentorship explanation.
- **Step 1 copy** (`v-problem-step-copy`): “I encourage students to find moments of emotion” becomes “I encourage students to find a moment in time when the problem manifests”; the emotions become a useful way to identify and understand that moment rather than the definition of the task. The owner asked for “What are people experiencing? What are they feeling?” Keep the concrete examples and practical invitation to generate many moments. This is a specific semantic correction, not a ban on emotion-led writing.
