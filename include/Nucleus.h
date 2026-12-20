#ifndef BATEMAN_NUCLEUS_H
#define BATEMAN_NUCLEUS_H

#include <string>

namespace bateman {

// One member of a decay chain.
class Nucleus {
public:
    Nucleus() = default;
    Nucleus(std::string symbol, std::string name, int z, int a, double halfLifeSeconds);

    const std::string& symbol() const { return symbol_; }
    const std::string& name() const { return name_; }
    int z() const { return z_; }
    int a() const { return a_; }
    std::string label() const;  // "Rn-222"

    bool isStable() const { return halfLife_ <= 0.0; }
    double halfLife() const { return halfLife_; }  // seconds, 0 = stable
    double lambda() const;                         // decay constant ln(2)/T½ in 1/s, 0 if stable

private:
    std::string symbol_;
    std::string name_;
    int z_ = 0;
    int a_ = 0;
    double halfLife_ = 0.0;
};

}  // namespace bateman

#endif
