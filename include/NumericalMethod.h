#ifndef BATEMAN_NUMERICALMETHOD_H
#define BATEMAN_NUMERICALMETHOD_H

#include <cstdint>
#include <span>
#include <vector>

namespace bateman {

// The ODE route: integrate dN/dt = A N with classic 4th-order Runge-Kutta,
// all members advanced together, `steps` equal steps from 0 to t.
// Explicit RK4 is only stable when h * max(lambda) < ~2.78, and only accurate
// well below that, so stiff chains need many steps (or an implicit method).
[[nodiscard]] std::vector<double> rk4(std::span<const double> lambdas, double n0, double t,
                                      std::int64_t steps);

// Same, starting from any state n: advance it by dt in `steps` equal steps.
[[nodiscard]] std::vector<double> rk4Advance(std::span<const double> lambdas, std::vector<double> n,
                                             double dt, std::int64_t steps);

// Counts below this many atoms are set to 0 (see rk4Advance: subnormals).
inline constexpr double kRk4Floor = 1e-200;

}  // namespace bateman

#endif
