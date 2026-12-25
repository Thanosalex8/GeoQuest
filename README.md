# GeoQuest

Παιχνίδι γεωγραφίας στον browser, στα ελληνικά και στα αγγλικά. / A geography game for the browser, in Greek and English.

**Παίξε / Play: https://thanosalex8.github.io/GeoQuest/**

- Βρες χώρες στον χάρτη, μάντεψε χώρες, πρωτεύουσες και σημαίες, ή εξασκήσου σε μία χώρα
- Όλος ο κόσμος ή μία ήπειρος, τρία επίπεδα δυσκολίας, βοήθειες, προσπάθειες, χρονόμετρο, ζωές
- Ένας ή δύο παίκτες με τη σειρά, καλύτερο σκορ, μετάλλια, μουσική και εννέα σχέδια

## How it is built

Plain HTML, CSS and JavaScript with no build step: open `index.html` or serve the folder.

| Path | What it holds |
| --- | --- |
| `js/game.js` | Menu, rounds, scoring, results |
| `js/map.js` | Drawing, pan, zoom and tapping on the map |
| `js/audio.js` | Synthesised sounds and music |
| `js/text.js` | All interface text in both languages, theme names and tunes |
| `css/themes.css` | One block of colours per theme |
| `data/facts.js` | One fact per country |
| `data/geo.js` | Generated map shapes and country facts |
| `tools/` | Regenerates `data/geo.js`, flags and fonts: `cd tools && npm install && npm run build` |

## Publishing

GitHub Pages serves the `gh-pages` branch, which mirrors `main`. Push a change to both: `git push origin HEAD:main HEAD:gh-pages`.

## Which countries

The game asks about 195: the 193 UN members plus Vatican City and Palestine. Borders follow UN recognition. Other territories are drawn in a neutral colour and never asked. The game does not ask for the capitals of Israel and Palestine, whose status is disputed.

## Credits

Map: [Natural Earth](https://www.naturalearthdata.com/) through [world-atlas](https://github.com/topojson/world-atlas). Flags: [flag-icons](https://github.com/lipis/flag-icons) (MIT). Country data: [mledoze/countries](https://github.com/mledoze/countries) (ODbL) and [Unicode CLDR](https://cldr.unicode.org/). Fonts: Commissioner, Comfortaa, Dela Gothic One, Mynerve, Press Start 2P and Tektur (SIL Open Font License), from [Fontsource](https://fontsource.org/).
