# Votran design system: "Tiles"

Read this file before any UI work. If something you need isn't covered here, add it to this file first. Don't improvise.

---

## Brand & thesis

**Votran** is a free practice site for Digital SAT vocabulary.

**Thesis:** Read the sentence. Place the word.

**Approach:** you learn a word by handling it. Every word is a physical tile that can be flipped, thrown, dropped into a sentence, paired or built from letters. Words are always met in a sentence, the way the Digital SAT tests them.

**Personality:** tactile, quick, clear. Things move when you touch them and keep still when you don't. Encouragement is factual, never cheerleading.

## Audience & the one job

- High school students preparing for the Digital SAT.
- **Desk, laptop:** hands on the keyboard. **On the go, phone:** thumb only, 60 seconds.
- **The one job:** a new student understands what Votran is at a glance and is answering a real question one click later. No sign-up, no set-up questions.

## Palette

All colors are OKLCH. These are the only approved colors. No gradients.

| Token | Value | Role |
|---|---|---|
| `--bg` | `oklch(97.2% 0.008 85)` | Page: warm cream canvas |
| `--surface` | `oklch(100% 0 0)` | Tiles, cards, inputs |
| `--ink` | `oklch(22% 0.045 265)` | Primary text |
| `--muted` | `oklch(47% 0.03 262)` | Secondary text |
| `--navy` / `--navy-soft` | `oklch(28% 0.075 262)` / `oklch(36% 0.085 262)` | Header band and home hero / hover on it |
| `--on-navy` / `--on-navy-muted` | white / `oklch(84% 0.03 262)` | Text on navy |
| `--accent` / `--accent-strong` | `oklch(52% 0.2 264)` / `oklch(42% 0.18 264)` | Primary action, the target word's underline / its bottom edge and hover |
| `--correct` | `oklch(48% 0.12 155)` | Right, "Knew it", Known |
| `--incorrect` | `oklch(52% 0.19 25)` | Wrong, "Missed it", Weak |
| `--hot` | `oklch(86% 0.14 88)` | High-voltage words; the highlight and focus ring on navy |
| `--focus-ring` | `oklch(52% 0.2 264)` | 2px outline, 2px offset |

**Mode colours.** Each way to practise owns one hue. It marks that mode's tab, launcher and picked-up tiles.

| Mode | Token | Value |
|---|---|---|
| Swipe | `--m-swipe` | `oklch(48% 0.09 205)` teal |
| Fill | `--m-fill` | `oklch(52% 0.2 264)` cobalt |
| Match | `--m-match` | `oklch(48% 0.16 315)` plum |
| Build | `--m-build` | `oklch(52% 0.14 50)` burnt orange |

**Derived in CSS** with `color-mix(in oklch, <token> N%, white)`: tints (10%), lines (40%). Also `--line` (ink at 10%) and `--line-strong` (ink at 28%).

**Rules**
- Colour means something: cobalt = do this; a mode colour = that mode; green/red = right/wrong (always with an icon and words); yellow = High-voltage.
- All text is at least 4.5:1. `muted` never sits on a tint.

## Type

- **Display:** IBM Plex Sans Condensed 600/700: words, headings, buttons, tiles.
- **Body:** IBM Plex Sans 400/500: sentences, meanings, UI copy.
- **Utility:** IBM Plex Mono 500: keycaps and fixed-width counters only.
- **Files:** the fonts are in `assets/fonts/` and load from there. Never link to an outside font site: the page must open even when other sites are slow or blocked.
- **Scale:** `0.75 / 0.875 / 1 / 1.125 / 1.375 / 1.75 / 2.25 / 3 / 3.75` rem as `--t-xs` to `--t-4xl`. `--t-4xl` is only for the start screen headline.
- The word on a swipe card is `--t-3xl` (`--t-2xl` on mobile). Sentences in play are `--t-lg` (`--t-md` on mobile), max 60ch.
- Sentence case everywhere. No all-caps labels, no eyebrows, no coloured single words in headings.

## Layout

- **Spacing:** `4, 8, 12, 16, 24, 32, 48, 64, 96` as `--s-1` to `--s-9`.
- **Radius:** one token, `--radius: 6px`.
- **Widths:** page 1040px, play area 720px.
- **Mobile (under 900px):** one column, 16px side padding, every control at least 44px tall, keycaps hidden.
- Nothing in play may jump: the feedback area keeps its height whether it's empty or full.
- **Elevation:** `--shadow-1` on resting cards, `--shadow-2` on a tile or card that is being held.

