import Phaser from 'phaser';
import { COLORS, TYPES, TAG_COLORS, FRAME, FONT } from './theme.js';

/**
 * One rendered card. Works at any size, so the same class draws both the big
 * hand cards and the smaller ones booked on stage.
 */
export default class CardView extends Phaser.GameObjects.Container {
  constructor(scene, x, y, card, w, h, opts = {}) {
    super(scene, x, y);
    this.card = card;
    this.cardW = w;
    this.cardH = h;
    this.faceDown = !!opts.faceDown;
    this.opts = opts;

    // All artwork lives in `inner`. Animations move `inner`; the CardView (and
    // therefore its input hit area) stays put, which keeps clicks reliable.
    this.inner = scene.add.container(0, 0);
    this.add(this.inner);

    this.build();
    scene.add.existing(this);
  }

  has(key) {
    return this.scene.textures.exists(key);
  }

  build() {
    const { cardW: w, cardH: h, card } = this;
    const type = TYPES[card?.type] || TYPES.action;

    // Drop shadow keeps cards legible against the busy club background.
    const shadow = this.scene.add.rectangle(3, 4, w, h, 0x000000, 0.45).setOrigin(0.5);
    this.inner.add(shadow);

    if (this.faceDown) {
      if (this.has('card_back')) {
        const back = this.scene.add.image(0, 0, 'card_back').setDisplaySize(w, h);
        this.inner.add(back);
      } else {
        this.inner.add(this.scene.add.rectangle(0, 0, w, h, 0x3b2a5c).setStrokeStyle(2, COLORS.gold));
      }
      this.setSize(w, h);
      return;
    }

    const px0 = (-w / 2) + w * FRAME.panel.x0;
    const px1 = (-w / 2) + w * FRAME.panel.x1;
    const py0 = (-h / 2) + h * FRAME.panel.y0;
    const py1 = (-h / 2) + h * FRAME.panel.y1;
    const pw = px1 - px0;
    const ph = py1 - py0;
    const pcx = (px0 + px1) / 2;

    // Type-coloured art panel sits UNDER the frame, so one frame texture
    // serves every card type while still reading as its own colour.
    const panel = this.scene.add.rectangle(pcx, (py0 + py1) / 2, pw, ph, type.color, 1).setOrigin(0.5);
    this.inner.add(panel);
    const wash = this.scene.add.rectangle(pcx, (py0 + py1) / 2, pw, ph, 0x000000, 0.45).setOrigin(0.5);
    this.inner.add(wash);

    if (card.type === 'comedian') this.buildComedian(px0, py0, pw, ph, pcx);
    else this.buildSupport(px0, py0, pw, ph, pcx, type);

    // Frame art last so its border overlaps the panel edges cleanly.
    if (this.has('card_frame')) {
      this.inner.add(this.scene.add.image(0, 0, 'card_frame').setDisplaySize(w, h));
    } else {
      this.inner.add(this.scene.add.rectangle(0, 0, w, h).setStrokeStyle(3, type.color));
    }

    this.buildNameplate(w, h, type);
    this.buildPointsPip(w, h);

    this.setSize(w, h);
  }

  buildComedian(px0, py0, pw, ph, pcx) {
    const key = `head_${this.card.id}`;
    const headBox = ph * 0.66;

    if (this.has(key)) {
      const head = this.scene.add.image(pcx, py0 + ph * 0.36, key);
      const s = Math.min(headBox / head.width, headBox / head.height);
      head.setScale(s);
      this.inner.add(head);
    } else {
      this.inner.add(this.scene.add.circle(pcx, py0 + ph * 0.36, headBox * 0.3, 0x000000, 0.35));
    }

    // Tag chips along the bottom of the art panel. Press Start 2P is monospace
    // at ~1em per glyph, so chip width is driven by character count and the font
    // shrinks when an act carries two tags.
    const tags = this.card.tags || [];
    if (tags.length) {
      const chipH = Math.max(10, ph * 0.105);
      const gap = 3;
      const pad = 6;
      const chars = tags.reduce((n, t) => n + t.length, 0);
      const budget = pw - gap * (tags.length - 1) - pad * tags.length;
      const fs = Math.max(5, Math.min(Math.round(chipH * 0.55), Math.floor(budget / Math.max(chars, 1))));
      const widths = tags.map((t) => t.length * fs + pad);
      const total = widths.reduce((a, b) => a + b, 0) + gap * (tags.length - 1);
      let cx = pcx - total / 2;
      tags.forEach((t, i) => {
        const cw = widths[i];
        const chip = this.scene.add
          .rectangle(cx + cw / 2, py0 + ph * 0.86, cw, chipH, TAG_COLORS[t] ?? 0x777777, 1)
          .setOrigin(0.5);
        this.inner.add(chip);
        this.inner.add(
          this.scene.add
            .text(cx + cw / 2, py0 + ph * 0.86, t.toUpperCase(), {
              ...FONT.body, fontSize: `${fs}px`, color: '#ffffff'
            })
            .setOrigin(0.5)
        );
        cx += cw + gap;
      });
    }
  }

