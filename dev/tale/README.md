# tale

A **Tale** is a DNA Kind: a cast and scenes (background, layers, characters, lines, music) that become one offline page
you flip through and, on demand, a narrated video. **It is not a user story** (Jira, Azure DevOps).

The skill is `skills/tale/` (SKILL.md, scripts, a complete example with images and audio). The Kind is in the core,
`npm/dna-render/tale.mjs`. `node dev/tale/tools/check.mjs` checks the skill (run by `node dev/dna/tools/check.mjs`).

hyperframes and GSAP are not in the repository: the video installs them on demand (see the skill).
