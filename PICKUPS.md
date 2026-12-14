# Pickups

The ball rebounds when it hits a landed pickup. The last player to serve or
return the ball gets credit. Even if that player has since been eliminated,
the shot triggers Multiball or Gravity Warp. Shield and health stay on the
court for a living player to collect in that case.
Power pickups follow the same drop, landing and expiry rules as health supplies.

The first power drops at 8 playing seconds. One drops every 20 playing seconds
after that, cycling through the seed-shuffled powers for the duration of the
round. Level overrides can set the list of powers. Health supplies use their
opening-minute budget. New drops seek space from other falling and landed
pickups, with a target separation of 3.6 arena units on the 18-unit reference
square, scaled to the size of the floor. Pause freezes the drops and active
effects.

- [x] **Multiball.** A small pyramid of gold balls. Collecting it adds as many balls
      as the level cap allows, up to six extra balls for seven seconds. They can damage capsules and
      trigger revenge serves like other balls. At expiry, the temporary balls
      lift off the board in quick succession as regular play continues. Another Multiball refreshes
      that wave.
- [x] **Shield.** An electric arc along the collector's bat rail for seven
      seconds. It rebounds incoming balls that pass the bat. Any ball already
      behind the shield rebounds if it strikes a capsule.
- [x] **Gravity Warp!** A violet sphere traced with hexagons marks the drop.
      For seven seconds after collection, a moving gravity well whips nearby
      active balls around its centre. Shots
      pick up signed spin and carry it out of the well at their normal rally
      speed. The collecting ball banks into a spin immediately, with a longer
      trail showing its curve. The pull radius, grid width and depth scale with
      the arena's floor area. The court’s hexagons rise into a curved
      shoulder around the well and settle as it expires. The field fades
      before it reaches the walls.

The title demo uses its own pickup-free rules. Reduced effects keeps the shield
and gravity field visible with steadier presentation. Power drops shoot upward
on collection, expiry or round exit. Reduced effects shrinks them in place.
Active shields fade out and the gravity grid settles into the floor as it fades.

For rendered review, run the local dev server and
`node tooling/review-pickup.mjs http://127.0.0.1:5177 --powers`. The reviewer
captures each pickup before and after collection in two-, four-, and six-seat
arenas at desktop and phone viewport sizes. Find the captures and report under
`artifacts/reviews/m09/pickup/`.

Use `--gravity` to see the opening ball collect the power in two-, four-, six-
and sixteen-seat layouts. The captures and measured turn and spin are under
`artifacts/reviews/m09/gravity-warp/`.
