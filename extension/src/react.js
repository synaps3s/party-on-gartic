// Reading Gartic's React props from its DOM (same approach as Ps On Gartic's gartic/lobby.js).

(() => {
  const P = window.PartyOnGartic;

  // el.__reactFiber$ can be the stale copy: resolve the current one (React's findCurrentFiberUsingSlowPath)
  function current(fiber) {
    const alternate = fiber && fiber.alternate;
    if (!alternate) return fiber;
    let a = fiber, b = alternate;
    for (let guard = 0; guard < 500; guard++) {
      const parentA = a.return;
      if (!parentA) break;
      const parentB = parentA.alternate;
      if (!parentB) {
        if (parentA.return) { a = b = parentA.return; continue; }
        break;
      }
      if (parentA.child === parentB.child) {
        for (let child = parentA.child; child; child = child.sibling) {
          if (child === a) return fiber;
          if (child === b) return alternate;
        }
        return fiber;
      }
      if (a.return !== b.return) { a = parentA; b = parentB; continue; }
      let found = false;
      for (let child = parentA.child; child && !found; child = child.sibling) {
        if (child === a) { found = true; a = parentA; b = parentB; } else if (child === b) { found = true; b = parentA; a = parentB; }
      }
      for (let child = parentB.child; child && !found; child = child.sibling) {
        if (child === a) { found = true; a = parentB; b = parentA; } else if (child === b) { found = true; b = parentB; a = parentA; }
      }
      if (!found) return fiber;
    }
    if (a.tag !== 3 || !a.stateNode) return fiber;
    return a.stateNode.current === a ? fiber : alternate;
  }

  function propsOf(el, test, depth = 12) {
    const key = el && Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
    for (let f = key && current(el[key]), i = 0; f && i < depth; f = f.return && current(f.return), i++) {
      const p = f.memoizedProps;
      if (p && typeof p === 'object' && test(p)) return p;
    }
    return null;
  }

  P.react = { propsOf };
})();
