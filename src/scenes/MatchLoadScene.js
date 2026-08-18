import Phaser from 'phaser';
import { Engine } from '../game/engine.js';
import { COLORS, W, H, FONT } from '../ui/theme.js';

/**
 * Drafts a fresh match, then fetches only what that match needs: the portraits
 * of the ~30 comedians actually in the deck, plus the drawn venue's plate.
 * Loading all 97 portraits up front would be most of a megabyte wasted.
 */
export default class MatchLoadScene extends Phaser.Scene {
  constructor() { super('MatchLoad'); }

  create() {
    this.cameras.main.setBackgroundColor(COLORS.bg);
    const data = this.registry.get('data');
    const engine = new Engine(data);
    this.registry.set('engine', engine);

    const needed = new Map();
    for (const c of engine.state.deck) {
      if (c.type === 'comedian' && !needed.has(c.id)) needed.set(c.id, c.head);
    }

    this.add.text(W / 2, H / 2 - 46, `Booking ${needed.size} comedians...`, {
      ...FONT.body, fontSize: '17px', color: COLORS.dim,
    }).setOrigin(0.5);

    const barW = 420;
    this.add.rectangle(W / 2, H / 2, barW, 16).setStrokeStyle(2, COLORS.panelEdge);
    const fill = this.add.rectangle(W / 2 - barW / 2 + 2, H / 2, 0, 10, COLORS.gold).setOrigin(0, 0.5);
    this.load.on('progress', (p) => fill.width = (barW - 4) * p);
    this.load.on('loaderror', (file) => console.warn('[match] missing asset:', file.key));

    for (const [id, path] of needed) this.load.image(`head_${id}`, path);
    const venue = engine.state.venue;
    if (venue.art) this.load.image(`venue_${venue.id}`, venue.art);

    this.load.once('complete', () => this.scene.start('Venue'));
    this.load.start();
  }
}
