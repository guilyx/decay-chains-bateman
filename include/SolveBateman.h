#ifndef BATEMAN_SOLVEBATEMAN_H
#define BATEMAN_SOLVEBATEMAN_H

#include <vector>

#include "Nucleus.h"

namespace bateman {

// A linear chain 1 -> 2 -> ... -> n with N1(0) = n0 and every daughter at 0.
//   dN1/dt = -l1 N1
//   dNi/dt =  l(i-1) N(i-1) - li Ni
// All functions return {N1(t), ..., Nn(t)}. lambdas are in 1/s, 0 = stable.

// The textbook Bateman (1910) closed form:
//   Nn(t) = n0 * l1...l(n-1) * sum_i exp(-li t) / prod_{j != i} (lj - li)
// Divides by (lj - li): throws std::domain_error when two decay constants are
// equal (relative gap below 1e-12), and loses precision when they are close.
// It also cancels large terms at early times; if worstCancellation is given it
// receives max over members of sum|terms| / |sum| (1 = no cancellation).
std::vector<double> batemanClosedForm(const std::vector<double>& lambdas, double n0, double t,
                                      double* worstCancellation = nullptr);

// exp(A t) n0 for the chain's bidiagonal matrix A, by scaling and squaring a
// Taylor series. No division by (lj - li), so equal decay constants are fine.
std::vector<double> matrixExponential(const std::vector<double>& lambdas, double n0, double t);

// What the program uses: the closed form when every pair of decay constants
// is well separated and its sum doesn't cancel badly, the matrix exponential
// otherwise.
std::vector<double> solve(const std::vector<double>& lambdas, double n0, double t);

// Smallest relative gap |li - lj| / max(li, lj) over all pairs (1 if n < 2).
double minRelativeGap(const std::vector<double>& lambdas);

std::vector<double> lambdasOf(const std::vector<Nucleus>& chain);

}  // namespace bateman

#endif
