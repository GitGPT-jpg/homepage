#!/usr/bin/env python3
"""Post-close trace interpretation. Python retains integer frame/flow IDs.

This reports thread overlap, not a causal or exclusive CPU/GPU cost verdict.
No browser, image, GPU or external network access is used.
"""
import json
import math
import re
import sys
from collections import defaultdict
from pathlib import Path
from statistics import median


def finite(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def union_ms(intervals):
    total = 0.0
    previous = None
    for start, end in sorted(intervals):
        if previous is None:
            previous = [start, end]
        elif start <= previous[1]:
            previous[1] = max(previous[1], end)
        else:
            total += previous[1] - previous[0]
            previous = [start, end]
    if previous:
        total += previous[1] - previous[0]
    return total / 1000


def identifiers(event):
    values = {}
    for key in ('id', 'id2', 'bind_id', 'scope'):
        if key in event:
            values[key] = event[key]
    def walk(value, prefix='args', depth=0):
        if depth > 7 or not isinstance(value, dict):
            return
        for key, item in value.items():
            label = prefix + '.' + key
            if re.search(r'(frame|flow|surface|layer_tree|routing|trace_id|sequence|token)', key, re.I):
                if isinstance(item, (str, int, float, bool)) or item is None:
                    values[label] = item
            if isinstance(item, dict):
                walk(item, label, depth+1)
    walk(event.get('args', {}))
    return values


def main():
    out = Path(sys.argv[1])
    page = json.loads((out/'page-evidence.json').read_text())
    raw = json.loads((out/'trace.json').read_text())
    events = raw.get('traceEvents') if isinstance(raw, dict) else raw
    if not isinstance(events, list):
        raise ValueError('Raw JSON has no complete traceEvents array')
    names, process_names, threads = {}, {}, {}
    categories = defaultdict(int)
    for event in events:
        categories[str(event.get('cat', ''))] += 1
        if event.get('ph') == 'M':
            name = event.get('args', {}).get('name')
            if event.get('name') == 'process_name':
                process_names[event.get('pid')] = name
            elif event.get('name') == 'thread_name':
                threads[(event.get('pid'), event.get('tid'))] = name
    markers = {row['name']: row for row in page.get('markers', [])}
    matches_by_pid = defaultdict(lambda: defaultdict(list))
    for event in events:
        name = event.get('name')
        if name in markers and finite(event.get('ts')):
            matches_by_pid[event.get('pid')][name].append(event)
    ranked = sorted(matches_by_pid, key=lambda pid: len(matches_by_pid[pid]), reverse=True)
    pid = ranked[0] if ranked else None
    tie = len(ranked) > 1 and len(matches_by_pid[ranked[0]]) == len(matches_by_pid[ranked[1]])
    chosen = matches_by_pid[pid] if pid is not None else {}
    missing = [name for name in markers if name not in chosen]
    ambiguous = [name for name, group in chosen.items() if len({e['ts'] for e in group}) != 1]
    offsets = [group[0]['ts']/1000 - markers[name]['pageMs'] for name, group in chosen.items()]
    offset = median(offsets) if offsets else None
    residual = max((abs(value-offset) for value in offsets), default=None)
    required = ['film-end-render-return', 'profile-assigned', 'original-release-scheduled',
                'original-release-fired', 'dispose-begin', 'dispose-end', 'opening-remove-end',
                'opening-removal-observed']
    required_present = {label: any(name.endswith(':'+label) and name in chosen for name in markers) for label in required}
    clock_ok = bool(markers and not missing and not ambiguous and not tie and
                    residual is not None and residual <= 1 and all(required_present.values()))
    clock = {'qualified': clock_ok, 'rendererPid': pid, 'pageToTraceOffsetMs': offset,
             'maximumResidualMs': residual, 'residualLimitMs': 1, 'pageMarkerCount': len(markers),
             'matchedMarkerCount': len(chosen), 'missing': missing, 'ambiguous': ambiguous,
             'ambiguousRendererPid': tie, 'requiredLifecycleMarkers': required_present,
             'relation': 'trace_ts_microseconds / 1000 = page_performance_mark_startTime_ms + offset',
             'notGpuTime': True}
    profile = page.get('profile') or {}
    samples = profile.get('samples') or []
    glass_samples = [s for s in samples if finite(s.get('t')) and 7.55 <= s['t'] < 9.73]
    worst_glass = max(glass_samples, key=lambda s: s.get('ms', -1), default=None)
    worst_all = max(samples, key=lambda s: s.get('ms', -1), default=None)
    renders = page.get('renders', [])
    association = {'originalWorstGlassSample': worst_glass, 'originalWorstOverallSample': worst_all,
                   'allOriginalGlassSamples': glass_samples, 'previousSubmittedRender': None,
                   'followingSubmittedRender': None, 'submissionBracket': None,
                   'interpretation': 'sample.t precedes the next tick advance; submission begin-to-begin is a diagnostic bracket, not an exact replacement for the original rAF timestamp interval',
                   'presentedFrameCausalJoin': 'unresolved; the analyzer preserves IDs but does not validate an end-to-end presented-frame/GPU join'}
    if worst_glass:
        matches = [i for i, r in enumerate(renders) if finite(r.get('t')) and abs(r['t']-worst_glass['t']) < 1e-8]
        if len(matches) == 1 and matches[0]+1 < len(renders):
            before, after = renders[matches[0]], renders[matches[0]+1]
            association['previousSubmittedRender'], association['followingSubmittedRender'] = before, after
            if clock_ok:
                association['submissionBracket'] = {
                    'startTraceUs': (before['enteredAt']+offset)*1000,
                    'endTraceUs': (after['enteredAt']+offset)*1000,
                    'submissionDeltaMs': after['enteredAt']-before['enteredAt'],
                    'originalRafDeltaMs': worst_glass.get('ms')}
    spans, pairs, unmatched, reordered_threads = [], defaultdict(list), [], []
    for index, event in enumerate(events):
        phase, ts = event.get('ph'), event.get('ts')
        key = (event.get('pid'), event.get('tid'))
        if phase == 'X' and finite(ts) and finite(event.get('dur')) and event['dur'] >= 0:
            spans.append((ts, ts+event['dur'], index, event))
        elif phase in ('B', 'E') and finite(ts):
            pairs[key].append((index, event))
    for key, values in pairs.items():
        ordered = sorted(values, key=lambda item: (item[1]['ts'], item[0]))
        if [i for i, _ in values] != [i for i, _ in ordered]:
            reordered_threads.append({'pid': key[0], 'tid': key[1], 'eventCount': len(values)})
        stack = []
        for index, event in ordered:
            ts = event['ts']
            if event['ph'] == 'B':
                stack.append((index, event))
            elif not stack:
                unmatched.append({'kind': 'end-without-begin', 'eventIndex': index, 'pid': key[0], 'tid': key[1]})
            else:
                begin_index, begin = stack.pop()
                mismatched = bool(event.get('name') and begin.get('name') and event['name'] != begin['name'])
                if not mismatched and ts >= begin['ts']:
                    spans.append((begin['ts'], ts, begin_index, begin))
                else:
                    unmatched.append({'kind': 'invalid-or-name-mismatched-duration-pair', 'beginIndex': begin_index, 'endIndex': index})
        unmatched.extend({'kind': 'begin-without-end-at-capture-boundary', 'eventIndex': i} for i, _ in stack)
    bracket = association['submissionBracket']
    overlap, grouped = [], defaultdict(list)
    if bracket:
        lo, hi = bracket['startTraceUs'], bracket['endTraceUs']
        for begin, end, index, event in spans:
            if end <= lo or begin >= hi:
                continue
            key = (event.get('pid'), event.get('tid'), event.get('cat', ''))
            grouped[key].append((max(begin, lo), min(end, hi)))
            overlap.append({'eventIndex': index, 'name': event.get('name'), 'category': event.get('cat'),
                            'pid': event.get('pid'), 'tid': event.get('tid'),
                            'processName': process_names.get(event.get('pid')),
                            'threadName': threads.get((event.get('pid'), event.get('tid'))),
                            'startTraceUs': begin, 'endTraceUs': end, 'durationMs': (end-begin)/1000,
                            'reportedThreadTimestampUs': event.get('tts'), 'reportedThreadDurationUs': event.get('tdur'),
                            'overlapMs': (min(end, hi)-max(begin, lo))/1000, 'identifiers': identifiers(event)})
        visible_events = [{'eventIndex': i, 'event': e} for i, e in enumerate(events)
                          if finite(e.get('ts')) and lo <= e['ts'] <= hi]
        (out/'glass-bracket-events.json').write_text(json.dumps(visible_events, ensure_ascii=False, separators=(',', ':'))+'\n')
    thread_totals = [{'pid': key[0], 'tid': key[1], 'category': key[2],
                      'processName': process_names.get(key[0]), 'threadName': threads.get(key[:2]),
                      'nonOverlappingWallSpanMs': union_ms(values), 'spanCount': len(values),
                      'isExclusiveCpuOrGpuTime': False} for key, values in grouped.items()]
    result = {'version': 'glass-trace54-analysis-v1', 'traceEventCount': len(events),
              'clock': clock, 'association': association,
              'processes': [{'pid': key, 'name': value} for key, value in process_names.items()],
              'threads': [{'pid': key[0], 'tid': key[1], 'name': value} for key, value in threads.items()],
              'categories': dict(categories), 'durationPairBoundaryIssues': unmatched,
              'durationPairOrdering': {'policy': 'stable timestamp sort within each pid/tid, preserving original indices', 'reorderedThreads': reordered_threads},
              'glassBracketThreadCategoryWallSpans': sorted(thread_totals, key=lambda r: r['nonOverlappingWallSpanMs'], reverse=True),
              'longestGlassBracketSpans': sorted(overlap, key=lambda row: row['overlapMs'], reverse=True)[:100],
              'originalStrict60Gate': profile.get('performanceGate'), 'originalAllSceneStats': profile.get('scenes'),
              'originalDrawCpuStats': profile.get('drawCpuMs'),
              'observationQualified': clock_ok and bool(worst_glass) and bracket is not None,
              'causalAttribution': 'unresolved until raw frame/flow identifiers and trace semantics are reviewed',
              'performanceQualified': False, 'physicalGpuQualified': False, 'releaseQualified': False,
              'limitations': ['Trace and observers add overhead; no FPS delta against ordinary CI is valid.',
                              'Wall-span unions per thread/category prevent nested double-counting within that group, but are not CPU self time and must not be summed across groups as exclusive cost.',
                              'Async spans/queue observation delay are not converted to GPU execution time.',
                              'Absent trace events do not prove a pipeline component was idle.',
                              'Raw integer IDs are preserved in Python; no end-to-end presented-frame join is asserted.']}
    (out/'analysis.json').write_text(json.dumps(result, ensure_ascii=False, indent=2)+'\n')
    print(json.dumps({'traceEventCount': len(events), 'clockQualified': clock_ok,
                      'observationQualified': result['observationQualified'], 'worstGlass': worst_glass,
                      'causalAttribution': result['causalAttribution'], 'releaseQualified': False}))
    return 0 if result['observationQualified'] else 1


if __name__ == '__main__':
    try:
        raise SystemExit(main())
    except Exception as error:
        if len(sys.argv) > 1:
            destination = Path(sys.argv[1])/'analysis-failure.json'
            destination.write_text(json.dumps({'error': repr(error), 'observationQualified': False,
                                                'releaseQualified': False}, indent=2)+'\n')
        raise
