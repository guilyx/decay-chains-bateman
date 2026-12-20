#include "NumericalMethod.h"

#include <cmath>
#include <cstddef>
#include <stdexcept>

namespace bateman {

namespace {

// d = dN/dt at n: parent feeds child, every member decays.
void derivative(std::span<const double> l, std::span<const double> n, std::span<double> d) {
    for (std::size_t i = 0; i < n.size(); ++i) {
        d[i] = -l[i] * n[i];
        if (i > 0) d[i] += l[i - 1] * n[i - 1];
    }
}

}  // namespace

std::vector<double> rk4(std::span<const double> lambdas, double n0, double t, std::int64_t steps) {
    std::vector<double> n(lambdas.size(), 0.0);
    if (!n.empty()) n[0] = n0;
    return rk4Advance(lambdas, std::move(n), t, steps);
}

std::vector<double> rk4Advance(std::span<const double> lambdas, std::vector<double> n, double dt,
                               std::int64_t steps) {
    if (steps < 1) throw std::invalid_argument("rk4: steps must be >= 1");
    if (n.size() != lambdas.size()) throw std::invalid_argument("rk4: size mismatch");
    const double h = dt / static_cast<double>(steps);
    const std::size_t m = n.size();
    std::vector<double> k1(m), k2(m), k3(m), k4(m), y(m);  // allocated once, not per step
    for (std::int64_t s = 0; s < steps; ++s) {
        derivative(lambdas, n, k1);
        for (std::size_t i = 0; i < m; ++i) y[i] = n[i] + h / 2 * k1[i];
        derivative(lambdas, y, k2);
        for (std::size_t i = 0; i < m; ++i) y[i] = n[i] + h / 2 * k2[i];
        derivative(lambdas, y, k3);
        for (std::size_t i = 0; i < m; ++i) y[i] = n[i] + h * k3[i];
        derivative(lambdas, y, k4);
        for (std::size_t i = 0; i < m; ++i) {
            n[i] += h / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
            // A member that has decayed away would otherwise sink into
            // subnormal floats (< 2.2e-308), which are ~100x slower to compute
            // with: 6e8 s of radon went from 0.5 s to 12 s. 1e-200 atoms is 0.
            if (std::fabs(n[i]) < kRk4Floor) n[i] = 0.0;
        }
    }
    return n;
}

}  // namespace bateman
