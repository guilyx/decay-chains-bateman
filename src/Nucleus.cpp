#include "Nucleus.h"

#include <cmath>
#include <utility>

namespace bateman {

Nucleus::Nucleus(std::string symbol, std::string name, int z, int a, double halfLifeSeconds)
    : symbol_(std::move(symbol)), name_(std::move(name)), z_(z), a_(a), halfLife_(halfLifeSeconds) {}

std::string Nucleus::label() const { return symbol_ + "-" + std::to_string(a_); }

double Nucleus::lambda() const { return isStable() ? 0.0 : std::log(2.0) / halfLife_; }

}  // namespace bateman
