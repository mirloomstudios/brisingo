---
description: "Use when setting up, making, changing or checking the look of the visuals: colours, dark colours, font, corners, line widths and title card. What to ask first, fixed colour roles, how to choose values, how to fix what the check finds, and when a style is done."
applyTo: "**/{{paths.tokens}}"
---

# Make a style

A style is the look of every figure, scene, simulation, video and slide deck. It lives in one file, `visual-tokens.json` (the tokens), plus a font. Both are in the work folder of the project, normally `labs/`. Follow the steps in order. Two commands judge the work: `npx brisingo style check` measures, `npx brisingo style try` shows.

Do this before any other visual work while [visual-language.project.instructions.md](project/visual-language.project.instructions.md) still has TODOs, and whenever the user asks to restyle.

## 1. Decide first

Look in the project before you ask: the website's CSS (colours, fonts, corners), the logo, a brand guide. Then ask what is still open, **once, in one form**, with your proposal as the first option for each question. The user may answer "you choose".

| Decide | Example |
|---|---|
| Subject and audience | Chemistry for ages 14 to 16 |
| Mood, in two or three words | calm, clear, a bit playful |
| Colours that are fixed already | the green of the logo, `#2f6b4a` |
| The pairs the subject needs to tell apart | acid and base, before and after |
| Kinds of things that need their own colour | none, or: metals, gases |
| Font, and its licence | the font of the website, SIL Open Font License |
| Dark pages | yes, the site has a dark theme |
| Languages, and the voice for videos | English and Dutch, a calm British voice |

Don't make up an answer to fill a gap. Write "open" and use the value of the style you start from.

## 2. Start from a complete style

```
npx brisingo style try harbour plum sand   # side by side, in one picture
npx brisingo style use sand                # copy one into the project
```

| Start from | When the look should be |
|---|---|
| `harbour` | clear and technical |
| `plum` | friendly and round |
| `sand` | quiet, like a textbook |

Always start from one of these, also for a very different look: then no part is missing. `style use` also takes the folder of a style from another project. It stops when the tokens were changed by hand; use `--force` only when the user agrees to lose that look.

Then change `style.name` and `style.about` in the tokens to those of the new style.

## 3. What is fixed and what is free

| Fixed | Free |
|---|---|
| The names of the keys, and the colours `ink`, `accent`, `warm`, `cool` and `paper` | Every value |
| The same names in `colors`, `colorsDark` and `meaning` | Extra colours, for what the subject needs |
| One meaning per colour, in every visual | What `warm`, `cool` and the extra colours mean in this subject |
| Contrast (step 4) | Mood, font, corners, line widths, title card |
| No text below 12 px in a figure | Text sizes from 12 px up; for older readers from 14 px |

## 4. Choose the colours

Choose them in this order, then run `npx brisingo style check`. Fix one colour at a time and check after each: a fix can bring a colour close to another.

1. **Pages:** `page.lightBackground` is nearly white with a hint of the mood. `page.darkBackground` is a very dark version of the same hue. Not pure white or black.
2. **`ink`:** very dark, in the hue of the page. Text, axes and structure. Give `ink` at the top of the file the same value.
3. **`accent`:** the one thing to look at, and the colour people remember. Take the brand colour if there is one. If its contrast is too low, keep the hue and make it darker.
4. **`warm` and `cool`:** a pair that means opposite things. Put them on both sides of the colour wheel, for example orange and blue. Neither may look like `accent`.
5. **Extra colours:** as few as possible. The starting styles have `green` (allowed, gained) and `rose` (forbidden, lost). Remove a colour that has no job, or give it a name and a meaning from the subject. More than seven colours is hard to remember.
6. **`paper`:** text on a filled shape. On light pages it is nearly white, like `page.lightBackground`. On dark pages the filled shapes are light, so there it is dark, like `page.darkBackground`.
7. **`colorsDark`:** the same hue for each name, lighter and a little softer. A reader must recognise the colour from the light page.
8. **`meaning`:** one line per colour, at most 64 letters. If you can't write it, the colour has no job.

A thing can be paler in real life than its contrast allows, such as a white flower. Draw its outline in the colour and give it a faint fill.

What the check asks:

| | Needed | Aim for |
|---|---|---|
| `ink` on its page | 4.5 | 10 or more |
| Every other colour on its page | 3 (lines and large shapes) | 4.5, so text can have it too |
| Any two colours | different for everyone, also with red-green colour blindness | one clearly lighter than the other |

Fix what it finds:

