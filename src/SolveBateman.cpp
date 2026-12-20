#include "SolveBateman.h"

#include <algorithm>
#include <cmath>
#include <stdexcept>

namespace bateman {

namespace {

using Matrix = std::vector<std::vector<double>>;

Matrix multiply(const Matrix& x, const Matrix& y) {
    const std::size_t n = x.size();
    Matrix r(n, std::vector<double>(n, 0.0));
    for (std::size_t i = 0; i < n; ++i)
        for (std::size_t k = 0; k < n; ++k)
            if (x[i][k] != 0.0)
                for (std::size_t j = 0; j < n; ++j) r[i][j] += x[i][k] * y[k][j];
    return r;
}

// Below this relative gap the closed form is no longer trusted (see the
// "near-equal" test: at a gap of 1e-7 it already loses ~9 digits).
constexpr double kClosedFormMinGap = 1e-3;
constexpr double kMaxCancellation = 1e4;

}  // namespace

double minRelativeGap(const std::vector<double>& lambdas) {
    double gap = 1.0;
    for (std::size_t i = 0; i < lambdas.size(); ++i)
        for (std::size_t j = i + 1; j < lambdas.size(); ++j) {
            const double big = std::max(std::fabs(lambdas[i]), std::fabs(lambdas[j]));
            const double g = big == 0.0 ? 0.0 : std::fabs(lambdas[i] - lambdas[j]) / big;
            gap = std::min(gap, g);
        }
    return gap;
}

std::vector<double> batemanClosedForm(const std::vector<double>& lambdas, double n0, double t,
                                      double* worstCancellation) {
    if (minRelativeGap(lambdas) < 1e-12)
        throw std::domain_error("Bateman closed form: two decay constants are equal");

    const std::size_t n = lambdas.size();
    std::vector<double> out(n, 0.0);
    double parentProduct = 1.0;  // l1 * ... * l(k-1)
    double worst = 1.0;
    for (std::size_t k = 0; k < n; ++k) {
        double sum = 0.0, sumAbs = 0.0;
        for (std::size_t i = 0; i <= k; ++i) {
            double denom = 1.0;
            for (std::size_t j = 0; j <= k; ++j)
                if (j != i) denom *= lambdas[j] - lambdas[i];
            const double term = std::exp(-lambdas[i] * t) / denom;
            sum += term;
            sumAbs += std::fabs(term);
        }
        // sum |terms| / |sum|: how many times bigger the pieces are than the
        // answer. Rounding error is about eps times this.
        if (sumAbs > 0.0) worst = std::max(worst, sum == 0.0 ? 1e300 : sumAbs / std::fabs(sum));
        out[k] = n0 * parentProduct * sum;
        parentProduct *= lambdas[k];
    }
    if (worstCancellation) *worstCancellation = worst;
    return out;
}

std::vector<double> matrixExponential(const std::vector<double>& lambdas, double n0, double t) {
    const std::size_t n = lambdas.size();
    if (n == 0) return {};

    // M = A t, lower bidiagonal.
    Matrix m(n, std::vector<double>(n, 0.0));
    for (std::size_t i = 0; i < n; ++i) {
        m[i][i] = -lambdas[i] * t;
        if (i > 0) m[i][i - 1] = lambdas[i - 1] * t;
    }

    // Scale so ||M / 2^s||_1 <= 1/2, where a short Taylor series is accurate.
    double norm = 0.0;
    for (std::size_t j = 0; j < n; ++j) {
        double col = 0.0;
        for (std::size_t i = 0; i < n; ++i) col += std::fabs(m[i][j]);
        norm = std::max(norm, col);
    }
    int s = 0;
    if (norm > 0.5) s = static_cast<int>(std::ceil(std::log2(norm / 0.5)));
    const double scale = std::ldexp(1.0, -s);
    for (auto& row : m)
        for (double& v : row) v *= scale;

    // exp(B) = sum B^k / k!  (|B| <= 1/2, so 20 terms is far below 1e-16)
    Matrix e(n, std::vector<double>(n, 0.0));
    Matrix term(n, std::vector<double>(n, 0.0));
    for (std::size_t i = 0; i < n; ++i) e[i][i] = term[i][i] = 1.0;
    for (int k = 1; k <= 20; ++k) {
        term = multiply(term, m);
        for (std::size_t i = 0; i < n; ++i)
            for (std::size_t j = 0; j < n; ++j) {
                term[i][j] /= k;
                e[i][j] += term[i][j];
            }
    }
    // exp(M) = exp(B)^(2^s). Every entry of exp(B) is >= 0 here, so the
    // squarings add no cancellation.
    for (int k = 0; k < s; ++k) e = multiply(e, e);

    std::vector<double> out(n);
    for (std::size_t i = 0; i < n; ++i) out[i] = n0 * std::max(0.0, e[i][0]);
    return out;
}

std::vector<double> solve(const std::vector<double>& lambdas, double n0, double t) {
    if (minRelativeGap(lambdas) < kClosedFormMinGap) return matrixExponential(lambdas, n0, t);
    double cancellation = 1.0;
    auto out = batemanClosedForm(lambdas, n0, t, &cancellation);
    // Above 1e4, fewer than ~12 significant digits survive: use the
    // matrix exponential instead (typical at very early times).
    if (cancellation > kMaxCancellation) return matrixExponential(lambdas, n0, t);
    return out;
}

std::vector<double> lambdasOf(const std::vector<Nucleus>& chain) {
    std::vector<double> l;
    l.reserve(chain.size());
    for (const auto& nu : chain) l.push_back(nu.lambda());
    return l;
}

}  // namespace bateman
