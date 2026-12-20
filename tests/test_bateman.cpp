// Checks the solvers against values worked out by hand. Run with `ctest`.
#include <cmath>
#include <cstdio>
#include <sstream>
#include <stdexcept>
#include <string>
#include <vector>

#include "NumericalMethod.h"
#include "Reader.h"
#include "SolveBateman.h"

using namespace bateman;

static int failures = 0;
static int checks = 0;

#define CHECK(cond)                                                              \
    do {                                                                         \
        ++checks;                                                                \
        if (!(cond)) {                                                           \
            ++failures;                                                          \
            std::printf("FAIL %s:%d  %s\n", __FILE__, __LINE__, #cond);         \
        }                                                                        \
    } while (0)

// |got - want| <= rel * |want| (+ a tiny absolute floor for values near 0)
#define CHECK_REL(got, want, rel)                                                \
    do {                                                                         \
        ++checks;                                                                \
        const double g_ = (got), w_ = (want);                                    \
        if (!(std::fabs(g_ - w_) <= (rel) * std::fabs(w_) + 1e-300)) {           \
            ++failures;                                                          \
            std::printf("FAIL %s:%d  %s = %.17g, want %.17g (rel %.2g)\n",       \
                        __FILE__, __LINE__, #got, g_, w_,                        \
                        std::fabs(g_ - w_) / std::fabs(w_));                     \
        }                                                                        \
    } while (0)

static const double LN2 = std::log(2.0);

// Parent T1/2 = 10 h, daughter T1/2 = 5 h, stable granddaughter. At t = 10 h:
//   N1 = N0 / 2
//   N2 = N0 l1/(l2 - l1) (e^-l1t - e^-l2t) = N0 * 1 * (1/2 - 1/4) = N0 / 4
//   N3 = N0 - N1 - N2 = N0 / 4
static void twoMemberByHand() {
    const double h = 3600.0;
    const std::vector<double> l{LN2 / (10 * h), LN2 / (5 * h), 0.0};
    const double n0 = 1000.0, t = 10 * h;
    for (const auto& n : {batemanClosedForm(l, n0, t), matrixExponential(l, n0, t), solve(l, n0, t),
                          rk4(l, n0, t, 2000)}) {
        CHECK_REL(n[0], 500.0, 1e-9);
        CHECK_REL(n[1], 250.0, 1e-9);
        CHECK_REL(n[2], 250.0, 1e-9);
    }
}

// l1 = l2 = l: the textbook formula divides by zero. The limit is
//   N2 = N0 (l t) e^-lt,  N3 = N0 (l t)^2 / 2 e^-lt.
// At l t = 1: N2 = N0/e, N3 = N0/(2e).
static void equalDecayConstants() {
    const double l = 1e-3, t = 1000.0, n0 = 1.0;
    const std::vector<double> chain{l, l, l};

    bool threw = false;
    try {
        batemanClosedForm(chain, n0, t);
    } catch (const std::domain_error&) {
        threw = true;
    }
    CHECK(threw);

    const double e = std::exp(1.0);
    for (const auto& n : {matrixExponential(chain, n0, t), solve(chain, n0, t), rk4(chain, n0, t, 1000)}) {
        CHECK_REL(n[0], 1.0 / e, 1e-12);
        CHECK_REL(n[1], 1.0 / e, 1e-12);
        CHECK_REL(n[2], 1.0 / (2 * e), 1e-12);
    }
}

// l2 = l1 (1 + 1e-7): the closed form is legal but subtracts nearly equal
// numbers and divides by a tiny gap. solve() must notice and switch.
static void nearlyEqualDecayConstants() {
    const double l = 1e-3, t = 1000.0;
    const std::vector<double> chain{l, l * (1 + 1e-7)};
    const auto reference = rk4(chain, 1.0, t, 20000);
    const auto closed = batemanClosedForm(chain, 1.0, t);
    const auto robust = solve(chain, 1.0, t);
    CHECK_REL(robust[1], reference[1], 1e-12);
    // The closed form is visibly worse here (about 1e-9 relative instead of 1e-16).
    CHECK(std::fabs(closed[1] - reference[1]) > std::fabs(robust[1] - reference[1]));
    std::printf("near-equal l: closed-form rel error %.2g, solve() rel error %.2g\n",
                std::fabs(closed[1] - reference[1]) / reference[1],
                std::fabs(robust[1] - reference[1]) / reference[1]);
}

// Rn-222: T1/2 = 3.8235 d. After one half-life, half remains; after two, a quarter.
static void radonHalfLife() {
    const auto chain = readChainFile(BATEMAN_DEFAULT_CHAIN);
    CHECK(chain.size() == 8);
    CHECK(chain.front().label() == "Rn-222");
    CHECK(chain.back().isStable());
    const auto l = lambdasOf(chain);
    const double half = 3.8235 * 86400.0;
    CHECK_REL(chain.front().halfLife(), half, 1e-12);
    CHECK_REL(solve(l, 1e8, half)[0], 0.5e8, 1e-12);
    CHECK_REL(solve(l, 1e8, 2 * half)[0], 0.25e8, 1e-12);
    CHECK_REL(matrixExponential(l, 1e8, half)[0], 0.5e8, 1e-12);
}

// A chain ending in a stable nuclide never loses atoms: sum N_i = N0.
// (The 2019 version drifted by up to ~0.04 %.) Closed form and matrix
// exponential must also agree with each other.
// Nothing may go negative (the closed form alone gives -6e-11 at t = 0).
// The matrix exponential squares its result s times (s ~ 25 at 95 years),
// and each squaring compounds rounding: its total drifts ~1e-9, hence 1e-8.
static void radonConservationAndAgreement() {
    const auto l = lambdasOf(readChainFile(BATEMAN_DEFAULT_CHAIN));
    for (double t : {0.0, 1.0, 600.0, 3600.0, 86400.0, 3e6, 3e8, 3e9}) {
        const auto a = batemanClosedForm(l, 1e8, t);
        const auto b = matrixExponential(l, 1e8, t);
        for (double v : solve(l, 1e8, t)) CHECK(v >= 0.0);
        double sa = 0, sb = 0;
        for (std::size_t i = 0; i < a.size(); ++i) {
            sa += a[i];
            sb += b[i];
            if (b[i] > 1e-3) CHECK_REL(a[i], b[i], 1e-6);
        }
        CHECK_REL(sa, 1e8, 1e-12);
        CHECK_REL(sb, 1e8, 1e-8);
    }
}

// Transient equilibrium: once Po-218 (3 min) has caught up with Rn-222 (3.8 d),
// A_Po / A_Rn = l_Po / (l_Po - l_Rn), just above 1.
static void transientEquilibrium() {
    const auto l = lambdasOf(readChainFile(BATEMAN_DEFAULT_CHAIN));
    const auto n = solve(l, 1e8, 86400.0);
    CHECK_REL((l[1] * n[1]) / (l[0] * n[0]), l[1] / (l[1] - l[0]), 1e-9);
}

// Very early on, the k-th member grows like N0 l1...l(k-1) t^(k-1) / (k-1)!
// (Taylor expansion). The closed form gets this by cancelling large terms
// and is left with rounding noise around 1e-8 atoms; the matrix exponential
// has no cancellation and matches the hand value.
static void earlyTimesByHand() {
    const auto l = lambdasOf(readChainFile(BATEMAN_DEFAULT_CHAIN));
    const double t = 1e-3, n0 = 1e8;
    const double pb210 = n0 * l[0] * l[1] * l[2] * l[3] * std::pow(t, 4) / 24.0;  // ~9.1e-21
    const auto robust = matrixExponential(l, n0, t);
    const auto closed = batemanClosedForm(l, n0, t);
    CHECK_REL(robust[4], pb210, 1e-6);
    // Po-218 to second order: N0 l1 t (1 - (l1 + l2) t / 2)
    CHECK_REL(robust[1], n0 * l[0] * t * (1 - (l[0] + l[1]) * t / 2), 1e-9);
    CHECK_REL(solve(l, n0, t)[4], pb210, 1e-6);  // solve() must avoid the noisy closed form
    std::printf("Pb-210 at t = 1 ms: hand %.3g, expm %.3g, closed form %.3g (cancellation)\n",
                pb210, robust[4], closed[4]);
}

static void readerParsesAndRejects() {
    std::istringstream ok("# comment\n\n92 238 U Uranium a 4.27 1.41e17\n90 234 Th Thorium stable\n");
    const auto c = readChain(ok);
    CHECK(c.size() == 2);
    CHECK(c[0].z() == 92 && c[0].a() == 238 && c[0].label() == "U-238");
    CHECK(c[1].isStable() && c[1].lambda() == 0.0);

    for (const char* bad : {"86 222 Rn\n", "86 222 Rn Radon a 5.59 -1\n",
                            "82 206 Pb Lead stable\n86 222 Rn Radon a 5.59 1\n", "# only comments\n"}) {
        std::istringstream in(bad);
        bool threw = false;
        try {
            readChain(in);
        } catch (const std::runtime_error&) {
            threw = true;
        }
        CHECK(threw);
    }
}

int main() {
    twoMemberByHand();
    equalDecayConstants();
    nearlyEqualDecayConstants();
    radonHalfLife();
    radonConservationAndAgreement();
    transientEquilibrium();
    earlyTimesByHand();
    readerParsesAndRejects();
    std::printf("%d checks, %d failures\n", checks, failures);
    return failures == 0 ? 0 : 1;
}
