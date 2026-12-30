# Reflection: source-reported SCI and modeled estimates

**Date:** 2026-12-26
**Context:** issue [#63](https://github.com/mgifford/open-susty-scans/issues/63)
and PR [#64](https://github.com/mgifford/open-susty-scans/pull/64), merged as
`621df0e`. The Impact Framework feed is still empty; no live IF report was
published.

## A fallback changed the name of the number

The parser used one `sciScore` field for a source `sci` value, then for
operational carbon, then for estimated carbon. A modeled 0.18 and an explicit
SCI of 0.18 therefore produced the same "SCI Score" cell. Two different claims
looked like agreement.

The fix keeps the modeled estimate as `modeledEstimateGrams` with its method
(`modeledEstimateMethod` and the readable method label) and leaves `sciScore`
for a finite, non-negative source `sci` value. A modeled estimate says it is
not an SCI result. SCI 1.1.0 requires operational and embodied terms, scope
and a functional unit; treating embodied carbon as 0 does not meet that bar.

**Reflection:** a fallback is useful, but it must change the label as well as
the number. If one field can come from three different methods, readers cannot
tell which claim they are looking at.

## Absent, zero, invalid and legacy are four different states

They now produce different output:

- missing `sci` becomes `sciStatus: not-calculated` and displays "Not calculated";
- explicit `sci: 0` is kept as a source-reported zero that needs validation;
- invalid, negative or unknown values are marked `invalid`, are not scored, and
  keep their raw value;
- legacy rows without the new fields render with a "source not recorded" label.

**Reflection:** a truthy fallback (`||`) can turn a real zero into missing data,
and a nullish fallback (`??`) to another quantity can turn an estimate into a
source-reported value. The status names the uncertainty instead of hiding it
inside a number.

## Every output is part of the measurement contract

`usedDirectSciValue` existed in the parsed summary, but the feed dropped it and
the HTML ignored `normalizationNote`. A correct parser could still have
produced a misleading dashboard. The fix updates the summary JSON, feed item,
issue Markdown and HTML rows together. Each scenario is tested in all three
rendered forms.

**Reflection:** a field that no output says is what it is, is not yet useful.
When a meaning changes, follow it through the feed and every renderer, and
leave old rows readable instead of rewriting their history.

## Keep verification at the size of the claim

The tests use offline fixtures and pass on Node v24.22.3 (`npm test`: 6 pass,
0 fail). `impact:build` runs with the committed feed and confirms `items: 0`.
There is no live Impact Framework result, no automated accessibility check,
and no real source-reported SCI to validate. The dashboard still says "No
Impact Framework reports published yet."

**Reflection:** a green fixture test establishes the reporting distinction, not
that a live report is correct. The next real IF run is the place to review a
source value, including any zero, in context.

## What remains

- Review a real IF output when the first report exists; validate any
  source-reported value, especially zero, before treating it as reliable.
- Keep the export and reporting fields clear if a future engine supplies an
  embodied-carbon term, scope or functional unit.
- Decide whether a candidate source-reported SCI without those terms should
  remain only a source value rather than be presented as an SCI result.
