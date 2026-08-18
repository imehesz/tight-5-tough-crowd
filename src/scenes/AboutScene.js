import Phaser from 'phaser';
import { COLORS, W, H, FONT, TYPES } from '../ui/theme.js';
import { makeBackdrop, makePageChrome } from '../ui/widgets.js';

const CARD_TYPES = [
  ['comedian',  'COMEDIAN',  'Booked on your stage. Carries a style tag and is worth points.'],
  ['upgrade',   'UPGRADE',   'Attaches to your own act: more points, a new tag, or protection.'],
  ['downgrade', 'DOWNGRADE', "Attaches to one of The House's acts to drag their score down."],
  ['action',    'ACTION',    'One-shot: bump an act, strip an attachment, draw, force a discard.'],
  ['interrupt', 'BOMB!',     "Playable on anyone's turn. Cancels the card being played outright."],
];

export default class AboutScene extends Phaser.Scene {
  constructor() { super('About'); }

  create() {
    makeBackdrop(this, W, H, 'board_bg', 0.24);
    makePageChrome(this, W, H, 'ABOUT', () => this.scene.start('Menu'));

    // ---- intro -------------------------------------------------------------
    this.add.text(W / 2, 132,
      "You're booking a comedy night. So is The House.\n" +
      'First one to put a solid five on stage owns the room.', {
        ...FONT.body, fontSize: '17px', color: '#e8e2f2',
        align: 'center', lineSpacing: 7,
      }).setOrigin(0.5);

    // ---- left column: how a turn goes --------------------------------------
    this.column(48, 190, 500, 'HOW A TURN GOES', [
      ['1.', 'Draw a card.'],
      ['2.', 'Play one card \u2014 book a comedian, buff yours, or sabotage theirs.'],
      ['3.', 'Discard down to seven and pass.'],
    ]);

    this.column(48, 372, 500, 'WINNING', [
      ['★', 'First to 5 comedian points on your stage takes the night.'],
      ['★', 'Most acts are worth 1 \u2014 upgrades and the venue push that higher.'],
      ['★', 'The score is live, so one card can win it outright.'],
    ]);

    // ---- right column: the cards -------------------------------------------
    const x = 592;
    this.add.text(x, 190, 'THE CARDS', {
      ...FONT.title, fontSize: '19px', color: '#f2c14e',
    });
    this.add.rectangle(x + 320, 214, 640, 1, COLORS.panelEdge);

    CARD_TYPES.forEach(([key, name, desc], i) => {
      const y = 236 + i * 62;
      const type = TYPES[key];
      this.add.rectangle(x + 12, y + 12, 8, 44, type.color);
      this.add.text(x + 32, y, name, {
        ...FONT.title, fontSize: '16px', color: '#ffffff',
      });
      this.add.text(x + 32, y + 22, desc, {
        ...FONT.body, fontSize: '13px', color: COLORS.dim,
        wordWrap: { width: 596 },
      });
    });

    // ---- venue callout ------------------------------------------------------
    const c = this.add.container(W / 2, 588);
    c.add(this.add.rectangle(0, 0, 1184, 78, COLORS.panel, 0.92).setStrokeStyle(2, COLORS.gold));
    c.add(this.add.text(0, -20, 'THE ROOM CHANGES EVERYTHING', {
      ...FONT.title, fontSize: '17px', color: '#f2c14e',
    }).setOrigin(0.5));
    c.add(this.add.text(0, 12,
      'One Jacksonville venue is drawn at the start of each match and rules all night. ' +
      'Rain Dogs pays double for EDGY acts; FBHQ makes CLEAN acts untouchable; ' +
      'Waffle House doubles every Downgrade.', {
        ...FONT.body, fontSize: '13px', color: '#cdc3dd',
        align: 'center', wordWrap: { width: 1120 },
      }).setOrigin(0.5));
  }

  /** A titled list of icon + text rows. */
  column(x, y, width, title, rows) {
    this.add.text(x, y, title, { ...FONT.title, fontSize: '19px', color: '#f2c14e' });
    this.add.rectangle(x + width / 2, y + 24, width, 1, COLORS.panelEdge);
    rows.forEach(([bullet, text], i) => {
      const ry = y + 42 + i * 40;
      this.add.text(x, ry, bullet, { ...FONT.title, fontSize: '15px', color: COLORS.text });
      this.add.text(x + 28, ry, text, {
        ...FONT.body, fontSize: '14px', color: '#cdc3dd',
        wordWrap: { width: width - 28 }, lineSpacing: 3,
      });
    });
  }
}
