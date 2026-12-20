#include "Reader.h"

#include <fstream>
#include <sstream>
#include <stdexcept>
#include <string>

namespace bateman {

std::vector<Nucleus> readChain(std::istream& in) {
    std::vector<Nucleus> chain;
    std::string line;
    int lineNo = 0;
    while (std::getline(in, line)) {
        ++lineNo;
        const auto first = line.find_first_not_of(" \t\r");
        if (first == std::string::npos || line[first] == '#') continue;

        std::istringstream iss(line);
        int z = 0, a = 0;
        std::string symbol, name, mode;
        if (!(iss >> z >> a >> symbol >> name >> mode)) {
            throw std::runtime_error("line " + std::to_string(lineNo) +
                                     ": expected Z A symbol name mode");
        }
        double halfLife = 0.0;  // stable
        if (mode != "stable") {
            double energy = 0.0;
            if (!(iss >> energy >> halfLife) || halfLife <= 0.0) {
                throw std::runtime_error("line " + std::to_string(lineNo) +
                                         ": expected energy and a positive half-life in seconds");
            }
        }
        if (!chain.empty() && chain.back().isStable()) {
            throw std::runtime_error("line " + std::to_string(lineNo) +
                                     ": nothing can follow a stable nuclide");
        }
        chain.emplace_back(symbol, name, z, a, halfLife);
    }
    if (chain.empty()) throw std::runtime_error("empty decay chain");
    return chain;
}

std::vector<Nucleus> readChainFile(const std::filesystem::path& path) {
    std::ifstream in(path);
    if (!in) throw std::runtime_error("cannot open " + path.string());
    return readChain(in);
}

}  // namespace bateman
