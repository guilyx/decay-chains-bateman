// Checks the solvers against values worked out by hand. Run with `ctest`.
#include <gtest/gtest.h>

#include <cmath>
#include <numbers>
#include <sstream>
#include <stdexcept>
#include <vector>

#include "NumericalMethod.h"
#include "Reader.h"
#include "Simulation.h"
#include "SolveBateman.h"

using namespace bateman;

namespace {

constexpr double kLn2 = std::numbers::ln2;

// |got - want| <= rel * |want|
testing::AssertionResult RelNear(const char* gotExpr, const char* wantExpr, const char* /*rel*/,
                                 double got, double want, double rel) {
    const double err = std::fabs(got - want);
    if (err <= rel * std::fabs(want) + 1e-300) return testing::AssertionSuccess();
    return testing::AssertionFailure()
           << gotExpr << " = " << got << ", want " << wantExpr << " = " << want
           << " (relative error " << err / std::fabs(want) << ", allowed " << rel << ")";
}
#define EXPECT_REL(got, want, rel) EXPECT_PRED_FORMAT3(RelNear, got, want, rel)

std::vector<double> radonLambdas() { return lambdasOf(readChainFile(BATEMAN_DEFAULT_CHAIN)); }

}  // namespace

// Parent T1/2 = 10 h, daughter T1/2 = 5 h, stable granddaughter. At t = 10 h:
//   N1 = N0 / 2
//   N2 = N0 l1/(l2 - l1) (e^-l1t - e^-l2t) = N0 * 1 * (1/2 - 1/4) = N0 / 4
//   N3 = N0 - N1 - N2 = N0 / 4
TEST(HandComputed, TwoMemberChainAllSolvers) {
    const double h = 3600.0;
    const std::vector<double> l{kLn2 / (10 * h), kLn2 / (5 * h), 0.0};
    const double n0 = 1000.0;
    const double t = 10 * h;
    for (const auto& n : {batemanClosedForm(l, n0, t), matrixExponential(l, n0, t), solve(l, n0, t),
                          rk4(l, n0, t, 2000)}) {
        EXPECT_REL(n[0], 500.0, 1e-9);
        EXPECT_REL(n[1], 250.0, 1e-9);
        EXPECT_REL(n[2], 250.0, 1e-9);
    }
}

// l1 = l2 = l: the textbook formula divides by zero. The limit is
//   N2 = N0 (l t) e^-lt,  N3 = N0 (l t)^2 / 2 e^-lt.  At l t = 1: N0/e, N0/(2e).
TEST(EqualDecayConstants, ClosedFormThrowsOthersGiveTheLimit) {
    const double l = 1e-3;
    const double t = 1000.0;
    const std::vector<double> chain{l, l, l};
    EXPECT_THROW((void)batemanClosedForm(chain, 1.0, t), std::domain_error);

    const double e = std::numbers::e;
    for (const auto& n :
         {matrixExponential(chain, 1.0, t), solve(chain, 1.0, t), rk4(chain, 1.0, t, 1000)}) {
        EXPECT_REL(n[0], 1.0 / e, 1e-12);
        EXPECT_REL(n[1], 1.0 / e, 1e-12);
        EXPECT_REL(n[2], 1.0 / (2 * e), 1e-12);
    }
}

// l2 = l1 (1 + 1e-7): the closed form is legal but subtracts nearly equal
// numbers and divides by a tiny gap. solve() must notice and switch.
TEST(EqualDecayConstants, NearlyEqualFallsBackToMatrixExponential) {
    const double l = 1e-3;
    const double t = 1000.0;
    const std::vector<double> chain{l, l * (1 + 1e-7)};
    const auto reference = rk4(chain, 1.0, t, 20000);
    const auto closed = batemanClosedForm(chain, 1.0, t);
    const auto robust = solve(chain, 1.0, t);
    EXPECT_REL(robust[1], reference[1], 1e-12);
    // The closed form is visibly worse (about 1e-9 relative instead of 1e-16).
    EXPECT_GT(std::fabs(closed[1] - reference[1]), std::fabs(robust[1] - reference[1]));
    RecordProperty("closed_form_rel_error",
                   std::to_string(std::fabs(closed[1] - reference[1]) / reference[1]));
}

// Rn-222: T1/2 = 3.8235 d. After one half-life, half remains; after two, a quarter.
TEST(Radon, HalfLife) {
    const auto chain = readChainFile(BATEMAN_DEFAULT_CHAIN);
    ASSERT_EQ(chain.size(), 8U);
    EXPECT_EQ(chain.front().label(), "Rn-222");
    EXPECT_TRUE(chain.back().isStable());
    const auto l = lambdasOf(chain);
    const double half = 3.8235 * 86400.0;
    EXPECT_REL(chain.front().halfLife(), half, 1e-12);
    EXPECT_REL(solve(l, 1e8, half)[0], 0.5e8, 1e-12);
    EXPECT_REL(solve(l, 1e8, 2 * half)[0], 0.25e8, 1e-12);
    EXPECT_REL(matrixExponential(l, 1e8, half)[0], 0.5e8, 1e-12);
}