  buildSupport(px0, py0, pw, ph, pcx, type) {
    const badgeSize = ph * 0.30;
    if (this.has(type.badge)) {
      const b = this.scene.add.image(pcx, py0 + ph * 0.22, type.badge);
      b.setScale(Math.min(badgeSize / b.width, badgeSize / b.height));
      this.inner.add(b);
    } else {
      this.inner.add(this.scene.add.circle(pcx, py0 + ph * 0.22, badgeSize * 0.4, type.color).setStrokeStyle(2, 0xffffff));
    }

    // Type label under the badge.
    this.inner.add(
      this.scene.add
        .text(pcx, py0 + ph * 0.47, type.label, {
          ...FONT.body,
          fontSize: `${Math.max(6, Math.round(ph * 0.058))}px`,
          color: '#ffffff'
        })
        .setOrigin(0.5)
        .setAlpha(0.9)
    );

    // Rules text. Hidden on the small stage cards, where there is no room.
    if (ph > 90 && this.card.text) {
      this.inner.add(
        this.scene.add
          .text(pcx, py0 + ph * 0.72, this.card.text, {
            ...FONT.body,
            fontSize: `${Math.max(6, Math.round(ph * 0.05))}px`,
            color: '#f4efe6',
            align: 'center',
            lineSpacing: Math.round(ph * 0.028),
            wordWrap: { width: pw - 8 }
          })
          .setOrigin(0.5)
      );
    }
  }

  buildNameplate(w, h, type) {
    const y = (-h / 2) + h * (FRAME.nameplate.y0 + FRAME.nameplate.y1) / 2;
    const plateW = w * 0.74;
    const plateH = h * (FRAME.nameplate.y1 - FRAME.nameplate.y0);

    this.inner.add(this.scene.add.rectangle(0, y, plateW, plateH * 0.92, type.color, 0.9).setOrigin(0.5));

    const name = this.card.name || '';
    // Long names shrink rather than wrap -- one clean line reads better here.
    // Width is char-count driven on a monospace face; size to what fits.
    let fs = Math.max(5, Math.min(Math.round(h * 0.045),
                                  Math.floor((plateW - 8) / Math.max(name.length, 1))));

    const label = this.scene.add
      .text(0, y, name.toUpperCase(), {
        ...FONT.title, fontSize: `${fs}px`, color: '#ffffff', align: 'center'
      })
      .setOrigin(0.5);
    if (label.width > plateW - 6) label.setScale((plateW - 6) / label.width);
    this.inner.add(label);
  }

  buildPointsPip(w, h) {
    if (this.card.type !== 'comedian') return;
    const pts = this.opts.points ?? this.card.points ?? 1;
    const r = Math.max(9, h * 0.062);
    const x = -w / 2 + r + w * 0.05;
    const y = -h / 2 + r + h * 0.045;

    // Colour tells you at a glance whether the act is buffed or sabotaged.
    const base = this.card.points ?? 1;
    let fill = COLORS.gold;
    if (this.opts.points != null && pts > base) fill = COLORS.good;
    if (this.opts.points != null && pts < base) fill = COLORS.bad;

    this.inner.add(this.scene.add.circle(x, y, r, fill).setStrokeStyle(2, 0x000000, 0.6));
    this.inner.add(
      this.scene.add
        .text(x, y, String(pts), {
          ...FONT.title, fontSize: `${Math.round(r * 1.0)}px`, color: '#221a11'
        })
        .setOrigin(0.5)
    );
  }

  /** Cyan pulse used to mark legal drop targets and selectable cards. */
  setGlow(on, color = COLORS.highlight) {
    if (this.glow) { this.glow.destroy(); this.glow = null; }
    if (this.glowTween) { this.glowTween.stop(); this.glowTween = null; }
    if (!on) return;
    this.glow = this.scene.add
      .rectangle(0, 0, this.cardW + 10, this.cardH + 10)
      .setStrokeStyle(3, color, 1)
      .setOrigin(0.5);
    this.inner.addAt(this.glow, 0);
    this.glowTween = this.scene.tweens.add({
      targets: this.glow, alpha: { from: 1, to: 0.25 },
      duration: 620, yoyo: true, repeat: -1
    });
  }

  setDimmed(on) {
    this.setAlpha(on ? 0.45 : 1);
  }

  /** Raise and enlarge the artwork without moving the interactive card itself. */
  setLift(dy, scale = 1, duration = 130) {
    this.scene.tweens.killTweensOf(this.inner);
    this.scene.tweens.add({
      targets: this.inner, y: dy, scaleX: scale, scaleY: scale, duration, ease: 'Quad.easeOut'
    });
  }
}
