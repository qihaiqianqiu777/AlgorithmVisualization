#pragma once

#include "Algorithm.hpp"

#include <optional>
#include <string>
#include <string_view>
#include <vector>

class SearchAlgorithm : public Algorithm<Graph>
{
public:
    enum class SearchAlgorithmType
    {
        BFS,
        DFS
    };

    explicit SearchAlgorithm(SearchAlgorithmType type);

    std::vector<Operation> run(Graph& data) override;
    std::vector<std::string> getCodeLines() const;

    static std::optional<SearchAlgorithmType> typeFromTitle(std::string_view algorithmName);

private:
    std::vector<Operation> BFSrun(Graph& data) const;
    std::vector<Operation> DFSrun(Graph& data) const;
    static int pickStartNode(const Graph& data);

    SearchAlgorithmType type_;
};
