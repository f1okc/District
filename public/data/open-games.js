/* The web games and puzzles District offers. Every one is free software, public domain or Creative Commons.
   Before adding a game, check its own project for a license that covers the art and music as well as the code.

   OPEN_GAMES rows: [name, address, kind, maker, license, project page]. Each opens from its maker's own site; nothing
   of theirs is copied into District except a small cover picture in data/covers/ (named after the game). */
const OPEN_GAMES = [
  ['Space Huggers', 'https://killedbyapixel.github.io/SpaceHuggers/', 'action', 'Frank Force', 'GPL 3', 'https://github.com/KilledByAPixel/SpaceHuggers'],
  ['Underrun', 'https://phoboslab.org/underrun/', 'action', 'Dominic Szablewski', 'MIT', 'https://github.com/phoboslab/underrun'],
  ['HexGL', 'https://hexgl.bkcore.com/play/', 'racing', 'Thibaut Despoulain', 'MIT', 'https://github.com/BKcore/HexGL'],
  ['A Dark Room', 'https://doublespeakgames.github.io/adarkroom/', 'rpg', 'Doublespeak Games', 'MPL 2.0', 'https://github.com/doublespeakgames/adarkroom'],
  ['Gridland', 'https://gridland.doublespeakgames.com/', 'puzzle', 'Doublespeak Games', 'MPL 2.0', 'https://github.com/doublespeakgames/gridland'],
  ['Particle Clicker', 'https://particle-clicker.github.io/particle-clicker/', 'strategy', 'CERN Webfest team', 'MIT', 'https://github.com/particle-clicker/particle-clicker'],
  ['Tower Building', 'https://iamkun.github.io/tower_game/', 'action', 'BMQB', 'MIT', 'https://github.com/iamkun/tower_game'],
  ['Astray', 'https://wwwtyro.github.io/Astray/', 'puzzle', 'wwwtyro', 'Public domain', 'https://github.com/wwwtyro/Astray'],
  ['BreakLock', 'https://maxwellito.github.io/breaklock/', 'puzzle', 'maxwellito', 'MIT', 'https://github.com/maxwellito/breaklock'],
  ['Cube Composer', 'https://david-peter.de/cube-composer/', 'puzzle', 'David Peter', 'MIT', 'https://github.com/sharkdp/cube-composer'],
  ['Elevator Saga', 'https://play.elevatorsaga.com/', 'strategy', 'Magnus Wolffelt', 'MIT', 'https://github.com/magwo/elevatorsaga'],
  ['The Evolution of Trust', 'https://ncase.me/trust/', 'strategy', 'Nicky Case', 'CC0', 'https://github.com/ncase/trust']
];

/* Simon Tatham's Portable Puzzle Collection (MIT). These run from this server: public/puzzles/ holds the web version
   built from the official source (see public/puzzles/LICENCE.txt). Rows: [name, file name] */
const PUZZLE_GAMES = [
  ['Solo (Sudoku)', 'solo'], ['Mines', 'mines'], ['Net', 'net'], ['Untangle', 'untangle'], ['Flood', 'flood'], ['Guess', 'guess'],
  ['Fifteen', 'fifteen'], ['Same Game', 'samegame']
];
