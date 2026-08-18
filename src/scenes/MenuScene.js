import Phaser from 'phaser';
import { COLORS, W, H, FONT } from '../ui/theme.js';
import { makeButton, makeLogo, makeBackdrop } from '../ui/widgets.js';

export default class MenuScene extends Phaser.Scene {
  constructor() { super('Menu'); }

  create() {
    makeBackdrop(this, W, H, 'board_bg', 0.34);

    const logo = makeLogo(this, W / 2, 158, 0.68);
    logo.setScale(0.92).setAlpha(0);
    this.tweens.add({ targets: logo, scale: 1, alpha: 1, duration: 420, ease: 'Back.easeOut' });

    this.add.text(W / 2, 292, 'Book five comedians before The House does.', {
      ...FONT.body, fontSize: '17px', color: '#cdc3dd', fontStyle: 'italic',
    }).setOrigin(0.5);

    const items = [
      ['PLAY',     () => this.scene.start('MatchLoad')],
      ['SETTINGS', () => this.scene.start('Settings')],
      ['ABOUT',    () => this.scene.start('About')],
    ];

    items.forEach(([label, onClick], i) => {
      const btn = makeButton(this, W / 2, 376 + i * 88, label, onClick, { width: 320, height: 70 });
      btn.setAlpha(0);
      this.tweens.add({ targets: btn, alpha: 1, duration: 260, delay: 160 + i * 90 });
    });

    const version = (this.cache.text.get('version') || '').trim() || '0.1.dev';
    this.add.text(W / 2, H - 26, `A Tight 5 Game - v.${version}`, {
      ...FONT.body, fontSize: '12px', color: COLORS.dim,
    }).setOrigin(0.5);
  }
}
