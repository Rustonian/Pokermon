# The printed deck
Makes the test deck: 126 poker size cards from `data.js` (36 Players, 28 Activity, 52 playing, 8 Effect, 2 guides), the rule sheet and a print-at-home PDF.

    python3 tools/print-deck/build.py /tmp/print      # every card, 1644 x 2244
    python3 tools/print-deck/kit.py /tmp/print /tmp/kit

Needs node, playwright, Chrome, Pillow. Give `kit.py` a third argument, a saved `node cards.js` output from an earlier print, to also get a PDF of only the changed cards. Every line of card wording is written for paper at the top of `cards.js`; it stops if data.js changes, until the card is looked at again. The rules are in `rules.html`. Fonts: Open Font License. Icons: Fluent Emoji, MIT.
