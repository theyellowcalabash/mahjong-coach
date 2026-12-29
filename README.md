# Mahjong coach

A web app that teaches Chinese mahjong under the national standard rules (国标麻将) and lets you practise against three bots with a coach. It runs in the browser on a phone or computer, with no account and no server. Everything is in one file: [`docs/index.html`](docs/index.html).

## What it does

- **Learn**: five levels and an optional one. The basic game, 七对, 十三幺, 九莲宝灯 (1112345678999), 十三不靠 (全不靠), then scoring and betting with play chips. Each lesson has an 8-question drill drawn from a pool, so a new attempt brings different questions.
- **Play**: one hand at a time. **Hint** gives a nudge without the answer; **Best move** names the play, says why, and compares the alternatives. Practice deals put a special hand within reach.
- **Practice**: sessions of 1 to 16 hands without help. The report gives the share of good choices, what each kind of mistake cost, results by stage of the hand, your costliest choices replayed with the better play, and how the coach did on the same deals. It opens after the five main levels, or straight away if you say you know the rules.
- **Reference**: every scoring pattern, term and tile.
- **Tile themes**: Classic, Brush, Book print, Poster, Felt pen and Bold, each with characters from a different font and dots, bamboo and flowers to match. Choose one under **Options**.
- **Language**: 中文, English with pinyin terms, or English with English terms. Switch at any time; tap a term to see all three.

## Put it on the web

In the repository, open **Settings → Pages**, choose **Deploy from a branch**, then branch `main` and folder `/docs`. The site address is then `https://<owner>.github.io/<repository>/`. On a free GitHub plan the repository has to be public.

You can also download `docs/index.html` and open it directly.

## Work on it

Needs Node 22.18 or newer.

```bash
npm install
npm test            # rules, bots, coach, feedback, lessons and question pools
npm run typecheck
npm run build       # writes docs/index.html and dist/artifact.html
```

| Folder | Contents |
| --- | --- |
| `src/engine` | Tiles, winning shapes, all scoring patterns, the four-player game |
| `src/ai` | Bots, the coach, explanations and the session review |
| `src/content` | Lessons, question pools, glossary and pattern names in each language |
| `src/ui` | Screens and styles (Preact) |
| `assets` | Tile drawings and character outlines |
| `scripts` | Build, tile outlines, simulations used to tune the bots, and the scoring cross-check |

## Rules and accuracy

Where rule sets differ, the app follows the Chinese national standard: 8 番 minimum, 81 patterns, flowers counted after the win, each loser paying 8 plus the value of the hand from the discarder or, on a self-draw, from everyone. 明暗杠, which the standard leaves open, counts as 5. Until the scoring level, any complete hand wins.

Scoring is checked against [PyMahjongGB](https://github.com/ailab-pku/MahjongGB), an independent calculator. The only known difference is deliberate: PyMahjongGB adds 三同刻 to 清幺九, which the standard rules out.

The coach is a strong estimate, not a proven optimum. It counts the tiles it cannot see, projects the chance to win (or expected chips under the 8 番 rule), and allows for the risk of each discard, measured from simulated games. It never looks at hidden tiles.

## Credits

The classic suit, wind, 中 and 發 faces come from [FluffyStuff/riichi-mahjong-tiles](https://github.com/FluffyStuff/riichi-mahjong-tiles) (public domain). All other tile drawings were made for this project.

The characters in the other themes are outlines taken from these fonts, all under the [SIL Open Font License 1.1](https://openfontlicense.org), by way of [google/fonts](https://github.com/google/fonts). `scripts/glyphs.py` makes `assets/glyphs.json` from them; the licence text is in [`assets/OFL.txt`](assets/OFL.txt).

| Theme | Font | Copyright |
| --- | --- | --- |
| Classic (flowers) | LXGW WenKai TC | 2024 The LXGW WenKai Project Authors |
| Brush (simplified characters) | Ma Shan Zheng | 2018 The Ma Shan Zheng Project Authors |
| Book print | Noto Serif TC | 2012 Google Inc. |
| Poster | ZCOOL QingKe HuangYou | 2018 The ZCOOL QingKe HuangYou Project Authors |
| Felt pen | Hachi Maru Pop | 2020 The Hachi Maru Pop Project Authors |
| Bold | Noto Sans TC | 2014-2021 Adobe |
