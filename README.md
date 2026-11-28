# Reversi

A single-player Reversi (Othello) game against the computer. It runs in any modern browser, including Safari on iPhone, iPad and Mac. There is nothing to build or install.

## Play

- You are Black by default and move first. Tap a square with an amber dot to place a disc.
- Choose Black or White, and Easy, Medium or Hard, under the board. Choosing a side starts a new game.
- Undo move takes back your last move and the computer's reply.
- Your won/lost/drawn record is kept in the browser on that device.

## Put it on GitHub Pages

1. Create a new repository on GitHub (for example `Reversi`).
2. Upload `index.html`, `style.css`, `engine.js`, `game.js` and `README.md` to the top level of the repository.
3. Go to Settings, then Pages. Under "Build and deployment" choose "Deploy from a branch", pick `main` and `/ (root)`, and save.
4. After a minute or two the game is live at `https://YOUR-USERNAME.github.io/REPOSITORY-NAME/`.

## Files

- `index.html` the page
- `style.css` the look
- `engine.js` the rules and the computer player
- `game.js` the board, turns, undo and settings
