// Shared look-and-feel constants. One place to retune the whole board.

export const W = 1280;
export const H = 720;

export const COLORS = {
  bg:        0x120d1c,
  panel:     0x1e1730,
  panelEdge: 0x4a3a6e,
  gold:      0xf2c14e,
  chrome:    0xd7dbe3,
  text:      '#f4efe6',
  dim:       '#a99fbb',
  good:      0x4ecb71,
  bad:       0xe0534f,
  highlight: 0x6ee7f2,
};

/** Per card type: accent colour, badge texture key, and display label. */
export const TYPES = {
  comedian:  { color: 0x8b5cf6, badge: 'badge_comedian',  label: 'COMEDIAN'  },
  upgrade:   { color: 0x36b37e, badge: 'badge_upgrade',   label: 'UPGRADE'   },
  downgrade: { color: 0xd6425c, badge: 'badge_downgrade', label: 'DOWNGRADE' },
  action:    { color: 0x3d7dd6, badge: 'badge_action',    label: 'ACTION'    },
  interrupt: { color: 0xef8a3c, badge: 'badge_bomb',      label: 'BOMB!'     },
};

export const TAG_COLORS = {
  Clean:   0x4fa3d1,
  Edgy:    0xd6425c,
  Musical: 0xb06ed6,
  Prop:    0xe0a13c,
};

/**
 * Where things sit inside the generated card frame, as fractions of the frame.
 * Measured off art_raw/frame_test1.png -- update these if the frame is regenerated.
 */
export const FRAME = {
  panel: { x0: 0.113, x1: 0.886, y0: 0.140, y1: 0.834 },
  nameplate: { y0: 0.845, y1: 0.925 },
};

export const CARD = {
  hand:  { w: 132, h: 197 },
  stage: { w: 104, h: 155 },
};

export const FONT_FAMILY = 'Press Start 2P';

/**
 * Press Start 2P ships a single 400 weight, so synthesized bold/italic smears
 * the pixel grid -- emphasis is done with colour and size instead.
 *
 * It is also monospace at ~1em per glyph, roughly TWICE the average width of a
 * proportional UI font. Every size below is picked against that: a string of N
 * characters is about N x fontSize wide. Budget for it before adding copy.
 */
const STACK = `"${FONT_FAMILY}", "Courier New", monospace`;

export const FONT = {
  title: { fontFamily: STACK },
  body:  { fontFamily: STACK },
};
