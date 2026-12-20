#ifndef BATEMAN_SIMULATION_H
#define BATEMAN_SIMULATION_H

#include <cstdint>
#include <optional>
#include <span>
#include <string_view>
#include <vector>

namespace bateman {

enum class Method : std::uint8_t { Auto, Closed, Expm, Rk4 };

[[nodiscard]] std::optional<Method> parseMethod(std::string_view name);
[[nodiscard]] std::string_view methodName(Method m);

struct TimeGrid {
    double tMax = 100 * 365.25 * 86400.0;  // 100 years, in seconds
    int points = 400;
    bool linear = false;
};

// t = 0, then `points` times up to tMax (log-spaced from min(1 s, tMax/points)
// unless linear). Throws std::invalid_argument for tMax <= 0 or points < 2.
[[nodiscard]] std::vector<double> timeGrid(const TimeGrid& grid);

// RK4 keeps h * lambda_max at or below this.
inline constexpr double kRk4StepTimesLambda = 0.1;

// One row of abundances per time. RK4 marches from row to row; the other
// methods evaluate each time independently.
[[nodiscard]] std::vector<std::vector<double>> simulate(std::span<const double> lambdas, double n0,
                                                        std::span<const double> times,
                                                        Method method);

}  // namespace bateman

#endif
