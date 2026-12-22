// Shortest way along the road grid. `xs` are the x positions of the north-south roads, `zs` the z positions of the
// east-west ones. Returns [[x, z], ...] from `from` to `to`.
export function route(xs, zs, from, to) {
  const nearest = (list, v) => list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
  const clamp = (list, v) => Math.max(list[0], Math.min(list[list.length - 1], v));
  // where you would join the roads: a north-south one or an east-west one
  const joins = ([x, z]) => [{ along: 'z', x: nearest(xs, x), z: clamp(zs, z) }, { along: 'x', x: clamp(xs, x), z: nearest(zs, z) }];
  let best = null, shortest = Infinity;
  for (const a of joins(from)) for (const b of joins(to)) {
    let turns;
    if (a.along !== b.along) turns = [a.along === 'z' ? [a.x, b.z] : [b.x, a.z]];
    else if (a.along === 'z') { // both on north-south roads: cross over on an east-west one
      const z = nearest(zs, (a.z + b.z) / 2); turns = a.x === b.x ? [] : [[a.x, z], [b.x, z]];
    } else { const x = nearest(xs, (a.x + b.x) / 2); turns = a.z === b.z ? [] : [[x, a.z], [x, b.z]]; }
    const path = [from, [a.x, a.z], ...turns, [b.x, b.z], to];
    let length = 0; for (let i = 1; i < path.length; i++) length += Math.abs(path[i][0] - path[i - 1][0]) + Math.abs(path[i][1] - path[i - 1][1]);
    if (length < shortest) { shortest = length; best = path; }
  }
  return best;
}
