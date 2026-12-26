# Official GNM Head browser bundle (local copy)

Downloaded from Google's official GNM site for local hosting so gnm_v4 startup
does not wait on slow external CDN requests:

- <https://google.github.io/GNM/head/assets/model/gnm_data.js> (6,595,625 bytes)
- <https://google.github.io/GNM/head/assets/sec5_widget.js> (76,628 bytes)

Source repository: <https://github.com/google/GNM> · Apache-2.0 (see the licence
copy in `../body/LICENSE.gnm.txt` and the upstream project).

`gnm_data.js` provides the statistical GNM Head mesh/solver data (`window.GNM_DATA`);
`sec5_widget.js` provides `GNMSec5Demo`, the evaluation helpers used by our GNM
Head adapter. They are unchanged from Google's published browser bundle.

Local Three.js r134 scripts are in `../../vendor/` (three.js, OrbitControls and
GLTFLoader, all MIT, copied from the jsDelivr npm package `three@0.134.0`).

## Optional identity tiers

`identity-tiers/` adds the full official GNM Head v4 linear identity basis as
lazily loaded extra rows (22 + 64 + 157 = 243 extra rows, appended after the
browser bundle's classic ten). Source: official GNM Head v4 weights
(`google/gnm-v4`, Apache-2.0), prepared by the local `gnm_with_pics` Studio
build. See `identity-tiers/README.md` for the row layout. No local sculpt/detail
rows are included; these assets only extend identity.
