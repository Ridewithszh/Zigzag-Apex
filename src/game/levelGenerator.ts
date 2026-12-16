import { CircuitNode, ComplexityTier, Heading, LaneFeature, ZigzagLevel } from './types.ts';

export const MAX_LEVEL = 10000;

export const HARD_GAUNTLET_LEVELS: number[] = [
  450, 1200, 2100, 3200, 4400, 5600, 6800, 8000, 9100, 10000,
];

export const COMPLEXITY_TIERS: ComplexityTier[] = [
  {
    id: 1,
    name: 'Foundation Circuit',
    minLevel: 1,
    maxLevel: 100,
    mechanicsSummary: '90-degree zigzag turns, dual-lanes & early laser barriers',
  },
  {
    id: 2,
    name: 'Dual-Lane Matrix',
    minLevel: 101,
    maxLevel: 500,
    mechanicsSummary: 'High-speed lane weaving, switches & overdrive barriers',
  },
  {
    id: 3,
    name: 'Switch & Pulse Grid',
    minLevel: 501,
    maxLevel: 1500,
    mechanicsSummary: 'Multi-gate pressure switches & quantum portal warps',
  },
  {
    id: 4,
    name: 'Quantum Portals',
    minLevel: 1501,
    maxLevel: 3500,
    mechanicsSummary: 'Multi-island warps, rapid hairpins & dense hazards',
  },
  {
    id: 5,
    name: 'Hyper-Labyrinth',
    minLevel: 3501,
    maxLevel: 6500,
    mechanicsSummary: 'Relentless zigzag sequences & chained laser traps',
  },
  {
    id: 6,
    name: 'Apex Grandmaster',
    minLevel: 6501,
    maxLevel: 10000,
    mechanicsSummary: 'Maximum 3D circuit density, warps & overdrive gates',
  },
];

const HEADINGS: Heading[] = ['NE', 'SE', 'SW', 'NW'];

const HEADING_DELTA: Record<Heading, { dx: number; dy: number }> = {
  NE: { dx: 0, dy: -1 },
  SE: { dx: 1, dy: 0 },
  SW: { dx: 0, dy: 1 },
  NW: { dx: -1, dy: 0 },
};

