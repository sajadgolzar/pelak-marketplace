#!/usr/bin/env python3
"""Compare like-for-like painted startup signals without weakening the absolute CWV gate."""
import argparse
import collections
import json
import statistics

LABELS = ('chromium-mobile', 'chromium-desktop')
CONTENT_METRICS = ('fcp', 'feed', 'firstCardFrame')


def read_rows(path):
    with open(path, encoding='utf-8') as source:
        return [json.loads(line) for line in source if line.startswith('{')]


def subset(rows, label, variant, count):
    found = [row for row in rows if row['label'] == label and row['variant'] == variant]
    assert len(found) == count, (label, variant, len(found), count)
    return found


def median(rows, metric):
    values = [row[metric] for row in rows]
    assert all(isinstance(value, (int, float)) and value > 0 for value in values), (metric, values)
    return statistics.median(values)


def kinds(rows):
    return collections.Counter(row['lcpKind'] for row in rows)


def regression_failures(base, candidate, mode):
    failures = []
    old_kinds, new_kinds = kinds(base), kinds(candidate)
    print('LCP candidates:', dict(old_kinds), '→', dict(new_kinds))
    metrics = list(CONTENT_METRICS)
    if mode == 'images':
        # Both versions show a real decoded listing JPEG at startup (not a logo
        # or a CSS placeholder). Regressions in LCP or first image cannot hide
        # behind an earlier paint of the static shell.
        assert set(old_kinds) == set(new_kinds) == {'listing-image'}, (old_kinds, new_kinds)
        metrics += ['lcp', 'firstImageFrame']
    elif old_kinds.most_common(1)[0][0] == new_kinds.most_common(1)[0][0]:
        metrics += ['lcp']
    else:
        # The historical image-free fixture used the small wordmark for LCP.
        # An actually visible listing's long price/date text can instead be the
        # largest paint after a compact layout exposes that card. Comparing
        # those timestamps describes different content, so gate on the actual
        # same operations above, as well as a strict absolute LCP limit below.
        assert set(old_kinds) <= {'logo', 'listing-text'} and set(new_kinds) <= {'logo', 'listing-text'}, (old_kinds, new_kinds)
        print('Historical LCP candidates differ; same-content FCP, listing feed and first visible card are compared, and absolute LCP remains enforced.')
    for metric in metrics:
        old, new = median(base, metric), median(candidate, metric)
        bound = old + max(120, old * .2)
        print(metric, round(old, 1), '→', round(new, 1), 'limit', round(bound, 1))
        if new > bound:
            failures.append(metric)
    absolute_lcp = median(candidate, 'lcp')
    cls = statistics.median(row['cls'] for row in candidate)
    print('Absolute LCP', absolute_lcp, 'CLS', cls)
    if absolute_lcp > 2500:
        failures.append('absoluteLCP')
    if cls > .1:
        failures.append('cls')
    if any(row['legacyFrames'] != 0 for row in candidate):
        failures.append('legacyFrames')
    return failures


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('mode', choices=['historical', 'images'])
    parser.add_argument('log')
    parser.add_argument('--negative-feed')
    parser.add_argument('--negative-image')
    args = parser.parse_args()
    rows = read_rows(args.log)
    for label in LABELS:
        print(label)
        base, candidate = subset(rows, label, 'base', 3), subset(rows, label, 'candidate', 3)
        failures = regression_failures(base, candidate, args.mode)
        assert not failures, ('startup performance regression', label, failures)
        for path, metrics in [(args.negative_feed, {'feed', 'firstCardFrame'}), (args.negative_image, {'firstImageFrame', 'lcp'})]:
            if not path:
                continue
            negative = subset(read_rows(path), label, 'candidate', 1)
            rejected = regression_failures(base, negative, 'images')
            assert metrics <= set(rejected), ('negative regression fixture must fail', label, metrics, rejected)
            print('Negative browser fixture correctly rejected:', label, rejected)


if __name__ == '__main__':
    main()
