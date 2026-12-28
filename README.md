# Votran

**SAT vocab you can play with.** Votran is a free practice site for Digital SAT vocabulary. You learn 498 words the way the test uses them: inside a sentence.

**Try it: [votran.vercel.app](https://votran.vercel.app)** (no sign-up)

![The Votran start screen, with word tiles you can pick up and throw](docs/home.png)

## How it works

1. **Meet a word in a sentence.** Every word has its own example sentence.
2. **Miss it, and it comes back.** Missed words are marked weak and turn up again in your next sets.
3. **Get it right twice in a row,** and it counts as known.

![A question: drag the right word into the gap](docs/round.png)

## Four games

| Game | What you do |
|---|---|
| Swipe | Flip a card, then throw it right if you knew it, left if you didn't |
| Fill | Drop the right word into the gap in the sentence |
| Match | Drag each word onto its meaning until the board is clear |
| Build | Read the meaning and spell the word from loose letters |

You can also search all 498 words, or practise only the High-voltage ones.

## Made for a laptop or a phone

Every drag also works with a tap or a key, and animations calm down if your device asks for reduced motion.

<img src="docs/phone.png" alt="Votran on a phone" width="260">

## Under the hood

- Plain HTML, CSS and JavaScript, with no framework and no build step.
- The loose tiles run on a small physics loop written for this site.
- Progress is saved in your own browser. There are no accounts and no cookies.
- Page visits are counted with Vercel Web Analytics.

| Path | What it holds |
|---|---|
| `index.html` | The page |
| `assets/` | Code, styles, fonts and icons |
| `data/vocab.json` | The words, meanings and sentences |
| `design.md` | The design rules the site follows |

## Run it on your computer

You need Python. In this folder, run:

```
python -m http.server 5317
```

Then open http://localhost:5317.

## Credits

Type is [IBM Plex](https://github.com/IBM/plex) (SIL Open Font License). Icons are [Lucide](https://lucide.dev) (ISC License). Both licences are included in `assets/`.
