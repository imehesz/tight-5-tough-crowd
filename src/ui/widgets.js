import Phaser from 'phaser';
import { COLORS, FONT } from './theme.js';

/**
 * A chunky menu button. The interactive object is a plain Rectangle -- Phaser
 * delivers pointer events to those reliably (see the input notes in README).
 */
export function makeButton(scene, x, y, label, onClick, opts = {}) {
  const w = opts.width ?? 300;
  const h = opts.height ?? 72;
  const fill = opts.fill ?? 0x2a1f42;
  const hover = opts.hover ?? 0x3d2d5e;
  const stroke = opts.stroke ?? COLORS.gold;
  const color = opts.color ?? '#f2c14e';

  const c = scene.add.container(x, y);
  const bg = scene.add.rectangle(0, 0, w, h, fill, 1).setStrokeStyle(3, stroke);
  const text = scene.add.text(0, 0, label, {
    ...FONT.title, fontSize: `${opts.fontSize ?? 22}px`, color, align: 'center',
  }).setOrigin(0.5);
  c.add([bg, text]);

  bg.setInteractive({ useHandCursor: true })
    .on('pointerover', () => { bg.setFillStyle(hover); text.setScale(1.05); })
    .on('pointerout', () => { bg.setFillStyle(fill); text.setScale(1); })
    .on('pointerdown', () => onClick());

  c.bg = bg;
  c.label = text;
  return c;
}

/** The marquee logo with the title lettering laid into its blank panel. */
export function makeLogo(scene, x, y, scale = 1) {
  const c = scene.add.container(x, y);
  if (!scene.textures.exists('logo')) {
    c.add(scene.add.text(0, 0, 'TIGHT 5\nTOUGH CROWD', {
      ...FONT.title, fontSize: '48px', color: '#f2c14e', align: 'center',
    }).setOrigin(0.5));
    return c;
  }

  const img = scene.add.image(0, 0, 'logo');
  const w = img.width * scale;
  const h = img.height * scale;
  img.setDisplaySize(w, h);
  c.add(img);

  // Panel bounds measured off the generated art (fractions of the image).
  const panelCY = (0.366 + 0.777) / 2;
  const cy = (panelCY - 0.5) * h;

  c.add(scene.add.text(0, cy - h * 0.085, 'TIGHT 5', {
    ...FONT.title, fontSize: `${Math.round(h * 0.145)}px`, color: '#ffd76a',
  }).setOrigin(0.5));
  c.add(scene.add.text(0, cy + h * 0.082, 'TOUGH CROWD', {
    ...FONT.title, fontSize: `${Math.round(h * 0.095)}px`, color: '#f4efe6',
  }).setOrigin(0.5));

  return c;
}

/** Dim, slightly blurred-feeling backdrop shared by the menu-side scenes. */
export function makeBackdrop(scene, W, H, key = 'board_bg', alpha = 0.32) {
  scene.cameras.main.setBackgroundColor(COLORS.bg);
  if (scene.textures.exists(key)) {
    const img = scene.add.image(W / 2, H / 2, key);
    img.setScale(Math.max(W / img.width, H / img.height)).setAlpha(alpha);
  }
  scene.add.rectangle(W / 2, H / 2, W, H, COLORS.bg, 0.35);
}

/** Standard page heading + BACK button used by Settings and About. */
export function makePageChrome(scene, W, H, title, onBack) {
  scene.add.text(W / 2, 62, title, {
    ...FONT.title, fontSize: '30px', color: '#f2c14e',
  }).setOrigin(0.5);
  scene.add.rectangle(W / 2, 96, 420, 2, COLORS.panelEdge);
  const back = makeButton(scene, W / 2, H - 60, 'BACK', onBack, { width: 220, height: 58, fontSize: 20 });
  scene.input.keyboard.once('keydown-ESC', onBack);
  return back;
}
