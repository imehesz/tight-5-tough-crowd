import Phaser from 'phaser';
import { COLORS, W, H, FONT } from '../ui/theme.js';
import { makeButton } from '../ui/widgets.js';

export default class GameOverScene extends Phaser.Scene {
  constructor() { super('GameOver'); }

  create({ winner, scores }) {
    const engine = this.registry.get('engine');
    const venue = engine.state.venue;
    const won = winner === 0;

    this.cameras.main.setBackgroundColor(COLORS.bg);
    if (this.textures.exists(`venue_${venue.id}`)) {
      const img = this.add.image(W / 2, H / 2, `venue_${venue.id}`);
      img.setScale(Math.max(W / img.width, H / img.height)).setAlpha(0.35);
    }

    const panel = this.add.container(W / 2, H / 2 - 46);
    panel.add(this.add.rectangle(0, 0, 700, 320, COLORS.panel, 0.95)
      .setStrokeStyle(4, won ? COLORS.gold : COLORS.bad));

    panel.add(this.add.text(0, -100, won ? 'YOU KILLED.' : 'YOU BOMBED.', {
      ...FONT.title, fontSize: '58px', color: won ? '#f2c14e' : '#e0534f',
    }).setOrigin(0.5));

    panel.add(this.add.text(0, -34, won
      ? `You booked the Tight 5 at ${venue.name}.`
      : `The House booked the Tight 5 at ${venue.name}.`, {
      ...FONT.body, fontSize: '18px', color: '#e8e2f2',
    }).setOrigin(0.5));

    panel.add(this.add.text(0, 26, `YOU  ${scores[0]}    —    THE HOUSE  ${scores[1]}`, {
      ...FONT.title, fontSize: '30px', color: '#ffffff',
    }).setOrigin(0.5));

    panel.add(this.add.text(0, 76, venue.rules_text, {
      ...FONT.body, fontSize: '13px', color: COLORS.dim, align: 'center',
      wordWrap: { width: 600 },
    }).setOrigin(0.5));

    // A fresh match redraws the venue and redrafts the lineup, so MatchLoad has
    // to run again to fetch whichever portraits the new deck needs.
    makeButton(this, W / 2 - 168, H - 92, 'PLAY AGAIN',
      () => this.scene.start('MatchLoad'), { width: 300, height: 66, fontSize: 23 });
    makeButton(this, W / 2 + 168, H - 92, 'MAIN MENU',
      () => this.scene.start('Menu'),
      { width: 300, height: 66, fontSize: 23, fill: 0x241d33, stroke: COLORS.panelEdge, color: '#cdc3dd' });
  }
}
