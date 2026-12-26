/**
 * Human-readable parameter schema for the official GNM Body / GNM Head browser
 * bundles. Labels and ranges mirror the bundles' own browser widgets:
 * identity/expression PCs use -3..3 at 0.05 steps, except Head tongue mean.
 *
 * `kind: "identity"` writes the solver's identity vector. `kind: "expression"`
 * is an offset added to the live mocap expression (GNM's expression vectors are
 * linear PC coefficients, so adding an offset is a valid expression control).
 */

function range(count, label, start = 0, min = -3, max = 3, step = 0.05) {
  return Array.from({ length: count }, (_, i) => ({
    index: start + i, label: `${label} ${i + 1}`, min, max, step,
  }));
}

const BONE_LABELS = [
  "Spine length", "Neck length", "Shoulder width", "Upper arm length",
  "Forearm length", "Hip width", "Thigh length", "Shin length",
];

const HEAD_EXPR_RANGES = (() => {
  const items = [];
  for (let i = 0; i < 5; i++) items.push({ index: i, label: `Left eye ${i + 1}`, min: -3, max: 3, step: 0.05 });
  for (let i = 0; i < 5; i++) items.push({ index: 5 + i, label: `Right eye ${i + 1}`, min: -3, max: 3, step: 0.05 });
  for (let i = 0; i < 5; i++) items.push({ index: 10 + i, label: `Lower face ${i + 1}`, min: -3, max: 3, step: 0.05 });
  items.push({ index: 15, label: "Tongue mean", min: -0.5, max: 1.5, step: 0.05 });
  for (let i = 0; i < 4; i++) items.push({ index: 16 + i, label: `Tongue ${i + 1}`, min: -3, max: 3, step: 0.05 });
  items.push({ index: 20, label: "Pupil dilation", min: -3, max: 3, step: 0.05 });
  return items;
})();

const BODY_EXPR_LABELS = (() => {
  const items = [];
  for (let i = 0; i < 4; i++) items.push({ index: i, label: `Left eye ${i + 1}`, min: -3, max: 3, step: 0.05 });
  for (let i = 0; i < 4; i++) items.push({ index: 4 + i, label: `Right eye ${i + 1}`, min: -3, max: 3, step: 0.05 });
  for (let i = 0; i < 5; i++) items.push({ index: 8 + i, label: `Lower face ${i + 1}`, min: -3, max: 3, step: 0.05 });
  items.push({ index: 13, label: "Tongue mean", min: -3, max: 3, step: 0.05 });
  items.push({ index: 14, label: "Tongue 1", min: -3, max: 3, step: 0.05 });
  items.push({ index: 15, label: "Pupils", min: -3, max: 3, step: 0.05 });
  return items;
})();

export const PARAM_GROUPS = {
  head: [
    { kind: "identity", title: "Head shape", items: range(5, "Head PC", 0) },
    { kind: "identity", title: "Teeth", items: range(3, "Teeth PC", 5) },
    { kind: "identity", title: "Eyeballs", items: range(2, "Eyeball PC", 8) },
    { kind: "expression", title: "Left eye", tip: "Expression offset, added to mocap", items: HEAD_EXPR_RANGES.slice(0, 5) },
    { kind: "expression", title: "Right eye", tip: "Expression offset, added to mocap", items: HEAD_EXPR_RANGES.slice(5, 10) },
    { kind: "expression", title: "Lower face", tip: "Expression offset, added to mocap", items: HEAD_EXPR_RANGES.slice(10, 15) },
    { kind: "expression", title: "Tongue", tip: "Expression offset, added to mocap", items: HEAD_EXPR_RANGES.slice(15, 20) },
    { kind: "expression", title: "Pupil", tip: "Expression offset, added to mocap", items: HEAD_EXPR_RANGES.slice(20) },
  ],
  body: [
    { kind: "identity", title: "Skeleton", items: range(8, "Skel PC", 0) },
    {
      kind: "identity", title: "Bone scale",
      items: BONE_LABELS.map((label, i) => ({ index: 8 + i, label, min: -3, max: 3, step: 0.05 })),
    },
    { kind: "identity", title: "Body build", items: range(8, "Body PC", 16) },
    { kind: "identity", title: "Face build", items: range(10, "Face PC", 24) },
    { kind: "identity", title: "Hands", items: range(8, "Hand PC", 34) },
    { kind: "expression", title: "Expression", tip: "Expression offset, added to mocap", items: BODY_EXPR_LABELS },
  ],
};

export const PARAM_COUNTS = {
  head: { identity: 10, expression: 21 },
  body: { identity: 42, expression: 16 },
};

/**
 * Approximate Head identity ↔ Body Face-build fit.
 *
 * The two official models do not share an identity basis: Head uses 10
 * identities (5 skin + 3 teeth + 2 eyes) while Body's interactive face subset
 * is 10 "Face build" PCs (Body identity indices 24..33). Offline, we evaluated
 * both solvers at ±1 for every PC, matched 3,117 sampled Head skin vertices to
 * nearest Body skin vertices (mean nearest distance 1.2 mm; 12,466 Head skin
 * and 32,522 Body skin vertices), and solved ridge-regularised least squares
 * for the best linear one-unit transfer in each direction.
 *
 * `headToBody` rows are Body Face-build PCs; columns are Head identity PCs.
 * `bodyToHead` rows are Head identity PCs; columns are Body Face-build PCs.
 * Teeth/eyes have no Body Face-build counterpart and map through as zero.
 * Fit is intentionally conservative: it never changes skeleton, body build or
 * hand PC values. Residual error on a one-unit shape PC is still substantial
 * (Head→Body ≈ 97–100%, Body→Head ≈ 98–100% residual of target RMS), because
 * the spaces barely overlap; it is a best-effort transfer, not an exact match.
 */
