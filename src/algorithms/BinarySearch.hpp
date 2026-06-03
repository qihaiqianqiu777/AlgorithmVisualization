#pragma once

#include <optional>
#include <string>
#include <string_view>
#include <vector>

#include "Algorithm.hpp"
#include "bar/bar.hpp"

class BinarySearchAlgorithm : public Algorithm<sfal::Bar>
{
public:
    std::vector<Operation> run(sfal::Bar &data) override;
    std::vector<std::string> getCodeLines() const;

private:
    std::vector<Operation> binarySearch(sfal::Bar &data) const;
};