## Signature: the tile

A tile is a word, letter or meaning you can pick up.
- White, 1px `--line-strong` border, and a solid 3px bottom **edge** (`box-shadow: 0 3px 0`), the same shape language as the keycaps.
- **Press:** it moves down onto its edge (3px, 80ms).
- **Hold and drag:** it follows the pointer 1:1, tilts 2°, takes `--shadow-2` and the mode colour. The place it can land lights up when the tile is over it.
- **Let go:** over a valid place, it lands there. Anywhere else, it springs back.
- **Tap or key:** does the same thing without dragging. Dragging is never the only way.
- States: resting, held, right (green tint, check), wrong (red tint, cross, no edge), used (dashed outline where it was).

## Motion

State changes first; motion only shows what just changed. Nothing waits for an animation, so fast typing is never slowed down.

| Event | Motion | Time |
|---|---|---|
| Hover | Colour | 120ms |
| Press | Sinks onto the edge | 80ms |
| Tile lands in a slot, or a word is opened on the start screen | Travels from where it was | 240ms ease-out |
| Tile springs back | Small overshoot, once | 320ms |
| Card flips | Turns on its vertical axis | 320ms |
| Card is thrown | Leaves in the direction of the throw; the next one rises | 280ms |
| Loose tiles are dealt (start screen, quick round) | Slide in from below and settle | under 500ms, can be grabbed mid-way |
| Loose tile is flung | Keeps its speed, slows down, bounces off edges and other tiles | until it stops, usually under 1s |
| Loose tiles are crowded or squeezed | Ease to where they fit, then stay still. Never shake: a tile nobody is holding must not go back and forth | under 500ms |
| Count changes | Pulses once, green or red | 300ms |

- Springs are only for objects the student was holding. No bounce anywhere else.
- `prefers-reduced-motion: reduce`: everything above becomes instant. Dragging still works.
- Never: shakes, confetti, XP, streaks, mascots, page-load sequences (dealing the tiles is the one exception), idle loops, scroll reveals, parallax. Nothing moves by itself once the tiles have settled.

## Sound

Off by default, with a speaker button in the header. Short synthesised ticks for pick up, right and wrong. "Hear it" reads a word aloud with the browser's own voice and is separate from this setting.

## Icons

Lucide only (`lucide@0.460.0`, stroke 1.75, 16px inline), loaded from `assets/vendor/`, never from an outside site. No emoji or hand-drawn SVG.

## Screens

**Header band** (navy): wordmark; tabs Swipe, Fill, Match, Build, Words (the current one is underlined in `--hot`); a live "12 / 498 known" count that links to Words; the sound button. On mobile the tabs are a second row that fits without scrolling.

**Start screen (home)**
A real front door. In five seconds a new student must know what this is, why it helps and what to press. Never open on a bare question.
1. **Hero** (navy, about one screen, with the next section peeking in). Left: the headline "SAT vocab you can play with", one or two sentences of benefit, one primary button ("Start with 5 words"), one quiet secondary ("Pick a game"), and "Free. No sign-up." Right: six loose word tiles that can be thrown around; tapping one shows its meaning. On mobile the tiles sit under the buttons.
2. **All words** (the heading shows the live count)**:** a small, live version of the Words page. Tap a tile and its meaning and sentence open right there; the word travels from the tile to its place. One word is already open, so the idea explains itself. Search (`/`) filters all the words while you type, "Shuffle" deals different ones, and returning students can filter by New, Weak and Known. "See all words" opens the Words page with the same search and filter. The tile rows and the open word keep a fixed height, so nothing below them moves.
3. **Pick a game:** four solid blocks in the mode colours, each with a small picture of the game that plays on hover or focus.
4. **How a word sticks** (first visit only): three steps, shown with the same tile in its new, weak and known states. Then the start button again.

5. **Questions** (first visit only): four short questions that open one at a time, closed at first so the page stays light. Plain facts only: what Votran is and that it's free, where the words come from, phones, and saved progress.

The header stays in view while the start screen scrolls, so Words is always reachable (not on mobile once the tabs take a second row).

*First visit:* the header holds only the name and Words. *Returning students* get "Welcome back", a bar of known and weak words, "Keep going", and a button for their weak words if they have any; the tiles are words from their own list; the full tabs are in the header.

