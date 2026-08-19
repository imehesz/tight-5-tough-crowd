import Phaser from 'phaser';
import CardView from '../ui/CardView.js';
import { COLORS, W, H, CARD, FONT, TYPES } from '../ui/theme.js';
import { PHASE } from '../game/engine.js';
import { slotPoints, stageScore, protectionReason, targetSpec } from '../game/rules.js';
import { chooseMove, chooseInterrupt } from '../game/ai.js';

const LAYOUT = {
  foeStageY: 132,
  myStageY: 404,
  handY: 600,
  stageCX: 690,
  stageLeft: 280,
  stageRight: 1100,   // stops short of the PLAY CARD / END TURN column
  midY: 268,
};

export default class GameScene extends Phaser.Scene {
  constructor() { super('Game'); }

  create() {
    this.engine = this.registry.get('engine');
    this.config = this.engine.data.config;
    this.selected = null;      // { card, view, targets }
    this.busy = false;         // true while the AI acts or an interrupt is open
    this.handViews = [];
    this.stageViews = [[], []];

    this.buildBackground();
    this.buildStaticChrome();

    this.layers = {
      board: this.add.container(0, 0),
      hand: this.add.container(0, 0),
      overlay: this.add.container(0, 0).setDepth(100),
    };

    this.wireEngine();
    this.engine.start();
    this.refresh();

    this.input.keyboard.on('keydown-ESC', () => this.clearSelection());

    // ALL clicking is resolved here, from the pointer position. Two reasons:
    // Phaser never delivers pointer events to the stage CardViews at all, and
    // its scene-level pointerdown fires BEFORE per-object handlers, so mixing
    // the two made the handler act on a stale selection. One handler reading
    // live state removes both problems.
    this.input.on('pointerdown', (pointer) => this.onPointerDown(pointer));
  }

  // ---- static chrome ------------------------------------------------------
  buildBackground() {
    this.cameras.main.setBackgroundColor(COLORS.bg);
    if (this.textures.exists('board_bg')) {
      const img = this.add.image(W / 2, H / 2, 'board_bg');
      img.setScale(Math.max(W / img.width, H / img.height)).setAlpha(0.4);
    }
    // Darkened bands mark each player's territory without hiding the art.
    this.add.rectangle(W / 2, LAYOUT.foeStageY, W, 168, 0x2a1030, 0.5);
    this.add.rectangle(W / 2, LAYOUT.myStageY, W, 168, 0x102a30, 0.5);
  }

  buildStaticChrome() {
    const venue = this.engine.state.venue;

    // Venue plaque -- the one rule in force all night.
    const plaque = this.add.container(228, LAYOUT.midY);
    plaque.add(this.add.rectangle(0, 0, 400, 96, COLORS.panel, 0.92).setStrokeStyle(2, COLORS.gold));
    plaque.add(this.add.text(-186, -34, 'TONIGHT AT', {
      ...FONT.body, fontSize: '9px', color: COLORS.dim,
    }).setOrigin(0, 0.5));
    plaque.add(this.add.text(-186, -14, venue.name.toUpperCase(), {
      ...FONT.title, fontSize: '15px', color: '#f2c14e',
    }).setOrigin(0, 0.5));
    plaque.add(this.add.text(-186, 22, venue.rules_text, {
      ...FONT.body, fontSize: '9px', color: '#e8e2f2',
      lineSpacing: 6, wordWrap: { width: 372 },
    }).setOrigin(0, 0.5));

    // Deck + discard.
    this.deckLabel = this.makePile(1108, LAYOUT.midY, 'DECK');
    this.discardLabel = this.makePile(1206, LAYOUT.midY, 'DISCARD');

    // Rolling play-by-play.
    this.logText = this.add.text(470, LAYOUT.midY - 38, '', {
      ...FONT.body, fontSize: '9px', color: '#cdc3dd',
      lineSpacing: 8, wordWrap: { width: 570 },
    });

    // Score badges.
    this.foeScoreText = this.makeScoreBadge(66, LAYOUT.foeStageY, 'HOUSE');
    this.myScoreText = this.makeScoreBadge(66, LAYOUT.myStageY, 'YOU');

    // Opponent hand counter.
    this.foeHandText = this.add.text(W - 20, 18, '', {
      ...FONT.body, fontSize: '10px', color: COLORS.dim,
    }).setOrigin(1, 0);

    this.buildPlayButton();
    this.buildEndTurnButton();

    // Sits under the play-by-play: the bottom of the screen belongs to the hand.
    this.statusText = this.add.text(470, LAYOUT.midY + 44, '', {
      ...FONT.body, fontSize: '9px', color: '#f2c14e',
    }).setOrigin(0, 0.5);
  }

