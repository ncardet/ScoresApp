// Orders for Today's game lists. Entries are { game, rating, ... } as built by the Today view.

/**
 * Keep a list's previous order while ratings are still arriving, so rows don't jump under your
 * finger. `fresh` is the list in its newly ranked order; `held` maps key -> previous position.
 * Rows seen before keep their relative order; new rows go in at their ranked position.
 */
export function holdOrder(fresh, held, keyOf = (e) => e.game.key) {
  if (!held?.size) return fresh;
  const out = fresh.filter((e) => held.has(keyOf(e))).sort((a, b) => held.get(keyOf(a)) - held.get(keyOf(b)));
  fresh.forEach((e, i) => { if (!held.has(keyOf(e))) out.splice(Math.min(i, out.length), 0, e); });
  return out;
}

/** Games still to come first, soonest at the top; finished and cancelled games after, in start order. */
export function byGameTime(a, b) {
  const done = (e) => (e.game.state === 'post' || e.game.canceled ? 1 : 0);
  return done(a) - done(b) || new Date(a.game.start) - new Date(b.game.start);
}
