import Phaser from 'phaser';
import { COLORS, W, H, FONT } from '../ui/theme.js';

/**
 * Pre-match reveal. The venue is rolled once and governs the whole game, so it
 * gets its own beat before the board appears.
 */
export default class VenueScene extends Phaser.Scene {
  constructor() { super('Venue'); }

  create() {
    const engine = this.registry.get('engine');
    const venue = engine.state.venue;
    this.cameras.main.setBackgroundColor(COLORS.bg);

    // Dev shortcut: ?skipvenue jumps straight to the board while iterating.
    if (new URLSearchParams(location.search).has('skipvenue')) {
      this.scene.start('Game');
      return;
    }

    const key = `venue_${venue.id}`;
    if (this.textures.exists(key)) {
      const img = this.add.image(W / 2, H / 2, key);
      const s = Math.max(W / img.width, H / img.height);
      img.setScale(s).setAlpha(0);
      this.tweens.add({ targets: img, alpha: 0.55, duration: 700 });
      this.add.rectangle(W / 2, H / 2, W, H, COLORS.bg, 0.45);
    }

    const card = this.add.container(W / 2, H / 2);
    const plate = this.add.rectangle(0, 0, 780, 330, COLORS.panel, 0.94)
      .setStrokeStyle(3, COLORS.gold);
    card.add(plate);

    card.add(this.add.text(0, -122, "TONIGHT YOU'RE FIGHTING FOR", {
      ...FONT.body, fontSize: '17px', color: COLORS.dim, letterSpacing: 3,
    }).setOrigin(0.5));

    card.add(this.add.text(0, -70, venue.name.toUpperCase(), {
      ...FONT.title, fontSize: '54px', color: '#f2c14e',
    }).setOrigin(0.5));

    card.add(this.add.text(0, -18, venue.tagline, {
      ...FONT.body, fontSize: '17px', color: '#cdc3dd', fontStyle: 'italic',
    }).setOrigin(0.5));

    card.add(this.add.rectangle(0, 16, 620, 2, COLORS.panelEdge));

    card.add(this.add.text(0, 60, venue.rules_text, {
      ...FONT.body, fontSize: '22px', color: '#ffffff', fontStyle: 'bold',
      align: 'center', wordWrap: { width: 660 },
    }).setOrigin(0.5));

    card.add(this.add.text(0, 122, `House rules: first to ${engine.data.config.win_points} points on stage wins.`, {
      ...FONT.body, fontSize: '14px', color: COLORS.dim,
    }).setOrigin(0.5));

    card.setScale(0.9).setAlpha(0);
    this.tweens.add({ targets: card, scale: 1, alpha: 1, duration: 420, ease: 'Back.easeOut' });

    const go = this.add.text(W / 2, H - 74, 'TAP TO START THE SHOW', {
      ...FONT.body, fontSize: '20px', color: '#f2c14e', fontStyle: 'bold',
      backgroundColor: '#2a1f42', padding: { x: 26, y: 14 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    this.tweens.add({ targets: go, alpha: { from: 1, to: 0.5 }, duration: 800, yoyo: true, repeat: -1 });
    const start = () => this.scene.start('Game');
    go.on('pointerdown', start);
    this.input.keyboard.once('keydown-SPACE', start);
  }
}
