# GNM Head v4 identity tier assets

These files extend the official GNM Head v4 browser bundle's classic 10 identity components to the full 253-row linear identity basis used by `src/gnm-head-tiers.js`.

- Upstream model: <https://github.com/google/GNM> (GNM Head v4, Apache-2.0; licence copy in `../LICENSE.gnm.txt`)
- Derived weights source: `google/gnm-v4` `v4_0/gnm_head.npz` from Hugging Face
- `gnm_identity_tiers.json` — trimmed from the local `gnm_with_pics` Studio manifest: names, groups, tier order, segments, quantisation scales and four-joint identity basis
- `gnm_identity_extra_32.bin` — +22 official rows (slots 10–31: eye_002 + head_005..head_025)
- `gnm_identity_extra_96.bin` — +64 official rows (slots 32–95: head_026..head_089)
- `gnm_identity_extra_253.bin` — +157 official rows (slots 96–252: rest of head, teeth and eye identity)

The first ten slots are the classic browser bundle selection, so existing 10-value vectors remain valid zero-padded prefixes. The optional local Studio sculpt (`gnm_detail_basis.bin`) and eye-surface controls from `gnm_with_pics` are **not** part of these identity tiers and are not used by GNM Essence.
