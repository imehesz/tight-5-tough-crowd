// A deliberately simple greedy opponent: no lookahead, no bluffing.
// It reads the active venue, so it plays quite differently room to room.

import { slotPoints, stageScore, isPlayable, legalTargets, effectiveTags } from './rules.js';

/** What a comedian would be worth if this AI booked it right now. */
function projectedValue(card, venue) {
  const fake = { card, upgrades: [], downgrades: [] };
  return slotPoints(fake, venue);
}

/** The opponent slot that hurts us most -- our preferred target for removal. */
function bestEnemySlot(state, meIdx) {
  const foe = state.players[1 - meIdx];
  let best = null;
  foe.stage.forEach((slot, slotIndex) => {
    const pts = slotPoints(slot, state.venue);
    if (!best || pts > best.pts) best = { slotIndex, pts, slot };
  });
  return best;
}

/** Our own slot most worth buffing. */
function bestOwnSlot(state, meIdx) {
  const me = state.players[meIdx];
  let best = null;
  me.stage.forEach((slot, slotIndex) => {
    const pts = slotPoints(slot, state.venue);
    if (!best || pts > best.pts) best = { slotIndex, pts, slot };
  });
  return best;
}

/**
 * Pick a move for the AI's action phase.
 * @returns {{uid:number,target:object|null}|null} null means pass.
 */
export function chooseMove(engine, meIdx) {
  const state = engine.state;
  const me = state.players[meIdx];
  const venue = state.venue;
  const need = engine.data.config.win_points;
  const myScore = stageScore(me, venue);

  const playable = me.hand.filter((c) => isPlayable(state, meIdx, c));
  if (!playable.length) return null;

  const scored = [];

  for (const card of playable) {
    const targets = legalTargets(state, meIdx, card);

    if (card.type === 'comedian') {
      const gain = projectedValue(card, venue);
      // Booking is the only thing that actually wins, so it is weighted heaviest.
      let score = 100 + gain * 20;
      if (myScore + gain >= need) score += 1000; // this is game point
      scored.push({ card, target: null, score });
      continue;
    }

    if (card.type === 'upgrade') {
      const best = bestOwnSlot(state, meIdx);
      if (!best || !targets?.length) continue;
      const t = targets.find((x) => x.slotIndex === best.slotIndex) || targets[0];
      const gain = card.effect.points || 0;
      let score = 40 + gain * 25;
      if (card.effect.immune) score = 55;
      if (card.effect.add_tag) {
        // Only worth it if the venue actually pays for that tag.
        const pays = (venue.effects?.tag_points || {})[card.effect.add_tag];
        const slot = me.stage[t.slotIndex];
        const already = slot && effectiveTags(slot).includes(card.effect.add_tag);
        score = pays && !already ? 60 + pays * 20 : 5;
      }
      if (myScore + gain >= need) score += 1000;
      scored.push({ card, target: t, score });
      continue;
    }

    if (card.type === 'downgrade') {
      const best = bestEnemySlot(state, meIdx);
      if (!best || !targets?.length) continue;
      const t = targets.find((x) => x.slotIndex === best.slotIndex);
      if (!t) continue;
      // Kicking a comedian that is worth nothing already is a wasted card.
      const score = best.pts <= 0 ? 3 : 50 + best.pts * 15;
      scored.push({ card, target: t, score });
      continue;
    }

    if (card.type === 'action') {
      const kind = card.effect.kind;
      if (kind === 'draw') {
        scored.push({ card, target: null, score: me.hand.length <= 4 ? 45 : 20 });
      } else if (kind === 'opponent_discard') {
        const foeHand = state.players[1 - meIdx].hand.length;
        scored.push({ card, target: null, score: foeHand > 4 ? 35 : 12 });
      } else if (kind === 'destroy_comedian' || kind === 'bounce_comedian') {
        const best = bestEnemySlot(state, meIdx);
        const t = targets?.find((x) => x.slotIndex === best?.slotIndex);
        if (!t) continue;
        // Destroying is better than bouncing -- bounced acts come back.
        const bonus = kind === 'destroy_comedian' ? 20 : 0;
        scored.push({ card, target: t, score: 45 + best.pts * 18 + bonus });
      } else if (kind === 'destroy_upgrade') {
        if (!targets?.length) continue;
        scored.push({ card, target: targets[0], score: 40 });
      } else if (kind === 'destroy_downgrade') {
        if (!targets?.length) continue;
        scored.push({ card, target: targets[0], score: 42 });
      }
    }
  }

  if (!scored.length) return null;
  scored.sort((a, b) => b.score - a.score);
  const pick = scored[0];
  return { uid: pick.card.uid, target: pick.target };
}

/**
 * Decide whether to spend a BOMB! on the play currently pending.
 * The AI hoards bombs for plays that actually threaten it.
 */
export function chooseInterrupt(engine, meIdx) {
  const state = engine.state;
  const me = state.players[meIdx];
  const bomb = me.hand.find((c) => c.type === 'interrupt');
  if (!bomb || !state.pending) return null;

  const { card, playerIdx } = state.pending;
  const foe = state.players[playerIdx];
  const need = engine.data.config.win_points;
  const foeScore = stageScore(foe, state.venue);

  let threat = 0;
  if (card.type === 'comedian') threat = projectedValue(card, state.venue) * 2;
  else if (card.type === 'upgrade') threat = (card.effect.points || 0) * 2 + 1;
  else if (card.type === 'downgrade') threat = 2;
  else if (card.type === 'action') {
    const kind = card.effect.kind;
    // Losing a booked comedian is the worst thing that can happen to us.
    if (kind === 'destroy_comedian') threat = 5;
    else if (kind === 'bounce_comedian') threat = 4;
    else threat = 1;
  }

  // Always bomb a play that wins the game outright.
  const wouldWin =
    (card.type === 'comedian' && foeScore + projectedValue(card, state.venue) >= need) ||
    (card.type === 'upgrade' && foeScore + (card.effect.points || 0) >= need);
  if (wouldWin) return bomb.uid;

  // Otherwise only spend it on genuinely expensive plays, and less freely
  // when we are comfortably ahead.
  const myScore = stageScore(me, state.venue);
  const bar = myScore > foeScore ? 5 : 4;
  return threat >= bar ? bomb.uid : null;
}
