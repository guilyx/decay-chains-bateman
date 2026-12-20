#include "Simulation.h"

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <stdexcept>

#include "NumericalMethod.h"
#include "SolveBateman.h"

namespace bateman {

std::optional<Method> parseMethod(std::string_view name) {
    if (name == "auto") return Method::Auto;
    if (name == "closed") return Method::Closed;
    if (name == "expm") return Method::Expm;
    if (name == "rk4") return Method::Rk4;
    return std::nullopt;
}

std::string_view methodName(Method m) {
    switch (m) {
        case Method::Auto: return "auto";
        case Method::Closed: return "closed";
        case Method::Expm: return "expm";
        case Method::Rk4: return "rk4";
    }
    return "?";
}

std::vector<double> timeGrid(const TimeGrid& grid) {
    if (!(grid.tMax > 0) || grid.points < 2)
        throw std::invalid_argument("need t-max > 0 and points >= 2");
    std::vector<double> ts{0.0};
    ts.reserve(static_cast<std::size_t>(grid.points) + 1);
    const double t0 = std::min(1.0, grid.tMax / grid.points);
    for (int k = 0; k < grid.points; ++k) {
        const double f = static_cast<double>(k) / (grid.points - 1);  // 0 .. 1
        ts.push_back(grid.linear ? (k + 1) * grid.tMax / grid.points
                                 : t0 * std::pow(grid.tMax / t0, f));
    }
    return ts;
}

std::vector<std::vector<double>> simulate(std::span<const double> lambdas, double n0,
                                          std::span<const double> times, Method method) {
    std::vector<std::vector<double>> rows;
    rows.reserve(times.size());
    const double lambdaMax = lambdas.empty() ? 0.0 : std::ranges::max(lambdas);
    std::vector<double> state(lambdas.size(), 0.0);
    if (!state.empty()) state[0] = n0;
    double tPrev = 0.0;
    for (const double t : times) {
        switch (method) {
            case Method::Auto: rows.push_back(solve(lambdas, n0, t)); break;
            case Method::Closed: rows.push_back(batemanClosedForm(lambdas, n0, t)); break;
            case Method::Expm: rows.push_back(matrixExponential(lambdas, n0, t)); break;
            case Method::Rk4: {
                const double dt = t - tPrev;
                if (dt > 0) {
                    const auto steps = std::max<std::int64_t>(
                        1,
                        static_cast<std::int64_t>(std::ceil(dt * lambdaMax / kRk4StepTimesLambda)));
                    state = rk4Advance(lambdas, std::move(state), dt, steps);
                }
                rows.push_back(state);
                tPrev = t;
                break;
            }
        }
    }
    return rows;
}

}  // namespace bateman
