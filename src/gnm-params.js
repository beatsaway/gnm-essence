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

const BY_KEY = new Map();
for (const [actor, groups] of Object.entries(PARAM_GROUPS)) {
  for (const group of groups) {
    for (const item of group.items) BY_KEY.set(`${actor}:${group.kind}:${item.index}`, item);
  }
}

export function parameterDefinition(actor, kind, index) {
  return BY_KEY.get(`${actor}:${kind}:${Number(index)}`) || null;
}

