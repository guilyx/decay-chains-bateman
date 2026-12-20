#ifndef BATEMAN_SOLVEBATEMAN_H
#define BATEMAN_SOLVEBATEMAN_H

#include <span>
#include <vector>

#include "Nucleus.h"

namespace bateman {

// A linear chain 1 -> 2 -> ... -> n with N1(0) = n0 and every daughter at 0.
//   dN1/dt = -l1 N1
//   dNi/dt =  l(i-1) N(i-1) - li Ni
// All functions return {N1(t), ..., Nn(t)}. lambdas are in 1/s, 0 = stable.
using Abundances = std::vector<double>;

struct ClosedForm {
    Abundances n;
    // max over members of sum|terms| / |sum|: 1 = no cancellation, infinity
    // when the terms cancel exactly (t = 0). About log10(cancellation) of the
    // 16 significant digits are lost.
    double cancellation = 1.0;
};

// The textbook Bateman (1910) closed form:
//   Nn(t) = n0 * l1...l(n-1) * sum_i exp(-li t) / prod_{j != i} (lj - li)
// Divides by (lj - li): throws std::domain_error when two decay constants are
// equal (relative gap below 1e-12), and loses precision when they are close.
[[nodiscard]] ClosedForm batemanClosedFormDetailed(std::span<const double> lambdas, double n0,
                                                   double t);
[[nodiscard]] Abundances batemanClosedForm(std::span<const double> lambdas, double n0, double t);

// exp(A t) n0 for the chain's bidiagonal matrix A, by scaling and squaring a
// Taylor series. No division by (lj - li), so equal decay constants are fine.
[[nodiscard]] Abundances matrixExponential(std::span<const double> lambdas, double n0, double t);

// What the program uses: the closed form when every pair of decay constants
// is well separated and its sum doesn't cancel badly, the matrix exponential
// otherwise.
[[nodiscard]] Abundances solve(std::span<const double> lambdas, double n0, double t);

// When solve() leaves the closed form (see SolveBateman.cpp for why).
inline constexpr double kClosedFormMinGap = 1e-3;
inline constexpr double kMaxCancellation = 1e4;

// Smallest relative gap |li - lj| / max(li, lj) over all pairs (1 if n < 2).
[[nodiscard]] double minRelativeGap(std::span<const double> lambdas);

[[nodiscard]] std::vector<double> lambdasOf(std::span<const Nucleus> chain);

}  // namespace bateman

#endif