  makePile(x, y, label) {
    const c = this.add.container(x, y);
    if (this.textures.exists('card_back')) {
      c.add(this.add.image(0, -8, 'card_back').setDisplaySize(64, 96).setAlpha(label === 'DECK' ? 1 : 0.35));
    } else {
      c.add(this.add.rectangle(0, -8, 64, 96, 0x3b2a5c).setStrokeStyle(2, COLORS.gold));
    }
    c.add(this.add.text(0, 48, label, { ...FONT.body, fontSize: '8px', color: COLORS.dim }).setOrigin(0.5));
    c.add(this.add.circle(0, -8, 21, 0x000000, 0.62));
    const count = this.add.text(0, -8, '', {
      ...FONT.title, fontSize: '16px', color: '#ffffff',
    }).setOrigin(0.5);
    c.add(count);
    return count;
  }

  makeScoreBadge(x, y, who) {
    const c = this.add.container(x, y);
    c.add(this.add.circle(0, 0, 44, COLORS.panel, 0.94).setStrokeStyle(3, COLORS.gold));
    c.add(this.add.text(0, -34, who, { ...FONT.body, fontSize: '7px', color: COLORS.dim }).setOrigin(0.5));
    const t = this.add.text(0, 4, '0', { ...FONT.title, fontSize: '26px', color: '#f2c14e' }).setOrigin(0.5);
    c.add(t);
    c.add(this.add.text(0, 30, `of ${this.config.win_points}`, {
      ...FONT.body, fontSize: '7px', color: COLORS.dim,
    }).setOrigin(0.5));
    return t;
  }

  /** Sits above END TURN and drives every play now that dragging is gone. */
  buildPlayButton() {
    const x = 1192, y = 496;
    this.playBtn = this.add.container(x, y);
    const bg = this.add.rectangle(0, 0, 162, 72, 0x1f3a2a, 1).setStrokeStyle(3, COLORS.good);
    const label = this.add.text(0, 0, 'PLAY CARD', {
      ...FONT.title, fontSize: '14px', color: '#8ff0ad', align: 'center',
      wordWrap: { width: 150 },
    }).setOrigin(0.5);
    this.playBtn.add([bg, label]);
    this.playBtnBg = bg;
    this.playBtnLabel = label;
    this.playBtn.setVisible(false);

    bg.setInteractive({ useHandCursor: true })
      .on('pointerover', () => { if (this.canCommit()) bg.setFillStyle(0x2c5240); })
      .on('pointerout', () => bg.setFillStyle(this.canCommit() ? 0x1f3a2a : 0x2b2b33))
      .on('pointerdown', () => this.onPlayCard());
  }

  buildEndTurnButton() {
    const x = 1192, y = 592;
    this.endBtn = this.add.container(x, y);
    const bg = this.add.rectangle(0, 0, 162, 72, 0x2a1f42, 1).setStrokeStyle(3, COLORS.gold);
    const label = this.add.text(0, 0, 'END TURN', {
      ...FONT.title, fontSize: '14px', color: '#f2c14e', align: 'center',
    }).setOrigin(0.5);
    this.endBtn.add([bg, label]);
    this.endBtnLabel = label;

    bg.setInteractive({ useHandCursor: true })
      .on('pointerover', () => bg.setFillStyle(0x3a2b5c))
      .on('pointerout', () => bg.setFillStyle(0x2a1f42))
      .on('pointerdown', () => this.onEndTurn());
  }