| The check says | Do this |
|---|---|
| has a contrast of 2.6 on the page | Same hue: darker on the light page, lighter on the dark page |
| look alike to people who see little green (or red) | Make one of the two clearly darker or lighter. Another hue alone rarely helps |
| look alike to most people | Choose another hue for the least important one |
| paper is hard to read on a filled shape | Take the page colour of that side for `paper`. If it is still too low, change the colour that is named |
| secondary text has a contrast of 3.9 | Raise `opacity.secondaryText` |
| must be in colors and in colorsDark | Add the missing name, or remove it everywhere |

Colours are there to help, not the only sign: also label things, or use another shape or dash pattern.

## 5. Choose the font

One family for everything. Skip this step to keep the font of the starting style.

1. **Licence:** it must allow the font inside files you share, because decks and site figures carry it along. Fonts under the SIL Open Font License do. If you can't find the licence, ask the user.
2. **File:** one `.woff2`, best a variable font with weights 400 to 700. Put it with its licence text in `labs/fonts/` and set `paths.font` in `labs.config.json`. For Inter, leave `paths.font` out.
3. **Name:** put the family name first in `font.family`, then a fallback: `Atkinson Hyperlegible Next, sans-serif`. No quotes.
4. **Test:** run `npx brisingo style` and look at the row "letters": the difference between `I`, `l` and `1`, and between `O` and `0`, at the real minus sign (−), and the accented letters. Is a letter of a project language not in that row? Try it in a figure. A symbol that is missing falls back to another font.

## 6. Choose the shape

`shape` in the tokens. Match it to the mood and to the website.

| Key | Values | Effect |
|---|---|---|
| `corner` | 0 to 40 | Corner radius on a frame of 1280 px: 2 is strict, 6 is technical, 18 is friendly |
| `line` | 0.5 to 2 | Line widths of scenes, videos, decks and simulations: 0.75 is fine, 1 is normal, 1.25 is bold |
| `title` | `dots`, `rule`, `frame` | The title card: a row of moving dots, a line under the title, or a frame |

Change the widths in `stroke` along with `line`: they are for figures (`main` is about 2 × `line`). After a change to `shape`, run `npx brisingo sync-assets`.

## 7. Look at it

```
npx brisingo style check    # 0 errors; read every warning
npx brisingo style          # the palette with its meanings, text sizes and lines
npx brisingo style try      # a figure, a plot, slides and a simulation
```

Open both pictures in `labs/figure/out/`. `style-sample.png` has every colour (with "Aa" on it in `paper`), text size and line; `style-try.png` shows the look in use. Slide decks and videos are always light; figures, scenes and simulations also have a dark side. Ask yourself:

- Is `accent` the first thing you see, on the light and the dark side?
- Can you read the smallest text without zooming in? Judge the sizes in the sample: the starter figures keep their own sizes (12 to 16 px), so raise those in each figure you make when your sizes are larger.
- Do the light and dark side feel like the same style?
- Do `warm` and `cool` look like a pair, and equally strong? (in the sample)
- Does it fit the website and the mood from step 1?

Fix what you see, and look again. Then **show `style-try.png` to the user** and ask what feels wrong. They decide about taste; the check decides about contrast.

## 8. Write it down

- [visual-language.project.instructions.md](project/visual-language.project.instructions.md): fill every TODO. One row per colour with its meaning, how opacity is used, the text sizes, the conventions of the subject, the languages and the content checks. Reference visuals: "none yet" until the first good one exists.
- [labs.project.instructions.md](project/labs.project.instructions.md): the languages and how finished work is published.
- **Voice:** let the user hear two or three (`npx brisingo voices --try <id>`), then `npx brisingo voices --set <id>`.

Then run `npx brisingo update`: the instructions quote some values of the tokens.

## 9. Done means

- [ ] `npx brisingo style check` gives 0 errors, and you can explain every warning that is left
- [ ] Every colour has a meaning, in the tokens and in the project file
- [ ] The licence of the font allows sharing, and its text is next to the font
- [ ] You looked at `style-sample.png` and `style-try.png`, light and dark
- [ ] The user saw `style-try.png` and agrees
- [ ] `npx brisingo doctor` reports no TODOs for the look, and no outdated files

Report what you chose and why, in a few lines, and what is still open.

## Change a style later

Figures (SVG) hold their own colours, so they don't follow by themselves. Scenes, simulations, videos and decks do.

1. Note the old palette before you change the tokens.
2. In every figure, replace each old colour by the new one **with the same name**, all in one pass, so a new value is not replaced twice. Do the same for the font family.
3. `npx brisingo check-figures` names what you missed.
4. Render the sheets of every published visual and look at them. Without `page.darkFilter`, also run `npx brisingo site-figures`.

## Use a style in another project

Put `visual-tokens.json`, the font and its licence text in one folder. In the other project: `npx brisingo style use <folder>`.