export const FACE_SYNC = {
  bodyFaceStart: 24,
  headToBody: [
    [-0.8684, 0.3457, -0.2561, -0.1570, -0.2693, 0, 0, 0, 0, 0],
    [-0.1875, -0.1566, 0.5841, 0.1916, -0.5255, 0, 0, 0, 0, 0],
    [-0.2461, -0.6762, 0.0285, -0.1159, -0.0693, 0, 0, 0, 0, 0],
    [-0.2894, -0.1233, 0.3057, 0.0709, 0.6019, 0, 0, 0, 0, 0],
    [0.1445, 0.3303, -0.1201, 0.3853, 0.2109, 0, 0, 0, 0, 0],
    [0.1071, 0.1274, 0.1213, -0.6209, -0.0869, 0, 0, 0, 0, 0],
    [0.0749, 0.1566, -0.2617, -0.0358, -0.3460, 0, 0, 0, 0, 0],
    [-0.0965, -0.1070, -0.1612, -0.0142, -0.0001, 0, 0, 0, 0, 0],
    [0.0306, -0.1339, -0.1164, -0.0914, -0.0021, 0, 0, 0, 0, 0],
    [0.0902, 0.1445, 0.0912, 0.2598, -0.1027, 0, 0, 0, 0, 0],
  ],
  bodyToHead: [
    [-0.0095, -0.0028, -0.0022, -0.0016, 0.0015, -0.0004, 0.0004, -0.0002, 0.0000, 0.0003],
    [0.0066, -0.0048, -0.0082, -0.0009, 0.0030, 0.0010, 0.0008, -0.0004, -0.0005, 0.0004],
    [-0.0178, 0.0346, 0.0035, 0.0121, -0.0062, 0.0067, -0.0070, -0.0028, -0.0026, 0.0014],
    [-0.0134, 0.0139, -0.0069, -0.0021, 0.0159, -0.0248, 0.0009, 0.0004, -0.0025, 0.0059],
    [-0.0315, -0.0467, -0.0068, 0.0327, 0.0089, -0.0004, -0.0136, 0.0007, -0.0007, -0.0028],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  ],
};

const BY_KEY = new Map();
for (const [actor, groups] of Object.entries(PARAM_GROUPS)) {
  for (const group of groups) {
    for (const item of group.items) BY_KEY.set(`${actor}:${group.kind}:${item.index}`, item);
  }
}

const HEAD_TIER_DEFS = new Map();
let headTierGroups = [];
const EXTRA_TIER_GROUPS = [
  ["head", "Extra head shape"],
  ["eyes", "Extra eye components"],
  ["teeth", "Extra teeth & bite"],
];

/**
 * Add the optional GNM Head v4 extended identity components (indices 10..252)
 * to the shared parameter definitions. Core labels/ranges remain untouched.
 * These definition rows exist for all tiers; the UI hides rows above the
 * active tier's dimension so values survive tier switches.
 */
export function registerHeadTierDefinitions(manifest) {
  HEAD_TIER_DEFS.clear();
  const buckets = new Map(EXTRA_TIER_GROUPS.map(([group]) => [group, []]));
  for (let index = 10; index < manifest.names.length; index++) {
    const group = manifest.groups[index];
    const bucket = buckets.get(group);
    if (!bucket) continue;
    const name = String(manifest.names[index]);
    const match = /^([a-z]+)_(\d+)$/.exec(name);
    const prefix = group === "head" ? "Head" : group === "eyes" ? "Eye" : "Teeth";
    const label = match ? `${prefix} ${String(Number(match[2]) + 1).padStart(3, "0")}` : name;
    const definition = { index, label, min: -3, max: 3, step: 0.05 };
    bucket.push(definition);
    HEAD_TIER_DEFS.set(index, definition);
  }
  headTierGroups = EXTRA_TIER_GROUPS.map(([group, title]) => ({
    kind: "identity", title, extra: true, open: false, items: buckets.get(group),
  })).filter((group) => group.items.length);
}

/** Core groups with the optional extended identity groups inserted before expression controls. */
export function parameterGroupsFor(actor) {
  if (actor !== "head" || !headTierGroups.length) return PARAM_GROUPS[actor];
  const groups = PARAM_GROUPS.head;
  const expressionStart = groups.findIndex((group) => group.kind === "expression");
  if (expressionStart < 0) return [...groups, ...headTierGroups];
  return [
    ...groups.slice(0, expressionStart),
    ...headTierGroups,
    ...groups.slice(expressionStart),
  ];
}

export function parameterDefinition(actor, kind, index) {
  if (actor === "head" && kind === "identity") {
    const extra = HEAD_TIER_DEFS.get(Number(index));
    if (extra) return extra;
  }
  return BY_KEY.get(`${actor}:${kind}:${Number(index)}`) || null;
}