  // ---- engine wiring ------------------------------------------------------
  wireEngine() {
    const e = this.engine;
    e.on('log', () => this.updateLog());
    e.on('turn', (idx) => {
      if (idx === 1) this.time.delayedCall(this.config.ai_think_ms, () => this.runAITurn());
      else this.time.delayedCall(60, () => { this.busy = false; this.refresh(); });
    });
    e.on('bombed', ({ cancelled }) => this.playBombFx(cancelled));
    e.on('game_over', ({ winner, scores }) => {
      this.time.delayedCall(700, () => this.scene.start('GameOver', { winner, scores }));
    });
  }

  // ---- rendering ----------------------------------------------------------
  refresh() {
    const s = this.engine.state;

    this.renderStage(1, s.players[1], LAYOUT.foeStageY);
    this.renderStage(0, s.players[0], LAYOUT.myStageY);
    this.renderHand();

    const [my, foe] = this.engine.scores();
    this.myScoreText.setText(String(my));
    this.foeScoreText.setText(String(foe));
    this.deckLabel.setText(String(s.deck.length));
    this.discardLabel.setText(String(s.discard.length));
    this.foeHandText.setText(`The House holds ${s.players[1].hand.length} cards`);
    this.updateLog();

    this.endBtn.setAlpha(this.isMyTurn() ? 1 : 0.35);
    this.refreshButtons();
  }

  renderStage(playerIdx, player, y) {
    for (const v of this.stageViews[playerIdx]) v.destroy();
    this.stageViews[playerIdx] = [];

    const n = player.stage.length;
    if (!n) return;
    const { w, h } = CARD.stage;
    const span = LAYOUT.stageRight - LAYOUT.stageLeft;
    const step = Math.min(w + 26, span / Math.max(n, 1));
    const startX = LAYOUT.stageCX - (step * (n - 1)) / 2;

    player.stage.forEach((slot, i) => {
      const pts = slotPoints(slot, this.engine.state.venue);
      const view = new CardView(this, startX + step * i, y, slot.card, w, h, { points: pts });
      view.slotIndex = i;
      view.ownerIdx = playerIdx;
      this.layers.board.add(view);
      this.stageViews[playerIdx].push(view);

      this.renderAttachments(view, slot, w, h);

      view.setSize(w, h).setInteractive(
        new Phaser.Geom.Rectangle(-w / 2, -h / 2, w, h), Phaser.Geom.Rectangle.Contains
      );
    });
  }

  /** Attached Upgrades/Downgrades show as coloured pips down the card's edge. */
  renderAttachments(view, slot, w, h) {
    const pips = [
      ...slot.upgrades.map((c) => ({ c, color: TYPES.upgrade.color, sign: '+' })),
      ...slot.downgrades.map((c) => ({ c, color: TYPES.downgrade.color, sign: '-' })),
    ];
    pips.forEach((p, i) => {
      const py = -h / 2 + 16 + i * 17;
      const dot = this.add.circle(w / 2 - 9, py, 7, p.color).setStrokeStyle(2, 0x000000, 0.5);
      const txt = this.add.text(w / 2 - 9, py, p.sign, {
        ...FONT.title, fontSize: '9px', color: '#ffffff',
      }).setOrigin(0.5);
      view.inner.add(dot); view.inner.add(txt);
      dot.setInteractive({ useHandCursor: true })
        .on('pointerover', () => this.showTooltip(view.x + w / 2, view.y + py, `${p.c.name} - ${p.c.text}`))
        .on('pointerout', () => this.hideTooltip());
    });
  }

