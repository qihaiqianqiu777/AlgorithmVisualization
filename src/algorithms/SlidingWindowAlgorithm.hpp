#pragma once

#include <string>
#include <vector>

#include "Algorithm.hpp"
#include "bar/bar.hpp"

class SlidingWindowAlgorithm : public Algorithm<sfal::Bar>
{
public:
    explicit SlidingWindowAlgorithm(int windowSize);

    std::vector<Operation> run(sfal::Bar& data) override;
    std::vector<std::string> getCodeLines() const;
    int windowSize() const;

private:
    int windowSize_ = 4;
};