function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seedStr: string): () => number {
  let a = hashString(seedStr) || 1;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getTierInfo(levelNumber: number): ComplexityTier {
  const clamped = Math.max(1, Math.min(MAX_LEVEL, Math.floor(levelNumber)));
  for (const tier of COMPLEXITY_TIERS) {
    if (clamped >= tier.minLevel && clamped <= tier.maxLevel) {
      return tier;
    }
  }
  return COMPLEXITY_TIERS[COMPLEXITY_TIERS.length - 1];
}

export function getDifficultyPercent(levelNumber: number): number {
  const clamped = Math.max(1, Math.min(MAX_LEVEL, Math.floor(levelNumber)));
  if (clamped === 1) return 28;
  if (clamped === MAX_LEVEL) return 100;
  // Steep "mostly hard" progression curve
  const linear = (clamped - 1) / (MAX_LEVEL - 1);
  const curved = Math.pow(linear, 0.42);
  return Math.max(28, Math.min(100, Math.round(28 + curved * 72)));
}

export function getTodayDateId(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDailyLevelNumber(dateId: string): number {
  const rng = createRng(`daily-level-${dateId}`);
  return 2400 + Math.floor(rng() * 7200);
}

function rotateHeading(h: Heading, side: 'LEFT' | 'RIGHT'): Heading {
  const idx = HEADINGS.indexOf(h);
  return HEADINGS[(idx + (side === 'RIGHT' ? 1 : 3)) % 4];
}

function getTurnSide(from: Heading, to: Heading): 'LEFT' | 'RIGHT' | undefined {
  if (from === to) return undefined;
  return rotateHeading(from, 'RIGHT') === to ? 'RIGHT' : 'LEFT';
}

export function generateLevel(levelNumber: number, customSeed?: string): ZigzagLevel {
  const clampedLevel = Math.max(1, Math.min(MAX_LEVEL, Math.floor(levelNumber)));
  const seed = customSeed ?? `zigzag-apex-lv-${clampedLevel}`;
  const rng = createRng(seed);
  const tier = getTierInfo(clampedLevel);
  const difficultyPercent = getDifficultyPercent(clampedLevel);
  const isMaxComplexity = clampedLevel >= 8500;

  // Steep "mostly hard" scale across 10,000 levels with deep endurance track length
  const norm = (clampedLevel - 1) / (MAX_LEVEL - 1);
  const nodeCount = Math.round(120 + Math.pow(norm, 0.48) * 300); // 120 nodes at Lv1 -> 420 nodes at Lv10,000
  const speedBase = Number((2.28 + Math.pow(norm, 0.56) * 2.02).toFixed(2)); // 2.28 -> 4.30 cells/sec (~52s to ~105s+ runs)

  const allowDualLane = clampedLevel >= 2;
  const allowLasers = clampedLevel >= 3;
  const allowPortals = clampedLevel >= 8;
  const allowSwitches = clampedLevel >= 10;
  const allowBoostPads = clampedLevel >= 12;
  const allowPulseBarriers = clampedLevel >= 20;

  // Number of portal islands (1 = continuous, up to 5 islands on deep high-level tracks)
  const portalIslands = !allowPortals
    ? 1
    : clampedLevel < 400
      ? 2
      : clampedLevel < 2000
        ? 3
        : clampedLevel < 5500
          ? 4
          : 5;

  const nodes: CircuitNode[] = [];
  const occupied = new Set<string>();

  let gx = 0;
  let gy = 0;
  let heading: Heading = 'SE';
  let island = 0;
  let straightRun = 0;
  let biasDx = 1;
  let biasDy = -1;

  // Divide nodes into islands so portals cleanly separate distinct spatial islands
  const islandBreakIndices = new Set<number>();
  for (let k = 1; k < portalIslands; k++) {
    islandBreakIndices.add(Math.floor((nodeCount * k) / portalIslands));
  }

  const turnFrequency = 0.28 + Math.pow(norm, 0.55) * 0.36; // higher levels turn more frequently

  const countOpenNeighbors = (cx: number, cy: number): number => {
    let open = 0;
    for (const h of HEADINGS) {
      const d = HEADING_DELTA[h];
      if (!occupied.has(`${cx + d.dx},${cy + d.dy}`)) open += 1;
    }
    return open;
  };

  for (let i = 0; i < nodeCount; i++) {
    occupied.add(`${gx},${gy}`);

    const isStart = i === 0;
    const isEnd = i === nodeCount - 1;
    let isPortalOut = islandBreakIndices.has(i - 1);
    let isPortalIn = islandBreakIndices.has(i);
    const nextIsPortalIn = islandBreakIndices.has(i + 1);

    let nextHeading: Heading = heading;
    if (!isEnd && !isPortalIn) {
      const mustConsiderTurn = straightRun >= (clampedLevel > 3000 ? 2 : 3);
      const canTurn = straightRun >= 1 && i > 1 && i < nodeCount - 2 && !nextIsPortalIn;

      const dStraight = HEADING_DELTA[heading];
      const sx = gx + dStraight.dx;
      const sy = gy + dStraight.dy;
      const straightFree =
        !occupied.has(`${sx},${sy}`) &&
        !occupied.has(`${gx + dStraight.dx * 2},${gy + dStraight.dy * 2}`) &&
        countOpenNeighbors(sx, sy) >= 2;

      const leftH = rotateHeading(heading, 'LEFT');
      const dLeft = HEADING_DELTA[leftH];
      const lx = gx + dLeft.dx;
      const ly = gy + dLeft.dy;
      const leftFree =
        !occupied.has(`${lx},${ly}`) &&
        !occupied.has(`${gx + dLeft.dx * 2},${gy + dLeft.dy * 2}`) &&
        countOpenNeighbors(lx, ly) >= 2;

      const rightH = rotateHeading(heading, 'RIGHT');
      const dRight = HEADING_DELTA[rightH];
      const rx = gx + dRight.dx;
      const ry = gy + dRight.dy;
      const rightFree =
        !occupied.has(`${rx},${ry}`) &&
        !occupied.has(`${gx + dRight.dx * 2},${gy + dRight.dy * 2}`) &&
        countOpenNeighbors(rx, ry) >= 2;

      const candidateHeadings: Heading[] = [];
      if (canTurn && (mustConsiderTurn || !straightFree || rng() < turnFrequency)) {
        if (leftFree) {
          candidateHeadings.push(leftH);
          if (dLeft.dx === biasDx || dLeft.dy === biasDy) candidateHeadings.push(leftH);
        }
        if (rightFree) {
          candidateHeadings.push(rightH);
          if (dRight.dx === biasDx || dRight.dy === biasDy) candidateHeadings.push(rightH);
        }
      }

      if (candidateHeadings.length > 0) {
        nextHeading = candidateHeadings[Math.floor(rng() * candidateHeadings.length)];
      } else if (straightFree) {
        nextHeading = heading;
      } else {
        // Fallback: pick any non-occupied neighbor, preferring ones with open exits
        const anyFree: Heading | undefined = [leftH, rightH, heading]
          .filter((h) => {
            const d = HEADING_DELTA[h];
            return !occupied.has(`${gx + d.dx},${gy + d.dy}`);
          })
          .sort((a, b) => {
            const da = HEADING_DELTA[a];
            const db = HEADING_DELTA[b];
            return countOpenNeighbors(gx + db.dx, gy + db.dy) - countOpenNeighbors(gx + da.dx, gy + da.dy);
          })[0];
        if (anyFree) {
          nextHeading = anyFree;
        } else {
          // Boxed in: cleanly warp via an automatic portal to fresh open space
          isPortalIn = true;
          islandBreakIndices.add(i);
          isPortalOut = false;
        }
      }
    }

    const requiresTurn = !isStart && !isEnd && !isPortalIn && !isPortalOut && nextHeading !== heading;
    const turnSide = requiresTurn ? getTurnSide(heading, nextHeading) : undefined;

    const dualLane =
      allowDualLane &&
      !isStart &&
      !isEnd &&
      !isPortalIn &&
      !isPortalOut &&
      !requiresTurn;

    const kind = isStart
      ? 'START'
      : isEnd
        ? 'END'
        : isPortalIn
          ? 'PORTAL_IN'
          : isPortalOut
            ? 'PORTAL_OUT'
            : requiresTurn
              ? 'TURN'
              : 'STRAIGHT';

    const checkpointStep = Math.max(18, Math.floor(nodeCount / 8));
    const isCheckpoint =
      !isStart && !isEnd && !isPortalIn && !isPortalOut && i % checkpointStep === 0 && !requiresTurn;

    nodes.push({
      index: i,
      gx,
      gy,
      island,
      kind,
      headingIn: heading,
      headingOut: nextHeading,
      dualLane,
      lanes: [{ type: 'NONE' }, { type: 'NONE' }],
      isCheckpoint,
      requiresTurn,
      turnSide,
    });

    if (isPortalIn) {
      // Jump to a fresh spatial island far enough from existing cells
      island += 1;
      biasDx = rng() > 0.5 ? 1 : -1;
      biasDy = rng() > 0.5 ? 1 : -1;
      let jumpX = gx + biasDx * 7;
      let jumpY = gy + biasDy * 7;
      while (occupied.has(`${jumpX},${jumpY}`)) {
        jumpX += biasDx * 2;
        jumpY += biasDy * 2;
      }
      gx = jumpX;
      gy = jumpY;
      heading = biasDx > 0 ? 'SE' : 'NW';
      straightRun = 0;
    } else if (!isEnd) {
      const delta = HEADING_DELTA[nextHeading];
      gx += delta.dx;
      gy += delta.dy;
      straightRun = nextHeading === heading ? straightRun + 1 : 0;
      heading = nextHeading;
    }
  }

  // Link portals cleanly
  let portalCount = 0;
  for (let i = 0; i < nodes.length - 1; i++) {
    if (nodes[i].kind === 'PORTAL_IN' && nodes[i + 1].kind === 'PORTAL_OUT') {
      portalCount += 1;
      nodes[i].portalId = portalCount;
      nodes[i].portalTargetIndex = i + 1;
      nodes[i + 1].portalId = portalCount;
      nodes[i + 1].portalTargetIndex = i;
    }
  }

  // Track guaranteed safe lane progression to guarantee 100% solvability
  const safeLane: (0 | 1)[] = new Array(nodes.length).fill(0);
  let curSafe: 0 | 1 = 0;
  const laneSwitchRate = 0.24 + norm * 0.24;
  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i].dualLane && rng() < laneSwitchRate) {
      curSafe = curSafe === 0 ? 1 : 0;
    }
    safeLane[i] = curSafe;
  }

  let gemCount = 0;
  let switchCount = 0;
  let barrierCount = 0;
  let availableGemsForBoost = 0;

  // Populate switches & matching locked laser gates strictly in causal order (same island, switch before gate)
  if (allowSwitches) {
    const desiredSwitches = Math.min(12, 1 + Math.floor(norm * 10.5));
    const candidateIndices = nodes
      .filter((n, idx) => n.dualLane && idx > 4 && idx < nodes.length - 8 && !n.isCheckpoint)
      .map((n) => n.index);

    const stepSize = Math.max(8, Math.floor(candidateIndices.length / (desiredSwitches + 1)));
    for (let s = 0; s < desiredSwitches; s++) {
      const switchIdx = candidateIndices[s * stepSize];
      const gateIdx = switchIdx !== undefined ? switchIdx + 5 + Math.floor(rng() * 5) : undefined;
      if (
        switchIdx !== undefined &&
        gateIdx !== undefined &&
        gateIdx < nodes.length - 2 &&
        nodes[switchIdx].island === nodes[gateIdx].island &&
        nodes[gateIdx].dualLane &&
        nodes[switchIdx].lanes[safeLane[switchIdx]].type === 'NONE' &&
        nodes[gateIdx].lanes[safeLane[gateIdx]].type === 'NONE'
      ) {
        switchCount += 1;
        nodes[switchIdx].lanes[safeLane[switchIdx]] = { type: 'SWITCH', gateId: switchCount };
        // Locked gate sits across BOTH lanes so hitting the switch is truly mandatory!
        nodes[gateIdx].lanes[0] = { type: 'LASER', gateId: switchCount };
        nodes[gateIdx].lanes[1] = { type: 'LASER', gateId: switchCount };
      }
    }
  }

  // Populate Gems, Standard Lane Lasers, Boost Pads, and Pulse Barriers
  const laserDensity = allowLasers ? 0.14 + norm * 0.24 : 0;
  const gemDensity = 0.24;
  const pulseDensity = allowPulseBarriers ? 0.06 + norm * 0.08 : 0;

  for (let i = 2; i < nodes.length - 2; i++) {
    const node = nodes[i];
    if (!node.dualLane || node.isCheckpoint) continue;

    const sLane = safeLane[i];
    const dangerLane: 0 | 1 = sLane === 0 ? 1 : 0;

    // Place Pulse Barrier only if player has already collected >= 3 gems since last barrier
    if (
      availableGemsForBoost >= 3 &&
      node.lanes[0].type === 'NONE' &&
      node.lanes[1].type === 'NONE' &&
      rng() < pulseDensity
    ) {
      node.lanes[0] = { type: 'PULSE_BARRIER' };
      node.lanes[1] = { type: 'PULSE_BARRIER' };
      barrierCount += 1;
      availableGemsForBoost = 0;
      continue;
    }

    // Place single-lane Laser obstacle on the non-safe lane
    if (
      node.lanes[dangerLane].type === 'NONE' &&
      node.lanes[sLane].type === 'NONE' &&
      rng() < laserDensity
    ) {
      node.lanes[dangerLane] = { type: 'LASER' };
    }

    // Place Boost Pad or Gem on the safe lane
    if (node.lanes[sLane].type === 'NONE') {
      if (allowBoostPads && rng() < 0.08) {
        node.lanes[sLane] = { type: 'BOOST_PAD' };
      } else if (rng() < gemDensity) {
        node.lanes[sLane] = { type: 'GEM' };
        gemCount += 1;
        availableGemsForBoost += 1;
      }
    }
  }

  return {
    levelNumber: clampedLevel,
    seed,
    tier,
    difficultyPercent,
    isMaxComplexity,
    speedBase,
    nodeCount: nodes.length,
    nodes,
    gemCount,
    switchCount,
    portalCount,
    barrierCount,
  };
}
