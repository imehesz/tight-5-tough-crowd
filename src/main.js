import Phaser from 'phaser';
import BootScene from './scenes/BootScene.js';
import MenuScene from './scenes/MenuScene.js';
import SettingsScene from './scenes/SettingsScene.js';
import AboutScene from './scenes/AboutScene.js';
import MatchLoadScene from './scenes/MatchLoadScene.js';
import VenueScene from './scenes/VenueScene.js';
import GameScene from './scenes/GameScene.js';
import GameOverScene from './scenes/GameOverScene.js';
import { W, H, COLORS } from './ui/theme.js';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: W,
  height: H,
  backgroundColor: COLORS.bg,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  input: { activePointers: 2 },
  render: { pixelArt: false, antialias: true, roundPixels: true },
  scene: [BootScene, MenuScene, SettingsScene, AboutScene,
          MatchLoadScene, VenueScene, GameScene, GameOverScene],
});

// Dev-only handle so the smoke test can inspect live scene state.
if (import.meta.env.DEV) window.__game = game;
