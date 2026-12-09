"""Decode each ordinary PNG exactly once, only after both browsers closed."""
import hashlib
import json
import pathlib
import sys
import numpy as np
from PIL import Image

out = pathlib.Path(sys.argv[1]).resolve()
result = json.loads((out / 'result.json').read_text())
plan = json.loads((out / 'plan.json').read_text())
with (out / 'compare.started.json').open('x') as fence:
    json.dump({'identitySha256': result['identitySha256'], 'attempt': 1, 'oneDecodePerPng': True}, fence)
    fence.write('\n')
assert result['allBrowsersClosed'] is True and result['serverClosed'] is True
assert result['sourceUnchanged'] is True and result['executionComplete'] is True
assert not result['fatalErrors'] and not result['closureErrors']
assert len(result['arms']) == 2
decoded = {}
manifest = []
for arm in result['arms']:
    assert arm['browserClosed'] is True and arm['complete'] is True
    assert not any(arm[k] for k in ['pageErrors', 'requestFailures', 'httpErrors', 'unexpectedRequests', 'errors'])
    assert len(arm['frames']) == len(plan['cases'])
    for frame in arm['frames']:
        p = out / frame['png']['file']
        data = p.read_bytes()
        assert hashlib.sha256(data).hexdigest() == frame['png']['sha256']
        with Image.open(p) as image:
            assert image.size == (1280, 720)
            rgba = np.asarray(image.convert('RGBA')).copy()
        decoded[(arm['label'], frame['id'])] = rgba
        manifest.append({'arm': arm['label'], 'id': frame['id'], 'file': frame['png']['file'], 'sha256': frame['png']['sha256'], 'decodeCount': 1})

def difference(a, b):
    delta = np.abs(a.astype(np.int16) - b.astype(np.int16))
    return {'pixels': int(a.shape[0] * a.shape[1]), 'changedPixels': int(np.count_nonzero(np.any(delta != 0, axis=2))),
            'maxChannelDelta': int(delta.max()), 'alphaChangedPixels': int(np.count_nonzero(delta[:, :, 3])),
            'maxAlphaDelta': int(delta[:, :, 3].max())}

pairs = []
for case in plan['cases']:
    d = difference(decoded[('A', case['id'])], decoded[('B', case['id'])])
    pairs.append({'id': case['id'], **d, 'passed': d['changedPixels'] == 0 and d['maxChannelDelta'] == 0 and d['alphaChangedPixels'] == 0 and d['maxAlphaDelta'] == 0})
controls = []
for arm in ['A', 'B']:
    positive = difference(decoded[(arm, '05')], decoded[(arm, '11-pointer-positive')])
    restore = difference(decoded[(arm, '05')], decoded[(arm, '12-neutral-restore')])
    controls.append({'arm': arm, 'positive': positive, 'positivePassed': positive['changedPixels'] > 0,
                     'restore': restore, 'restorePassed': restore['changedPixels'] == 0 and restore['maxChannelDelta'] == 0})
report = {'version': 1, 'scope': 'isolated Photos DPR1 full ordinary PNG RGBA only', 'decodeManifest': manifest,
          'fullRgbaPairs': pairs, 'controls': controls, 'maskOrRoiExclusions': False,
          'passed': len(pairs) == 12 and all(p['passed'] for p in pairs) and all(c['positivePassed'] and c['restorePassed'] for c in controls),
          'performanceQualified': False, 'nativeDpr2Or3Qualified': False, 'fullFilmQualified': False, 'physical60FpsQualified': False}
(out / 'pixel-comparison.json').write_text(json.dumps(report, indent=2) + '\n')
print(json.dumps({'passed': report['passed'], 'pairs': len(pairs), 'failedPairs': [p for p in pairs if not p['passed']], 'controls': controls}, indent=2))
sys.exit(0 if report['passed'] else 1)
