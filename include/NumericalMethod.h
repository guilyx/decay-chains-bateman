#ifndef BATEMAN_NUMERICALMETHOD_H
#define BATEMAN_NUMERICALMETHOD_H

#include <vector>

namespace bateman {

// The ODE route: integrate dN/dt = A N with classic 4th-order Runge-Kutta,
// all members advanced together, `steps` equal steps from 0 to t.
// Explicit RK4 is only stable when h * max(lambda) < ~2.78, and only accurate
// well below that, so stiff chains need many steps (or an implicit method).
std::vector<double> rk4(const std::vector<double>& lambdas, double n0, double t, long steps);

// Same, starting from any state n: advance it by dt in `steps` equal steps.
std::vector<double> rk4Advance(const std::vector<double>& lambdas, std::vector<double> n, double dt,
                               long steps);

}  // namespace bateman

#endif
