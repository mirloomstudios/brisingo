# Styles

Three complete looks to start from. Each one sets the colours for light and dark pages with their meaning, the font, corners, line widths and the title card.

| Style | Look |
|---|---|
| [`harbour`](harbour/visual-tokens.json) | Clear and technical: blue on cool white, Inter, small corners, a line under the title |
| [`plum`](plum/visual-tokens.json) | Friendly and round: plum on soft pink, Atkinson Hyperlegible, thick lines, a row of dots on the title |
| [`sand`](sand/visual-tokens.json) | Quiet, like a textbook: rust and blue on sand, the serif STIX Two, thin lines, a frame around the title |

```
npx brisingo style try harbour plum sand    # side by side, in one picture
npx brisingo style use plum                 # writes the tokens and the font into the project
npx brisingo style                          # draws a sample, light and dark
npx brisingo style check                    # contrast, look-alike colours, missing parts
```

![Harbour, light and dark](harbour/sample.png)

![Plum, light and dark](plum/sample.png)

![Sand, light and dark](sand/sample.png)

## Make your own

After `style use` the look belongs to your project: change any value. [Make a style](../agent/style.instructions.md) takes you, or your agent, through it step by step.

## Licence

The styles are free to use for anything, without credit ([LICENSE-TEMPLATES](../LICENSE-TEMPLATES)). The fonts of Plum and Sand keep the SIL Open Font License, which is copied along with them.
