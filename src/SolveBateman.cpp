#include "SolveBateman.h"

#include <algorithm>
#include <cmath>
#include <cstddef>
#include <limits>
#include <ranges>
#include <stdexcept>

namespace bateman {

namespace {

// A dense n x n matrix in one vector (row-major). Chains are short (< 20).
class Matrix {
public:
    explicit Matrix(std::size_t n) : n_(n), v_(n * n, 0.0) {}
    static Matrix identity(std::size_t n) {
        Matrix m(n);
        for (std::size_t i = 0; i < n; ++i) m(i, i) = 1.0;
        return m;
    }
    [[nodiscard]] std::size_t size() const { return n_; }
    double& operator()(std::size_t i, std::size_t j) { return v_[i * n_ + j]; }
    [[nodiscard]] double operator()(std::size_t i, std::size_t j) const { return v_[i * n_ + j]; }
    Matrix& operator*=(double s) {
        for (double& x : v_) x *= s;
        return *this;
    }
    Matrix& operator/=(double s) {
        for (double& x : v_) x /= s;
        return *this;
    }
    Matrix& operator+=(const Matrix& o) {
        for (std::size_t k = 0; k < v_.size(); ++k) v_[k] += o.v_[k];
        return *this;
    }
    friend Matrix operator*(const Matrix& x, const Matrix& y) {
        const std::size_t n = x.n_;
        Matrix r(n);
        for (std::size_t i = 0; i < n; ++i)
            for (std::size_t k = 0; k < n; ++k)
                if (const double xik = x(i, k); xik != 0.0)
                    for (std::size_t j = 0; j < n; ++j) r(i, j) += xik * y(k, j);
        return r;
    }
    // Largest absolute column sum (the 1-norm).
    [[nodiscard]] double norm1() const {
        double best = 0.0;
        for (std::size_t j = 0; j < n_; ++j) {
            double col = 0.0;
            for (std::size_t i = 0; i < n_; ++i) col += std::fabs((*this)(i, j));
            best = std::max(best, col);
        }
        return best;
    }

private:
    std::size_t n_;
    std::vector<double> v_;
};

}  // namespace

double minRelativeGap(std::span<const double> lambdas) {
    double gap = 1.0;
    for (std::size_t i = 0; i < lambdas.size(); ++i)
        for (std::size_t j = i + 1; j < lambdas.size(); ++j) {
            const double big = std::max(std::fabs(lambdas[i]), std::fabs(lambdas[j]));
            const double g = big == 0.0 ? 0.0 : std::fabs(lambdas[i] - lambdas[j]) / big;
            gap = std::min(gap, g);
        }
    return gap;
}

ClosedForm batemanClosedFormDetailed(std::span<const double> lambdas, double n0, double t) {
    if (minRelativeGap(lambdas) < 1e-12)
        throw std::domain_error("Bateman closed form: two decay constants are equal");

    const std::size_t n = lambdas.size();
    ClosedForm out{.n = Abundances(n, 0.0), .cancellation = 1.0};
    double parentProduct = 1.0;  // l1 * ... * l(k-1)
    for (std::size_t k = 0; k < n; ++k) {
        double sum = 0.0;
        double sumAbs = 0.0;
        for (std::size_t i = 0; i <= k; ++i) {
            double denom = 1.0;
            for (std::size_t j = 0; j <= k; ++j)
                if (j != i) denom *= lambdas[j] - lambdas[i];
            const double term = std::exp(-lambdas[i] * t) / denom;
            sum += term;
            sumAbs += std::fabs(term);
        }
        // How many times bigger the pieces are than the answer. Rounding
        // error is about eps times this.
        if (sumAbs > 0.0)
            out.cancellation =
                std::max(out.cancellation, sum == 0.0 ? std::numeric_limits<double>::infinity()
                                                      : sumAbs / std::fabs(sum));
        out.n[k] = n0 * parentProduct * sum;
        parentProduct *= lambdas[k];
    }
    return out;
}

Abundances batemanClosedForm(std::span<const double> lambdas, double n0, double t) {
    return batemanClosedFormDetailed(lambdas, n0, t).n;
}

Abundances matrixExponential(std::span<const double> lambdas, double n0, double t) {
    const std::size_t n = lambdas.size();
    if (n == 0) return {};

    // M = A t, lower bidiagonal.
    Matrix m(n);
    for (std::size_t i = 0; i < n; ++i) {
        m(i, i) = -lambdas[i] * t;
        if (i > 0) m(i, i - 1) = lambdas[i - 1] * t;
    }

    // Scale so ||M / 2^s||_1 <= 1/2, where a short Taylor series is accurate.
    const double norm = m.norm1();
    const int s = norm > 0.5 ? static_cast<int>(std::ceil(std::log2(norm / 0.5))) : 0;
    m *= std::ldexp(1.0, -s);

    // exp(B) = sum B^k / k!  (|B| <= 1/2, so 20 terms is far below 1e-16)
    Matrix e = Matrix::identity(n);
    Matrix term = Matrix::identity(n);
    for (int k = 1; k <= 20; ++k) {
        term = term * m;
        term /= static_cast<double>(k);  // divide: x * (1/k) rounds differently
        e += term;
    }
    // exp(M) = exp(B)^(2^s). Every entry of exp(B) is >= 0 here, so the
    // squarings add no cancellation, but each one compounds rounding.
    for (int k = 0; k < s; ++k) e = e * e;

    Abundances out(n);
    for (std::size_t i = 0; i < n; ++i) out[i] = n0 * std::max(0.0, e(i, 0));
    return out;
}

Abundances solve(std::span<const double> lambdas, double n0, double t) {
    // Below a 1e-3 gap the closed form is no longer trusted: at a gap of 1e-7
    // it already loses ~9 digits (see the "near-equal" test).
    if (minRelativeGap(lambdas) < kClosedFormMinGap) return matrixExponential(lambdas, n0, t);
    auto closed = batemanClosedFormDetailed(lambdas, n0, t);
    // Above 1e4, fewer than ~12 significant digits survive: use the matrix
    // exponential instead. On the radon chain that's the deep members and the
    // stable end while they are still tiny: the first ~25 days for Pb-206.
    if (closed.cancellation > kMaxCancellation) return matrixExponential(lambdas, n0, t);
    return std::move(closed.n);
}

std::vector<double> lambdasOf(std::span<const Nucleus> chain) {
    auto view = chain | std::views::transform(&Nucleus::lambda);
    return {view.begin(), view.end()};
}

}  // namespace bateman
