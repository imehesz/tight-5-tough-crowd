import Phaser from 'phaser';
import { Engine } from '../game/engine.js';
import { COLORS, W, H, FONT } from '../ui/theme.js';

// Art with transparency stays PNG; the photographic plates ship as JPEG.
const ART_PNG = [
  'card_frame', 'card_back', 'bomb_burst', 'logo',
  'badge_comedian', 'badge_upgrade', 'badge_downgrade', 'badge_action', 'badge_bomb',
];
const ART_JPG = ['board_bg'];

export default class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }

  preload() {
    this.buildLoadingBar();

    this.load.json('comedians', 'data/comedians.json');
    this.load.json('cards', 'data/cards.json');
    this.load.json('venues', 'data/venues.json');
    this.load.json('config', 'data/config.json');

    // Missing art must not break the boot -- CardView falls back to flat shapes.
    this.load.on('loaderror', (file) => console.warn('[boot] missing asset:', file.key));
    for (const key of ART_PNG) this.load.image(key, `assets/art/${key}.png`);
    for (const key of ART_JPG) this.load.image(key, `assets/art/${key}.jpg`);
  }

  buildLoadingBar() {
    this.cameras.main.setBackgroundColor(COLORS.bg);
    const barW = 420;
    this.add.text(W / 2, H / 2 - 60, 'TIGHT 5: TOUGH CROWD', {
      ...FONT.title, fontSize: '34px', color: '#f2c14e',
    }).setOrigin(0.5);
    const label = this.add.text(W / 2, H / 2 + 40, 'Checking the mic...', {
      ...FONT.body, fontSize: '15px', color: COLORS.dim,
    }).setOrigin(0.5);

    this.add.rectangle(W / 2, H / 2, barW, 16).setStrokeStyle(2, COLORS.panelEdge);
    const fill = this.add.rectangle(W / 2 - barW / 2 + 2, H / 2, 0, 10, COLORS.gold).setOrigin(0, 0.5);
    this.load.on('progress', (p) => fill.width = (barW - 4) * p);
    this.loadLabel = label;
  }

  create() {
    const data = {
      comedians: this.cache.json.get('comedians').comedians,
      cards: this.cache.json.get('cards'),
      venues: this.cache.json.get('venues').venues,
      config: this.cache.json.get('config'),
    };

    // Build the match up front so we know which comedians are actually in the
    // deck -- then we only fetch those portraits instead of all 97.
    const engine = new Engine(data);
    this.registry.set('engine', engine);
    this.registry.set('data', data);

    const needed = new Map();
    for (const c of engine.state.deck) {
      if (c.type === 'comedian' && !needed.has(c.id)) needed.set(c.id, c.head);
    }

    this.loadLabel.setText(`Booking ${needed.size} comedians...`);
    for (const [id, path] of needed) this.load.image(`head_${id}`, path);

    const venueArt = engine.state.venue.art;
    if (venueArt) this.load.image(`venue_${engine.state.venue.id}`, venueArt);

    this.load.once('complete', () => this.scene.start('Venue'));
    this.load.start();
  }
}
