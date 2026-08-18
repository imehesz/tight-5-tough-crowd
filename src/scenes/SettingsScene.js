import Phaser from 'phaser';
import { COLORS, W, H, FONT } from '../ui/theme.js';
import { makeBackdrop, makePageChrome } from '../ui/widgets.js';

/** Placeholder. Match tuning currently lives in public/data/config.json. */
export default class SettingsScene extends Phaser.Scene {
  constructor() { super('Settings'); }

  create() {
    makeBackdrop(this, W, H, 'board_bg', 0.28);
    makePageChrome(this, W, H, 'SETTINGS', () => this.scene.start('Menu'));

    const panel = this.add.container(W / 2, H / 2 - 20);
    panel.add(this.add.rectangle(0, 0, 720, 240, COLORS.panel, 0.9)
      .setStrokeStyle(2, COLORS.panelEdge));

    panel.add(this.add.text(0, -52, 'Nothing to tune here yet.', {
      ...FONT.title, fontSize: '26px', color: '#f4efe6',
    }).setOrigin(0.5));

    panel.add(this.add.text(0, 12,
      'Match settings live in public/data/config.json for now \u2014\n' +
      'points to win, hand size, deck size, the BOMB! timer.', {
        ...FONT.body, fontSize: '15px', color: COLORS.dim,
        align: 'center', lineSpacing: 6,
      }).setOrigin(0.5));

    panel.add(this.add.text(0, 78, 'Sound, difficulty and controls will land here.', {
      ...FONT.body, fontSize: '13px', color: '#7f7791', fontStyle: 'italic',
    }).setOrigin(0.5));
  }
}
