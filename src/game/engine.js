// Turn state machine + card resolution. Emits events; the Phaser layer only listens.

import { buildDeck, pickVenue, shuffle } from './deck.js';
import { legalTargets, isPlayable, stageScore, isProtected } from './rules.js';

export const PHASE = {
  DRAW: 'DRAW',
  ACTION: 'ACTION',
  INTERRUPT: 'INTERRUPT',
  END: 'END',
  GAME_OVER: 'GAME_OVER',
};

export class Engine {
  constructor(data, { rng = Math.random } = {}) {
    this.data = data;
    this.rng = rng;
    this.listeners = new Map();

    this.state = {
      venue: pickVenue(data.venues, rng),
      deck: buildDeck(data, rng),
      discard: [],
      players: [
        { idx: 0, name: 'You', isAI: false, hand: [], stage: [] },
        { idx: 1, name: 'The House', isAI: true, hand: [], stage: [] },
      ],
      current: 0,
      phase: PHASE.DRAW,
      pending: null, // the play awaiting an interrupt window
      winner: null,
      log: [],
    };
  }

  // ---- events -------------------------------------------------------------
  on(evt, cb) {
    if (!this.listeners.has(evt)) this.listeners.set(evt, []);
    this.listeners.get(evt).push(cb);
    return this;
  }
  emit(evt, payload) {
    for (const cb of this.listeners.get(evt) || []) cb(payload);
    for (const cb of this.listeners.get('*') || []) cb({ evt, payload });
  }
  log(msg) {
    this.state.log.push(msg);
    this.emit('log', msg);
  }

  /**
   * "You draw a card" vs "The House draws a card". Pass the third-person form;
   * the human player gets the first-person one.
   */
  says(playerIdx, thirdPerson) {
    const p = this.state.players[playerIdx];
    if (playerIdx !== 0) return `${p.name} ${thirdPerson}`;
    const first = {
      draws: 'draw', books: 'book', plays: 'play', hits: 'hit', discards: 'discard',
      bumps: 'bump', reschedules: 'reschedule', loses: 'lose', has: 'have', BOMBS: 'BOMB',
    };
    return `You ${first[thirdPerson] ?? thirdPerson}`;
  }

  // ---- setup --------------------------------------------------------------
  start() {
    const n = this.data.config.starting_hand;
    for (const p of this.state.players) for (let i = 0; i < n; i++) this.drawCard(p.idx, true);
    this.log(`Tonight's room: ${this.state.venue.name} -- ${this.state.venue.rules_text}`);
    this.emit('started', this.state);
    this.beginTurn();
  }

  // ---- deck ---------------------------------------------------------------
  drawCard(playerIdx, silent = false) {
    const s = this.state;
    if (!s.deck.length) {
      if (!s.discard.length) return null; // both empty: nothing to draw, play on
      s.deck = shuffle(s.discard, this.rng);
      s.discard = [];
      this.log('The deck runs out -- the discard pile is reshuffled.');
    }
    const card = s.deck.pop();
    s.players[playerIdx].hand.push(card);
    if (!silent) this.emit('drew', { playerIdx, card });
    return card;
  }

  // ---- turn flow ----------------------------------------------------------
  beginTurn() {
    const s = this.state;
    if (s.phase === PHASE.GAME_OVER) return;
    s.phase = PHASE.DRAW;
    this.emit('phase', s.phase);

    const card = this.drawCard(s.current);
    const who = s.players[s.current];
    this.log(card ? `${this.says(s.current, 'draws')} a card.` : `${this.says(s.current, 'has')} nothing left to draw.`);

    s.phase = PHASE.ACTION;
    this.emit('phase', s.phase);
    this.emit('turn', s.current);
  }

  /** Called when the active player is done -- either they played or they passed. */
  endTurn() {
    const s = this.state;
    if (s.phase === PHASE.GAME_OVER) return;

    s.phase = PHASE.END;
    this.emit('phase', s.phase);

    const p = s.players[s.current];
    const limit = this.data.config.hand_limit;
    if (p.hand.length > limit) {
      // Hotseat-free prototype: overflow is auto-discarded, worst cards first.
      const overflow = p.hand.length - limit;
      const ranked = p.hand.slice().sort((a, b) => cardKeepValue(a) - cardKeepValue(b));
      for (let i = 0; i < overflow; i++) this.discardFromHand(p.idx, ranked[i].uid);
      this.log(`${this.says(p.idx, 'discards')} down to ${limit} cards.`);
    }

    if (this.checkWin()) return;

    s.current = 1 - s.current;
    this.beginTurn();
  }

