#ifndef BATEMAN_READER_H
#define BATEMAN_READER_H

#include <filesystem>
#include <istream>
#include <vector>

#include "Nucleus.h"

namespace bateman {

// Reads a chain file, one nuclide per line, parent first:
//   Z  A  symbol  name  mode  energy_MeV  half_life_s
//   82 206 Pb     Lead  stable
// Blank lines and lines starting with '#' are skipped.
// Throws std::runtime_error with the line number on bad input.
[[nodiscard]] std::vector<Nucleus> readChain(std::istream& in);
[[nodiscard]] std::vector<Nucleus> readChainFile(const std::filesystem::path& path);

}  // namespace bateman

#endif