  renderHand() {
    // Destroying a hovered card never fires its pointerout, which would leave
    // its tooltip stranded on screen.
    this.hideTooltip();
    for (const v of this.handViews) v.destroy();
    this.handViews = [];

    const hand = this.engine.state.players[0].hand;
    const { w, h } = CARD.hand;
    const maxSpan = 940;
    const step = Math.min(w + 12, maxSpan / Math.max(hand.length, 1));
    const startX = 640 - (step * (hand.length - 1)) / 2;

    hand.forEach((card, i) => {
      const x = startX + step * i;
      const view = new CardView(this, x, LAYOUT.handY, card, w, h);
      view.homeY = LAYOUT.handY;
      this.layers.hand.add(view);
      this.handViews.push(view);
      this.makeHandCardInteractive(view, card);
    });

    // Face-down opponent hand, purely decorative.
    const foeCount = this.engine.state.players[1].hand.length;
    const foeStep = Math.min(30, 420 / Math.max(foeCount, 1));
    const foeStart = 640 - (foeStep * (foeCount - 1)) / 2;
    for (let i = 0; i < foeCount; i++) {
      const v = new CardView(this, foeStart + foeStep * i, 30, { type: 'comedian', name: '' }, 36, 50, { faceDown: true });
      this.layers.board.add(v);
      this.stageViews[1].push(v); // cleaned up on next stage render
    }
  }

  makeHandCardInteractive(view, card) {
    const { w, h } = CARD.hand;
    view.setInteractive(
      new Phaser.Geom.Rectangle(-w / 2, -h / 2, w, h), Phaser.Geom.Rectangle.Contains
    );

    const playable = () => this.isMyTurn() && this.engine.canPlay(0, card);

    view.on('pointerover', () => {
      if (this.selected) return;
      view.setLift(-26, 1.06);
      view.setDepth(10);
      if (!playable()) this.showTooltip(view.x, view.homeY - 130, this.whyNotPlayable(card));
    });
    view.on('pointerout', () => {
      if (this.selected?.view === view) return;
      view.setLift(0, 1);
      view.setDepth(0);
      this.hideTooltip();
    });

  }

  // ---- selection & targeting ---------------------------------------------
  isMyTurn() {
    const s = this.engine.state;
    return s.current === 0 && s.phase === PHASE.ACTION && !this.busy;
  }

  whyNotPlayable(card) {
    if (!this.isMyTurn()) return "It isn't your turn.";
    if (card.type === 'interrupt') return 'BOMB! only plays when the House plays a card.';
    const spec = targetSpec(card);
    if (spec) {
      const owner = spec.scope === 'own' ? 'your' : "the House's";
      if (spec.what === 'comedian') {
        const stage = this.engine.state.players[spec.scope === 'own' ? 0 : 1].stage;
        if (!stage.length) return `No comedian on ${owner} stage to target.`;
        const blocked = stage.map((s) => protectionReason(s, this.engine.state.venue)).find(Boolean);
        return blocked || `No legal target on ${owner} stage.`;
      }
      return `No ${spec.what} on ${owner} stage to target.`;
    }
    return 'Not playable right now.';
  }

  beginSelection(card, view) {
    this.clearSelection(true);
    const targets = this.engine.legalTargets(0, card);
    // `chosen` stays null for cards that need no target; PLAY CARD reads both.
    this.selected = { card, view, targets, chosen: null };

    view.setLift(-34, 1.08);
    view.setDepth(20);
    view.setGlow(true, COLORS.gold);

    for (const v of this.handViews) if (v !== view) v.setDimmed(true);

    if (targets && targets.length) this.highlightTargets();
    else if (targets && !targets.length) this.flashDenied(view, this.whyNotPlayable(card));

    this.refreshButtons();
  }

  /** Legal targets pulse cyan; the one you have picked turns gold. */
  highlightTargets() {
    const { targets, chosen } = this.selected;
    for (const side of this.stageViews) for (const v of side) v.setGlow(false);
    for (const t of targets || []) {
      const tv = this.stageViews[t.playerIdx]?.[t.slotIndex];
      if (!tv) continue;
      const picked = chosen && chosen.playerIdx === t.playerIdx && chosen.slotIndex === t.slotIndex
        && chosen.attachmentUid === t.attachmentUid;
      tv.setGlow(true, picked ? COLORS.gold : COLORS.highlight);
    }
  }

