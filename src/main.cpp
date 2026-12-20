// bateman: print the abundances of a decay chain over time as CSV.
//
//   bateman [chain.txt] [--t-max S] [--points K] [--linear] [--n0 N]
//           [--method auto|closed|expm|rk4]
//
// Columns: t_s, then one per nuclide (number of atoms). Notes go to stderr.

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <iostream>
#include <stdexcept>
#include <string>
#include <vector>

#include "NumericalMethod.h"
#include "Reader.h"
#include "SolveBateman.h"

#ifndef BATEMAN_DEFAULT_CHAIN
#define BATEMAN_DEFAULT_CHAIN "radon222.txt"
#endif

namespace {

struct Options {
    std::string chainFile = BATEMAN_DEFAULT_CHAIN;
    double tMax = 100 * 365.25 * 86400.0;  // 100 years
    int points = 400;
    bool linear = false;
    double n0 = 1e8;
    std::string method = "auto";
};

void usage() {
    std::cerr << "usage: bateman [chain.txt] [--t-max SECONDS] [--points K] [--linear]\n"
                 "               [--n0 ATOMS] [--method auto|closed|expm|rk4]\n";
}

Options parse(int argc, char** argv) {
    Options o;
    for (int i = 1; i < argc; ++i) {
        const std::string a = argv[i];
        auto value = [&]() -> std::string {
            if (i + 1 >= argc) throw std::invalid_argument(a + " needs a value");
            return argv[++i];
        };
        if (a == "-h" || a == "--help") {
            usage();
            std::exit(0);
        } else if (a == "--t-max") {
            o.tMax = std::stod(value());
        } else if (a == "--points") {
            o.points = std::stoi(value());
        } else if (a == "--linear") {
            o.linear = true;
        } else if (a == "--n0") {
            o.n0 = std::stod(value());
        } else if (a == "--method") {
            o.method = value();
        } else if (!a.empty() && a[0] == '-') {
            throw std::invalid_argument("unknown option " + a);
        } else {
            o.chainFile = a;
        }
    }
    if (o.tMax <= 0 || o.points < 2) throw std::invalid_argument("need --t-max > 0, --points >= 2");
    if (o.method != "auto" && o.method != "closed" && o.method != "expm" && o.method != "rk4")
        throw std::invalid_argument("unknown method " + o.method);
    return o;
}

// t = 0, then `points` times up to tMax (log-spaced from 1 s unless linear).
std::vector<double> timeGrid(const Options& o) {
    std::vector<double> ts{0.0};
    const double t0 = std::min(1.0, o.tMax / o.points);
    for (int k = 0; k < o.points; ++k) {
        const double f = static_cast<double>(k) / (o.points - 1);  // 0 .. 1
        ts.push_back(o.linear ? (k + 1) * o.tMax / o.points : t0 * std::pow(o.tMax / t0, f));
    }
    return ts;
}

}  // namespace

int main(int argc, char** argv) {
    using namespace bateman;
    try {
        const Options o = parse(argc, argv);
        const auto chain = readChainFile(o.chainFile);
        const auto lambdas = lambdasOf(chain);

        std::cerr << "chain: " << o.chainFile << "\n";
        for (const auto& nu : chain) {
            std::cerr << "  " << nu.label() << "  ";
            if (nu.isStable())
                std::cerr << "stable\n";
            else
                std::cerr << "T1/2 = " << nu.halfLife() << " s, lambda = " << nu.lambda() << " /s\n";
        }

        const std::string method = o.method;
        std::cerr << "method: " << method << "\n";

        std::cout << "t_s";
        for (const auto& nu : chain) std::cout << "," << nu.label();
        std::cout << "\n";

        const double lambdaMax = *std::max_element(lambdas.begin(), lambdas.end());
        std::vector<double> state(chain.size(), 0.0);
        state[0] = o.n0;
        double tPrev = 0.0;
        for (double t : timeGrid(o)) {
            std::vector<double> n;
            if (method == "auto") {
                n = solve(lambdas, o.n0, t);
            } else if (method == "closed") {
                n = batemanClosedForm(lambdas, o.n0, t);
            } else if (method == "expm") {
                n = matrixExponential(lambdas, o.n0, t);
            } else {
                // March from the previous row; keep h * lambda_max <= 0.1.
                const double dt = t - tPrev;
                const long steps =
                    std::max(1L, static_cast<long>(std::ceil(dt * lambdaMax / 0.1)));
                if (dt > 0) state = rk4Advance(lambdas, state, dt, steps);
                n = state;
                tPrev = t;
            }
            std::printf("%.6g", t);
            for (double v : n) std::printf(",%.10g", v);
            std::printf("\n");
        }
    } catch (const std::exception& e) {
        std::cerr << "bateman: " << e.what() << "\n";
        usage();
        return 1;
    }
    return 0;
}