  discardFromHand(playerIdx, uid) {
    const hand = this.state.players[playerIdx].hand;
    const i = hand.findIndex((c) => c.uid === uid);
    if (i < 0) return null;
    const [card] = hand.splice(i, 1);
    this.state.discard.push(card);
    this.emit('discarded', { playerIdx, card });
    return card;
  }

  // ---- playing a card -----------------------------------------------------
  canPlay(playerIdx, card) {
    const s = this.state;
    if (s.phase !== PHASE.ACTION || s.current !== playerIdx) return false;
    return isPlayable(s, playerIdx, card);
  }

  /**
   * Stage a play. If the opponent holds a BOMB!, this opens an interrupt window
   * and resolution waits on resolveInterrupt(); otherwise it resolves at once.
   */
  playCard(playerIdx, uid, target = null) {
    const s = this.state;
    const p = s.players[playerIdx];
    const card = p.hand.find((c) => c.uid === uid);
    if (!card || !this.canPlay(playerIdx, card)) return false;

    // Lift the card out of hand immediately so it cannot be double-played.
    p.hand.splice(p.hand.indexOf(card), 1);
    s.pending = { playerIdx, card, target };
    this.emit('played', s.pending);

    const opponent = s.players[1 - playerIdx];
    const hasBomb = opponent.hand.some((c) => c.type === 'interrupt');
    if (hasBomb) {
      s.phase = PHASE.INTERRUPT;
      this.emit('phase', s.phase);
      this.emit('interrupt_window', { defender: 1 - playerIdx, pending: s.pending });
      return true;
    }
    this.resolvePending();
    return true;
  }

  /** @param bombUid uid of the BOMB! being used, or null to let the play through. */
  resolveInterrupt(bombUid) {
    const s = this.state;
    if (s.phase !== PHASE.INTERRUPT || !s.pending) return;

    if (bombUid == null) {
      this.emit('interrupt_declined', s.pending);
      this.resolvePending();
      return;
    }

    const defenderIdx = 1 - s.pending.playerIdx;
    const bomb = this.discardFromHand(defenderIdx, bombUid);
    if (!bomb) { this.resolvePending(); return; } // desync guard: let it through

    const { card } = s.pending;
    s.discard.push(card);
    this.log(`${this.says(defenderIdx, 'BOMBS')} ${card.name}! It never happened.`);
    this.emit('bombed', { defenderIdx, cancelled: card });

    s.pending = null;
    this.afterResolve();
  }

  resolvePending() {
    const s = this.state;
    const pending = s.pending;
    s.pending = null;
    if (!pending) return;

    const { playerIdx, card, target } = pending;
    const p = s.players[playerIdx];
    const foe = s.players[1 - playerIdx];

    switch (card.type) {
      case 'comedian': {
        p.stage.push({ uid: card.uid, card, upgrades: [], downgrades: [] });
        this.log(`${this.says(playerIdx, 'books')} ${card.name}.`);
        const fx = s.venue.effects || {};
        const drawTags = fx.draw_on_tags || [];
        if (fx.draw_on_any_comedian || (card.tags || []).some((t) => drawTags.includes(t))) {
          this.drawCard(playerIdx);
          this.log(`${s.venue.name} pays out -- ${this.says(playerIdx, 'draws')} a card.`);
        }
        break;
      }
      case 'upgrade': {
        const slot = p.stage[target.slotIndex];
        if (slot) {
          slot.upgrades.push(card);
          this.log(`${this.says(playerIdx, 'plays')} ${card.name} on ${slot.card.name}.`);
        } else s.discard.push(card);
        break;
      }
      case 'downgrade': {
        const slot = foe.stage[target.slotIndex];
        // Re-check protection: the board may have shifted during the interrupt window.
        if (slot && !isProtected(slot, s.venue)) {
          slot.downgrades.push(card);
          this.log(`${this.says(playerIdx, 'hits')} ${slot.card.name} with ${card.name}.`);
        } else {
          s.discard.push(card);
          this.log(`${card.name} fizzles -- the target is gone or protected.`);
        }
        break;
      }
      case 'action':
        this.resolveAction(playerIdx, card, target);
        s.discard.push(card);
        break;
      default:
        s.discard.push(card);
    }

    this.afterResolve();
  }