  clearSelection(quiet = false) {
    if (this.selected) {
      const { view } = this.selected;
      view.setGlow(false);
      view.setLift(0, 1);
      view.setDepth(0);
    }
    this.selected = null;
    for (const v of this.handViews) v.setDimmed(false);
    for (const side of this.stageViews) for (const v of side) v.setGlow(false);
    this.hideTooltip();
    if (!quiet) this.refreshButtons();
  }

  /** True once the selection is complete enough to actually play. */
  canCommit() {
    if (!this.selected || !this.isMyTurn()) return false;
    const { targets, chosen } = this.selected;
    if (targets === null) return true;        // needs no target
    return !!chosen;                          // needs one, and has one
  }

  promptFor() {
    if (!this.isMyTurn()) return 'The House is thinking...';
    if (!this.selected) return 'Your move: tap a card.';
    if (this.selected.targets === null) return 'Hit PLAY CARD, or ESC to cancel.';
    return this.canCommit()
      ? 'Hit PLAY CARD to confirm, or pick a different target.'
      : 'Pick a highlighted target, or press ESC to cancel.';
  }

  refreshButtons() {
    this.endBtnLabel?.setText(this.selected ? 'CANCEL' : 'END TURN');
    this.statusText?.setText(this.promptFor());

    if (!this.playBtn) return;
    const showing = !!this.selected && this.isMyTurn();
    this.playBtn.setVisible(showing);
    if (!showing) return;

    const ready = this.canCommit();
    this.playBtnLabel.setText(ready ? 'PLAY CARD' : 'PICK A\nTARGET');
    this.playBtnLabel.setColor(ready ? '#8ff0ad' : '#8d8799');
    this.playBtnBg.setFillStyle(ready ? 0x1f3a2a : 0x2b2b33);
    this.playBtnBg.setStrokeStyle(3, ready ? COLORS.good : 0x4a4658);
  }

  onPlayCard() {
    if (!this.canCommit()) {
      if (this.selected) this.flashDenied(this.selected.view, 'Pick a target first.');
      return;
    }
    this.commitPlay(this.selected.card, this.selected.chosen);
  }

  /** Bounds-based click routing for everything outside the hand. */
  /** Exact card footprint. getBounds() inflates with the hover/selection lift. */
  cardRect(v) {
    return new Phaser.Geom.Rectangle(v.x - v.cardW / 2, v.y - v.cardH / 2, v.cardW, v.cardH);
  }

  /** The single entry point for every click on the board. */
  onPointerDown(pointer) {
    if (this.interruptUI) return;
    if (!this.isMyTurn()) return;

    const over = (v) => v && Phaser.Geom.Rectangle.Contains(this.cardRect(v), pointer.x, pointer.y);

    // 1. A card in hand: select it, or deselect if it was already selected.
    //    Walk the fan from the top so overlapping cards resolve to the visible one.
    for (let i = this.handViews.length - 1; i >= 0; i--) {
      const v = this.handViews[i];
      if (!over(v)) continue;
      if (this.selected?.view === v) { this.clearSelection(); return; }
      if (!this.engine.canPlay(0, v.card)) { this.flashDenied(v, this.whyNotPlayable(v.card)); return; }
      this.beginSelection(v.card, v);
      return;
    }

    if (!this.selected) return;
    const { targets } = this.selected;

    // 2. Cards needing no target are played straight from the PLAY CARD button.
    if (targets === null) return;

    // 3. A legal target: pick it. PLAY CARD confirms.
    for (const t of targets) {
      if (!over(this.stageViews[t.playerIdx]?.[t.slotIndex])) continue;
      this.selected.chosen = t;
      this.highlightTargets();
      this.refreshButtons();
      return;
    }

    // 4. A comedian that isn't a legal target -- say why.
    for (let pi = 0; pi < this.stageViews.length; pi++) {
      for (let si = 0; si < this.stageViews[pi].length; si++) {
        const v = this.stageViews[pi][si];
        if (!over(v)) continue;
        const slot = this.engine.state.players[pi].stage[si];
        if (!slot) return;
        this.flashDenied(v, protectionReason(slot, this.engine.state.venue) || "That isn't a legal target.");
        return;
      }
    }
  }

