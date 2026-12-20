#!/usr/bin/env python3
"""Plot the CSV printed by `bateman` (atoms per nuclide over time).

    ./build/bateman | python3 scripts/plot.py -o docs/radon222.png
    python3 scripts/plot.py out.csv --activity -o activity.png

Needs matplotlib. Log-log axes: the chain spans minutes to decades.
"""

from __future__ import annotations

import argparse
import csv
import sys

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

# Ink & Iris surfaces (guilyx/branding) + a categorical palette validated for
# colour-vision deficiency on this surface, assigned in chain order.
BG, PANEL, LINE, HEAD, BODY, MUTED = "#0d0e12", "#15171d", "#252833", "#e4e6ec", "#a5aab8", "#7c8291"
SERIES = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"]

YEAR = 365.25 * 86400
TICKS = [
    (60, "1 min"),
    (3600, "1 h"),
    (86400, "1 d"),
    (30 * 86400, "1 mo"),
    (YEAR, "1 y"),
    (10 * YEAR, "10 y"),
    (100 * YEAR, "100 y"),
]


def read(stream):
    rows = list(csv.reader(stream))
    header, data = rows[0], [[float(x) for x in r] for r in rows[1:] if r]
    cols = list(zip(*data))
    return header[1:], cols[0], cols[1:]


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("csv", nargs="?", help="bateman output (default: stdin)")
    p.add_argument("-o", "--output", default="decay.png")
    p.add_argument("--floor", type=float, default=1.0, help="hide values below this (default 1 atom)")
    p.add_argument("--title", default="Radon-222 decay chain, 10\u2078 atoms of Rn-222 at t = 0")
    args = p.parse_args()

    if args.csv:
        with open(args.csv, newline="") as f:
            names, t, series = read(f)
    else:
        names, t, series = read(sys.stdin)
    if len(names) > len(SERIES):
        sys.exit(f"plot.py: {len(names)} nuclides, palette has {len(SERIES)}")

    fig, ax = plt.subplots(figsize=(10, 5.6), dpi=200, facecolor=BG)
    ax.set_facecolor(PANEL)
    placed: list[tuple[float, float]] = []
    for name, ys, color in zip(names, series, SERIES):
        pts = [(x, y) for x, y in zip(t, ys) if x > 0 and y >= args.floor]
        if not pts:
            continue
        xs, vs = zip(*pts)
        ax.plot(xs, vs, color=color, lw=2, label=name, solid_capstyle="round")
        # Direct label at the peak (or at the end for the stable product).
        i = max(range(len(vs)), key=vs.__getitem__)
        # Put the label below the peak if it would land on an earlier label.
        below = any(abs(xs[i] / px - 1) < 1.5 and abs(vs[i] / pv - 1) < 1.5 for px, pv in placed)
        placed.append((xs[i], vs[i]))
        ax.annotate(
            name,
            (xs[i], vs[i]),
            xytext=(4, -14 if below else 6),
            textcoords="offset points",
            color=HEAD,
            fontsize=8.5,
        )

    ax.set_xscale("log")
    ax.set_yscale("log")
    ax.set_ylim(args.floor, max(max(s) for s in series) * 4)
    ax.set_xlim(left=min(x for x in t if x > 0))
    ax.set_xticks([v for v, _ in TICKS], [s for _, s in TICKS])
    ax.set_xlabel("time since t = 0 (log scale)", color=BODY)
    ax.set_ylabel("atoms (log scale)", color=BODY)
    ax.tick_params(colors=MUTED, which="both")
    ax.grid(True, which="major", color=LINE, lw=0.8)
    for s in ax.spines.values():
        s.set_color(LINE)
    ax.set_title(args.title, color=HEAD, loc="left", fontsize=12, pad=12)
    leg = ax.legend(
        loc="upper center", bbox_to_anchor=(0.5, -0.16), ncol=len(names), frameon=False, fontsize=8.5
    )
    for text in leg.get_texts():
        text.set_color(BODY)
    fig.tight_layout()
    fig.savefig(args.output, facecolor=BG)
    print(f"wrote {args.output}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
