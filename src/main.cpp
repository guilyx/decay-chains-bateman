// bateman: print the abundances of a decay chain over time as CSV.
//
//   bateman [chain.txt] [--t-max S] [--points K] [--linear] [--n0 N]
//           [--method auto|closed|expm|rk4]
//
// Columns: t_s, then one per nuclide (number of atoms). Numbers are printed
// in their shortest round-trip form, so a reader gets the exact double back.
// Notes go to stderr.

#include <charconv>
#include <cstdio>
#include <exception>
#include <format>
#include <iostream>
#include <optional>
#include <span>
#include <stdexcept>
#include <string>
#include <string_view>
#include <system_error>
#include <vector>

#include "Reader.h"
#include "Simulation.h"
#include "SolveBateman.h"

#ifndef BATEMAN_DEFAULT_CHAIN
#define BATEMAN_DEFAULT_CHAIN "radon222.txt"
#endif

namespace {

using bateman::Method;

struct Options {
    std::string chainFile = BATEMAN_DEFAULT_CHAIN;
    bateman::TimeGrid grid;
    double n0 = 1e8;
    Method method = Method::Auto;
    bool help = false;
};

constexpr std::string_view kUsage =
    "usage: bateman [chain.txt] [--t-max SECONDS] [--points K] [--linear]\n"
    "               [--n0 ATOMS] [--method auto|closed|expm|rk4]\n";

template <typename T>
T number(std::string_view flag, std::string_view text) {
    T value{};
    const std::string s(text);  // a string_view's data() need not be null-terminated
    const char* end = s.c_str() + s.size();
    const auto [ptr, ec] = std::from_chars(s.c_str(), end, value);
    if (ec != std::errc{} || ptr != end)
        throw std::invalid_argument(std::format("{}: not a number: '{}'", flag, text));
    return value;
}

Options parse(std::span<char*> args) {
    Options o;
    for (std::size_t i = 0; i < args.size(); ++i) {
        const std::string_view a = args[i];
        const auto value = [&]() -> std::string_view {
            if (i + 1 >= args.size())
                throw std::invalid_argument(std::format("{} needs a value", a));
            return args[++i];
        };
        if (a == "-h" || a == "--help") {
            o.help = true;
        } else if (a == "--t-max") {
            o.grid.tMax = number<double>(a, value());
        } else if (a == "--points") {
            o.grid.points = number<int>(a, value());
        } else if (a == "--linear") {
            o.grid.linear = true;
        } else if (a == "--n0") {
            o.n0 = number<double>(a, value());
        } else if (a == "--method") {
            const auto v = value();
            const auto m = bateman::parseMethod(v);
            if (!m) throw std::invalid_argument(std::format("unknown method '{}'", v));
            o.method = *m;
        } else if (a.starts_with('-')) {
            throw std::invalid_argument(std::format("unknown option '{}'", a));
        } else {
            o.chainFile = a;
        }
    }
    return o;
}

}  // namespace

int main(int argc, char** argv) {
    try {
        const Options o = parse(std::span(argv, static_cast<std::size_t>(argc)).subspan(1));
        if (o.help) {
            std::cout << kUsage;
            return 0;
        }
        const auto chain = bateman::readChainFile(o.chainFile);
        const auto lambdas = bateman::lambdasOf(chain);
        const auto times = bateman::timeGrid(o.grid);

        std::cerr << std::format("chain: {}\n", o.chainFile);
        for (const auto& nu : chain) {
            if (nu.isStable())
                std::cerr << std::format("  {:8} stable\n", nu.label());
            else
                std::cerr << std::format("  {:8} T1/2 = {:g} s, lambda = {:g} /s\n", nu.label(),
                                         nu.halfLife(), nu.lambda());
        }
        std::cerr << std::format("method: {}\n", bateman::methodName(o.method));

        std::string out = "t_s";
        for (const auto& nu : chain) out += "," + nu.label();
        out += '\n';
        const auto rows = bateman::simulate(lambdas, o.n0, times, o.method);
        for (std::size_t r = 0; r < rows.size(); ++r) {
            out += std::format("{}", times[r]);
            for (const double v : rows[r]) out += std::format(",{}", v);
            out += '\n';
        }
        std::fputs(out.c_str(), stdout);
    } catch (const std::exception& e) {
        std::cerr << "bateman: " << e.what() << "\n" << kUsage;
        return 1;
    }
    return 0;
}