  commitPlay(card, target) {
    this.clearSelection(true);
    this.busy = true;

    const ok = this.engine.playCard(0, card.uid, target);
    if (!ok) { this.busy = false; this.refresh(); return; }

    this.refresh();

    if (this.engine.state.phase === PHASE.INTERRUPT) {
      // The House gets its window to BOMB.
      this.showThinkingBanner('The House reaches for something...');
      this.time.delayedCall(this.config.ai_think_ms + 400, () => {
        this.hideThinkingBanner();
        const bombUid = chooseInterrupt(this.engine, 1);
        this.engine.resolveInterrupt(bombUid);
        this.refresh();
      });
    }
  }

  onEndTurn() {
    if (this.selected) { this.clearSelection(); return; }
    if (!this.isMyTurn()) return;
    this.busy = true;
    this.engine.endTurn();
    this.refresh();
  }

  // ---- AI turn ------------------------------------------------------------
  runAITurn() {
    const e = this.engine;
    if (e.state.phase === PHASE.GAME_OVER) return;
    this.busy = true;
    this.refresh();

    const move = chooseMove(e, 1);
    if (!move) {
      e.log('The House has nothing playable and passes.');
      this.time.delayedCall(500, () => { e.endTurn(); this.refresh(); });
      return;
    }

    e.playCard(1, move.uid, move.target);
    this.refresh();

    if (e.state.phase === PHASE.INTERRUPT) this.openInterruptPrompt();
  }

  // ---- interrupt prompt ---------------------------------------------------
  /** The human's BOMB! window: the pending card, a countdown, and two buttons. */
  openInterruptPrompt() {
    const pending = this.engine.state.pending;
    const bomb = this.engine.state.players[0].hand.find((c) => c.type === 'interrupt');
    if (!pending || !bomb) { this.engine.resolveInterrupt(null); this.refresh(); return; }

    const c = this.add.container(0, 0).setDepth(200);
    this.interruptUI = c;

    c.add(this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.72).setInteractive());
    c.add(this.add.text(W / 2, 150, 'THE HOUSE IS PLAYING', {
      ...FONT.body, fontSize: '11px', color: COLORS.dim,
    }).setOrigin(0.5));

    const preview = new CardView(this, W / 2, 300, pending.card, 150, 224, {});
    c.add(preview);
    this.tweens.add({ targets: preview, scale: { from: 0.85, to: 1 }, duration: 260, ease: 'Back.easeOut' });

    c.add(this.add.text(W / 2, 440, 'BOMB IT?', {
      ...FONT.title, fontSize: '30px', color: '#ef8a3c',
    }).setOrigin(0.5));

    const seconds = this.config.bomb_timer_seconds;
    const timerText = this.add.text(W / 2, 486, `${seconds}`, {
      ...FONT.title, fontSize: '20px', color: '#f4efe6',
    }).setOrigin(0.5);
    c.add(timerText);

    const barW = 360;
    c.add(this.add.rectangle(W / 2, 512, barW, 8, 0x333044).setOrigin(0.5));
    const fill = this.add.rectangle(W / 2 - barW / 2, 512, barW, 8, 0xef8a3c).setOrigin(0, 0.5);
    c.add(fill);

    let done = false;
    const finish = (useBomb) => {
      if (done) return;
      done = true;
      this.countdown?.remove();
      this.tweens.killTweensOf(fill);
      c.destroy();
      this.interruptUI = null;
      this.engine.resolveInterrupt(useBomb ? bomb.uid : null);
      this.refresh();
    };

    this.tweens.add({ targets: fill, width: 0, duration: seconds * 1000, ease: 'Linear' });
    let left = seconds;
    this.countdown = this.time.addEvent({
      delay: 1000, repeat: seconds - 1,
      callback: () => {
        left -= 1;
        timerText.setText(String(Math.max(0, left)));
        if (left <= 0) finish(false);
      },
    });

