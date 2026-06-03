#pragma once

#include <optional>
#include <string>
#include <string_view>
#include <vector>

#include "Algorithm.hpp"
#include "bar/bar.hpp"

class SortAlgorithm : public Algorithm<sfal::Bar>
{
public:
    enum class SortAlgorithmType
    {
        Bubble,
        Selection,
        Insertion
    };

    explicit SortAlgorithm(SortAlgorithmType type);

    std::vector<Operation> run(sfal::Bar& data) override;
    std::vector<std::string> getCodeLines() const;

    static std::optional<SortAlgorithmType> typeFromTitle(std::string_view algorithmName);

private:
    std::vector<Operation> bubbleSort(sfal::Bar& data) const;
    std::vector<Operation> selectionSort(sfal::Bar& data) const;
    std::vector<Operation> insertionSort(sfal::Bar& data) const;

    SortAlgorithmType type_;
};