**Quick round** (`#/start`, what the start button opens)
Five words on navy, one at a time, nothing else on screen except five pips and "Exit".
- The sentence in Display 600 at `--t-3xl` (`--t-xl` on mobile; one step smaller over 80 characters) with a hole in it, and one line under it: "Tap or drag in the word that means *to prove wrong*."
- Three loose tiles. Hovering, focusing or holding one over the hole shows the word in the sentence. Right: it lands. Wrong: it comes back red with its own meaning on it.
- Ends on the score, the five words as tiles, "5 more words", and the four games.

**Practice set** (all four modes)
- **Word picker** above the play area: Mix, New, Weak, Known (with counts), plus a "High-voltage only" switch. Every mode works with every choice. *Mix* puts a few weak words first, then new ones.
- **Pips:** one per word, filled green or red as the set goes. They replace the progress bar.
- **Swipe:** a stack of cards. Tap or `Space` flips. Throw right or `J` = knew it, left or `F` = missed it. Missing an unflipped card turns it over first, so the meaning is always seen. `H` gives a first-letters hint.
- **Fill:** a sentence with a slot, the meaning the slot needs, and four word tiles (`1`–`4`). A wrong tile says what it really means and stays out; try again until it's right.
- **Match:** five words and five meanings. Drag one onto the other, or tap both (`1`–`5`, then `A`–`E`).
- **Build:** the meaning, the sentence and scrambled letter tiles. Type or tap. A full row is checked at once: right letters lock, the others go back. `?` places the next letter; the first hint is free.
- **Results:** the words as tiles, coloured; tapping one shows its meaning. Then "Next set", or play the missed words in any mode.

**Words:** search (`/`), status filter, High-voltage switch, and every word as a small tile. Picking one opens its panel: meaning, sentence, history, "Hear it", and "Mark as known" / "Mark as weak". "Practise these" runs whatever is showing in any mode.

## Learning rules

- Only the first try counts. Right first time = knew it; anything else = missed it.
- A missed word becomes **Weak** and leaves after two right answers in a row, in any mode.
- Words with close meanings (`data/similar.json`) never compete in the same question or board.
- "a" or "an" before a blank shows as "a(n)", so grammar never gives the answer away.
- Labels: **High-voltage** (reported from past sittings) and **Core**. Never an exam-board name or test date.
- Progress is saved in localStorage under `votran:v1`.

## Being found (search engines, tab, shared links)

- **Page title:** "Votran: free Digital SAT vocabulary practice". Always name and subject together, because "Votran" alone is also a bus service in Florida.
- **Tab icon:** `assets/icon.png`, 192px square: the wordmark's V (Condensed 700, white) on `--navy`. It is only for browser tabs, home screens and search results; the page itself uses the wordmark, never the icon.
- **Share picture:** `assets/share.png`, 1200x630, shown when the link is posted in chats and social apps. Navy, the wordmark, the home headline, the address and four loose word tiles; nothing else, and no word count, so it doesn't go out of date. Text stays readable at 300px wide. Redraw it with `node tools/share.mjs`.
- `robots.txt` and `sitemap.xml` sit next to `index.html`, because search engines only look for them there. If the web address changes, change it in both files and in the head of `index.html`.
- `google6297a380379189a3.html` proves to Google who owns the site. Keep it next to `index.html`, unchanged; without it the site can lose its verified status.
- **The first-visit start screen is also written into `index.html`**, because AI crawlers don't run code and would see an empty page. It must be the same text that `app.js` draws. After changing the start screen or the number of words, run `node tools/prerender.mjs`.
- Nothing hidden and no keyword lists: search engines get the same page as students.

## Counting visits

- Vercel counts visits without cookies. Google Analytics (`G-S9XN6LDT74`) also counts them, with cookies, so visitors get a say. It is the only thing loaded from an outside site, and only on votran.vercel.app.
- **Where the law asks for a yes first** (Europe, or when the time zone is unknown), nothing loads from Google until the student presses "Allow". The question is a small strip at the bottom of the start screen only, never over a game: one sentence and two equal buttons, "No thanks" and "Allow". No dimmed page, and the site works the same either way.
- **Everywhere else** it is on, and the foot of the start screen says so, with a button to turn it off. A browser that sends "do not sell or share" (Global Privacy Control) counts as off.
- Advertising features stay off. The choice is kept in localStorage under `votran:count`, never inside `votran:v1`.

## Copy

Sentence case, plain verbs, second person, no exclamation marks. Feedback says what's true and what to do next. No urgency, guilt or hype.

## Anti-patterns

Mascots, streaks, XP, achievement badges, confetti; gradients, glows, WebGL; walls of dictionary text; dashboards before practice; anything that can only be done by dragging.