    c.add(this.makeButton(W / 2 - 130, 578, 'BOMB IT!', 0xef8a3c, () => finish(true)));
    c.add(this.makeButton(W / 2 + 130, 578, 'LET IT GO', 0x4a3a6e, () => finish(false)));
  }

  makeButton(x, y, label, color, onClick) {
    const c = this.add.container(x, y);
    const bg = this.add.rectangle(0, 0, 220, 62, color, 1).setStrokeStyle(3, 0x000000, 0.35);
    const t = this.add.text(0, 0, label, { ...FONT.title, fontSize: '15px', color: '#ffffff' }).setOrigin(0.5);
    c.add([bg, t]);
    bg.setInteractive({ useHandCursor: true })
      .on('pointerover', () => bg.setScale(1.04))
      .on('pointerout', () => bg.setScale(1))
      .on('pointerdown', onClick);
    return c;
  }

  // ---- feedback -----------------------------------------------------------
  playBombFx(card) {
    const c = this.add.container(W / 2, 330).setDepth(210);
    if (this.textures.exists('bomb_burst')) {
      const b = this.add.image(0, 0, 'bomb_burst').setScale(0.1);
      c.add(b);
      this.tweens.add({ targets: b, scale: 1.1, alpha: 0, duration: 800, ease: 'Cubic.easeOut' });
    }
    const t = this.add.text(0, 0, 'BOMBED!', { ...FONT.title, fontSize: '40px', color: '#ffffff' }).setOrigin(0.5);
    const sub = this.add.text(0, 52, `${card.name} never happened`, {
      ...FONT.body, fontSize: '11px', color: '#f4efe6',
    }).setOrigin(0.5);
    c.add([t, sub]);
    this.tweens.add({
      targets: [t, sub], scale: { from: 0.6, to: 1.15 }, alpha: { from: 1, to: 0 },
      duration: 1000, ease: 'Cubic.easeOut', onComplete: () => c.destroy(),
    });
  }

  showThinkingBanner(msg) {
    this.hideThinkingBanner();
    this.thinkBanner = this.add.container(W / 2, 250).setDepth(150);
    this.thinkBanner.add(this.add.rectangle(0, 0, 460, 54, 0x2a1f42, 0.95).setStrokeStyle(2, COLORS.gold));
    this.thinkBanner.add(this.add.text(0, 0, msg, {
      ...FONT.body, fontSize: '12px', color: '#f2c14e',
    }).setOrigin(0.5));
  }
  hideThinkingBanner() { this.thinkBanner?.destroy(); this.thinkBanner = null; }

  flashDenied(view, msg) {
    this.tweens.add({ targets: view, x: view.x + 6, duration: 55, yoyo: true, repeat: 3 });
    this.showToast(msg);
  }

  showToast(msg) {
    this.toast?.destroy();
    this.toast = this.add.container(W / 2, 470).setDepth(180);
    const t = this.add.text(0, 0, msg, {
      ...FONT.body, fontSize: '11px', color: '#ffffff',
      backgroundColor: '#8a2331', padding: { x: 16, y: 10 },
      align: 'center', lineSpacing: 7, wordWrap: { width: 520 },
    }).setOrigin(0.5);
    this.toast.add(t);
    this.tweens.add({
      targets: this.toast, alpha: { from: 1, to: 0 }, y: 440,
      delay: 1200, duration: 500, onComplete: () => { this.toast?.destroy(); this.toast = null; },
    });
  }

  showTooltip(x, y, msg) {
    this.hideTooltip();
    if (!msg) return;
    this.tooltip = this.add.text(x, y, msg, {
      ...FONT.body, fontSize: '9px', color: '#f4efe6',
      backgroundColor: '#1a1428', padding: { x: 10, y: 7 },
      align: 'center', lineSpacing: 6, wordWrap: { width: 260 },
    }).setOrigin(0.5, 1).setDepth(190);
  }
  hideTooltip() { this.tooltip?.destroy(); this.tooltip = null; }

  updateLog() {
    const lines = this.engine.state.log.slice(-3);
    this.logText?.setText(lines.join('\n'));
  }
}
