#pragma once

#include "Algorithm.hpp"

#include <string>
#include <vector>

class TopologicalSortAlgorithm : public Algorithm<Graph>
{
public:
    std::vector<Operation> run(Graph &data) override;
    std::vector<std::string> getCodeLines() const;
};
