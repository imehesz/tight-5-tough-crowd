// Pure scoring and targeting rules. No Phaser, no DOM -- safe to unit test.

export const TAGS = ['Clean', 'Edgy', 'Musical', 'Prop'];

/** Tags a booked comedian actually has right now, after attachments. */
export function effectiveTags(slot) {
  if (slot.downgrades.some((d) => d.effect.clear_tags)) return [];
  const tags = new Set(slot.card.tags || []);
  for (const u of slot.upgrades) if (u.effect.add_tag) tags.add(u.effect.add_tag);
  return [...tags];
}

/**
 * What this comedian is worth on stage, given the active venue.
 * A venue's tag bonus SETS the base value rather than adding to it, so
 * "Edgy comedians are worth 2" does not stack with itself on a double-tagged act.
 */
export function slotPoints(slot, venue) {
  if (slot.downgrades.some((d) => d.effect.silence)) return 0;

  const tags = effectiveTags(slot);
  const fx = venue?.effects || {};

  let base = slot.card.points ?? 1;
  if (fx.tag_points) {
    for (const t of tags) {
      const v = fx.tag_points[t];
      if (v != null && v > base) base = v;
    }
  }

  let total = base;
  for (const u of slot.upgrades) total += u.effect.points || 0;

  const mult = fx.downgrade_multiplier || 1;
  for (const d of slot.downgrades) total += (d.effect.points || 0) * mult;

  return Math.max(0, total);
}

export function stageScore(player, venue) {
  return player.stage.reduce((sum, slot) => sum + slotPoints(slot, venue), 0);
}

/** Downgrades and removal actions both respect the same protection rules. */
export function isProtected(slot, venue) {
  if (slot.upgrades.some((u) => u.effect.immune)) return true;
  const immuneTags = venue?.effects?.downgrade_immune_tags || [];
  if (!immuneTags.length) return false;
  return effectiveTags(slot).some((t) => immuneTags.includes(t));
}

/** Why a comedian is untouchable, for the "can't target that" toast. */
export function protectionReason(slot, venue) {
  if (slot.upgrades.some((u) => u.effect.immune)) {
    const u = slot.upgrades.find((x) => x.effect.immune);
    return `${slot.card.name} is protected by ${u.name}.`;
  }
  const immuneTags = venue?.effects?.downgrade_immune_tags || [];
  const hit = effectiveTags(slot).find((t) => immuneTags.includes(t));
  if (hit) return `${venue.name}: ${hit.toUpperCase()} comedians can't be targeted.`;
  return null;
}

/** Cards that require the player to pick something before they resolve. */
export function targetSpec(card) {
  switch (card.type) {
    case 'upgrade':   return { scope: 'own',      what: 'comedian' };
    case 'downgrade': return { scope: 'opponent', what: 'comedian' };
    case 'action':
      switch (card.effect.kind) {
        case 'destroy_comedian':
        case 'bounce_comedian':   return { scope: 'opponent', what: 'comedian' };
        case 'destroy_upgrade':   return { scope: 'opponent', what: 'upgrade' };
        case 'destroy_downgrade': return { scope: 'own',      what: 'downgrade' };
        default:                  return null;
      }
    default: return null;
  }
}

/**
 * Every legal target for a card, as {slotIndex, attachmentUid?} descriptors.
 * Returns [] when the card is playable but has nothing to hit -- the caller
 * treats that as "not playable right now".
 */
export function legalTargets(state, playerIdx, card) {
  const spec = targetSpec(card);
  if (!spec) return null; // no targeting needed

  const owner = spec.scope === 'own' ? state.players[playerIdx] : state.players[1 - playerIdx];
  const ownerIdx = spec.scope === 'own' ? playerIdx : 1 - playerIdx;
  const out = [];

  owner.stage.forEach((slot, slotIndex) => {
    if (spec.what === 'comedian') {
      // Only hostile targeting checks protection; buffing your own act never does.
      if (spec.scope === 'opponent' && isProtected(slot, state.venue)) return;
      out.push({ playerIdx: ownerIdx, slotIndex });
    } else if (spec.what === 'upgrade') {
      for (const u of slot.upgrades) out.push({ playerIdx: ownerIdx, slotIndex, attachmentUid: u.uid });
    } else if (spec.what === 'downgrade') {
      for (const d of slot.downgrades) out.push({ playerIdx: ownerIdx, slotIndex, attachmentUid: d.uid });
    }
  });

  return out;
}

export function isPlayable(state, playerIdx, card) {
  if (card.type === 'interrupt') return false; // only legal inside an interrupt window
  const targets = legalTargets(state, playerIdx, card);
  return targets === null || targets.length > 0;
}