  resolveAction(playerIdx, card, target) {
    const s = this.state;
    const p = s.players[playerIdx];
    const foe = s.players[1 - playerIdx];

    switch (card.effect.kind) {
      case 'draw': {
        const n = card.effect.amount || 1;
        for (let i = 0; i < n; i++) this.drawCard(playerIdx);
        this.log(`${this.says(playerIdx, 'plays')} ${card.name}, drawing ${n}.`);
        break;
      }
      case 'opponent_discard': {
        const n = card.effect.amount || 1;
        for (let i = 0; i < n && foe.hand.length; i++) {
          const victim = foe.hand[Math.floor(this.rng() * foe.hand.length)];
          this.discardFromHand(foe.idx, victim.uid);
        }
        this.log(`${this.says(playerIdx, 'plays')} ${card.name}. ${this.says(foe.idx, 'loses')} a card.`);
        break;
      }
      case 'destroy_comedian': {
        const slot = foe.stage[target.slotIndex];
        if (!slot || isProtected(slot, s.venue)) { this.log(`${card.name} fizzles.`); break; }
        this.removeSlot(foe, target.slotIndex, false);
        this.log(`${this.says(playerIdx, 'bumps')} ${slot.card.name} off the lineup.`);
        break;
      }
      case 'bounce_comedian': {
        const slot = foe.stage[target.slotIndex];
        if (!slot || isProtected(slot, s.venue)) { this.log(`${card.name} fizzles.`); break; }
        this.removeSlot(foe, target.slotIndex, true);
        this.log(`${this.says(playerIdx, 'reschedules')} ${slot.card.name} -- back to hand.`);
        break;
      }
      case 'destroy_upgrade':
      case 'destroy_downgrade': {
        const ownerIsSelf = card.effect.kind === 'destroy_downgrade';
        const owner = ownerIsSelf ? p : foe;
        const slot = owner.stage[target.slotIndex];
        if (!slot) { this.log(`${card.name} fizzles.`); break; }
        const list = ownerIsSelf ? slot.downgrades : slot.upgrades;
        const i = list.findIndex((c) => c.uid === target.attachmentUid);
        if (i < 0) { this.log(`${card.name} fizzles.`); break; }
        const [gone] = list.splice(i, 1);
        s.discard.push(gone);
        this.log(`${this.says(playerIdx, 'plays')} ${card.name}, removing ${gone.name}.`);
        break;
      }
      default:
        this.log(`${card.name} does nothing yet.`);
    }
  }

  /** Pull a comedian off stage; attachments always go to the discard pile. */
  removeSlot(player, slotIndex, toHand) {
    const s = this.state;
    const [slot] = player.stage.splice(slotIndex, 1);
    if (!slot) return;
    s.discard.push(...slot.upgrades, ...slot.downgrades);
    if (toHand) player.hand.push(slot.card);
    else s.discard.push(slot.card);
    this.emit('stage_changed', player.idx);
  }

  afterResolve() {
    this.emit('board_changed', this.state);
    if (this.checkWin()) return;
    this.state.phase = PHASE.ACTION;
    this.endTurn();
  }

  // ---- win ----------------------------------------------------------------
  scores() {
    return this.state.players.map((p) => stageScore(p, this.state.venue));
  }

  /**
   * Checked after every board change, not just at end of turn -- a venue bonus
   * or a removed Downgrade can win the game the instant it lands.
   */
  checkWin() {
    const s = this.state;
    const need = this.data.config.win_points;
    const scores = this.scores();

    // The active player wins ties, since it was their action that broke the tape.
    const order = [s.current, 1 - s.current];
    for (const idx of order) {
      if (scores[idx] >= need) {
        s.phase = PHASE.GAME_OVER;
        s.winner = idx;
        this.log(idx === 0
          ? 'You book the Tight 5 and take the night!'
          : `${s.players[idx].name} books the Tight 5 and takes the night!`);
        this.emit('game_over', { winner: idx, scores });
        return true;
      }
    }
    return false;
  }

  legalTargets(playerIdx, card) {
    return legalTargets(this.state, playerIdx, card);
  }
}

/** Rough "how much do I want to keep this" score, used only for forced discards. */
function cardKeepValue(card) {
  if (card.type === 'comedian') return 10 + (card.points || 1);
  if (card.type === 'interrupt') return 9;
  if (card.type === 'upgrade') return 6 + (card.effect.points || 0);
  if (card.type === 'downgrade') return 5;
  return 4;
}