// A chain ending in a stable nuclide never loses atoms: sum N_i = N0. (The
// 2019 version drifted by up to ~0.04 %.) The closed form and the matrix
// exponential must agree. Nothing may go negative (the closed form alone gives
// -6e-11 at t = 0). The matrix exponential squares its result s times (s ~ 25
// at 95 years) and each squaring compounds rounding: its total drifts ~1e-9.
TEST(Radon, ConservationAndAgreement) {
    const auto l = radonLambdas();
    for (const double t : {0.0, 1.0, 600.0, 3600.0, 86400.0, 3e6, 3e8, 3e9}) {
        SCOPED_TRACE(t);
        const auto a = batemanClosedForm(l, 1e8, t);
        const auto b = matrixExponential(l, 1e8, t);
        for (const double v : solve(l, 1e8, t)) EXPECT_GE(v, 0.0);
        double sa = 0;
        double sb = 0;
        for (std::size_t i = 0; i < a.size(); ++i) {
            sa += a[i];
            sb += b[i];
            if (b[i] > 1e-3) {
                EXPECT_REL(a[i], b[i], 1e-6);
            }
        }
        EXPECT_REL(sa, 1e8, 1e-12);
        EXPECT_REL(sb, 1e8, 1e-8);
    }
}

// Transient equilibrium: once Po-218 (3 min) has caught up with Rn-222 (3.8 d),
// A_Po / A_Rn = l_Po / (l_Po - l_Rn), just above 1.
TEST(Radon, TransientEquilibrium) {
    const auto l = radonLambdas();
    const auto n = solve(l, 1e8, 86400.0);
    EXPECT_REL((l[1] * n[1]) / (l[0] * n[0]), l[1] / (l[1] - l[0]), 1e-9);
}

// Very early on, the k-th member grows like N0 l1...l(k-1) t^(k-1) / (k-1)!.
// The closed form gets this by cancelling large terms and is left with
// rounding noise around 1e-8 atoms; the matrix exponential matches by hand.
TEST(Radon, EarlyTimesByHand) {
    const auto l = radonLambdas();
    const double t = 1e-3;
    const double n0 = 1e8;
    const double pb210 = n0 * l[0] * l[1] * l[2] * l[3] * std::pow(t, 4) / 24.0;  // ~9.1e-21
    const auto robust = matrixExponential(l, n0, t);
    EXPECT_REL(robust[4], pb210, 1e-6);
    // Po-218 to second order: N0 l1 t (1 - (l1 + l2) t / 2)
    EXPECT_REL(robust[1], n0 * l[0] * t * (1 - (l[0] + l[1]) * t / 2), 1e-9);
    EXPECT_REL(solve(l, n0, t)[4], pb210, 1e-6);  // solve() avoids the noisy closed form
    const auto closed = batemanClosedFormDetailed(l, n0, t);
    EXPECT_GT(closed.cancellation, kMaxCancellation);
    EXPECT_GT(closed.n[4], 1e6 * pb210);  // the noise floor the fallback exists for
}

TEST(Reader, ParsesCommentsStableAndRejectsBadLines) {
    std::istringstream ok(
        "# comment\n\n92 238 U Uranium a 4.27 1.41e17\n90 234 Th Thorium stable\n");
    const auto c = readChain(ok);
    ASSERT_EQ(c.size(), 2U);
    EXPECT_EQ(c[0].z(), 92);
    EXPECT_EQ(c[0].a(), 238);
    EXPECT_EQ(c[0].label(), "U-238");
    EXPECT_TRUE(c[1].isStable());
    EXPECT_EQ(c[1].lambda(), 0.0);

    for (const char* bad :
         {"86 222 Rn\n", "86 222 Rn Radon a 5.59 -1\n",
          "82 206 Pb Lead stable\n86 222 Rn Radon a 5.59 1\n", "# only comments\n"}) {
        SCOPED_TRACE(bad);
        std::istringstream in(bad);
        EXPECT_THROW((void)readChain(in), std::runtime_error);
    }
}

TEST(Simulation, TimeGrid) {
    const auto log = timeGrid({.tMax = 1e6, .points = 7, .linear = false});
    ASSERT_EQ(log.size(), 8U);
    EXPECT_EQ(log.front(), 0.0);
    EXPECT_REL(log[1], 1.0, 1e-15);
    EXPECT_REL(log.back(), 1e6, 1e-12);
    EXPECT_REL(log[4], 1e3, 1e-12);  // log-spaced: the middle is the geometric mean
    const auto lin = timeGrid({.tMax = 10.0, .points = 5, .linear = true});
    EXPECT_EQ(lin, (std::vector<double>{0, 2, 4, 6, 8, 10}));
    EXPECT_THROW((void)timeGrid({.tMax = 0.0}), std::invalid_argument);
    EXPECT_THROW((void)timeGrid({.tMax = 1.0, .points = 1}), std::invalid_argument);
}

TEST(Simulation, MethodsAgreeOnRadon) {
    const auto l = radonLambdas();
    const auto times = timeGrid({.tMax = 3e7, .points = 40});
    const auto ref = simulate(l, 1e8, times, Method::Expm);
    for (const Method m : {Method::Auto, Method::Closed, Method::Rk4}) {
        SCOPED_TRACE(methodName(m));
        const auto rows = simulate(l, 1e8, times, m);
        // RK4 has truncation error: up to ~4e-5 on small, fast-rising counts
        // with h * lambda_max = 0.1. The other two are exact up to rounding.
        const double tol = m == Method::Rk4 ? 1e-4 : 1e-6;
        ASSERT_EQ(rows.size(), times.size());
        for (std::size_t r = 0; r < rows.size(); ++r) {
            for (std::size_t i = 0; i < rows[r].size(); ++i) {
                if (ref[r][i] > 1.0) {
                    EXPECT_REL(rows[r][i], ref[r][i], tol);
                }
            }
        }
    }
}

TEST(Simulation, ParseMethodRoundTrips) {
    for (const Method m : {Method::Auto, Method::Closed, Method::Expm, Method::Rk4})
        EXPECT_EQ(parseMethod(methodName(m)), m);
    EXPECT_FALSE(parseMethod("euler").has_value());
}
