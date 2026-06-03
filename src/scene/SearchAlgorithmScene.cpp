#include "SearchAlgorithmScene.hpp"

#include <string>

using namespace sfal;

namespace
{
    std::string titleFor(SearchAlgorithm::SearchAlgorithmType type)
    {
        switch (type)
        {
        case SearchAlgorithm::SearchAlgorithmType::BFS:
            return "Breadth First Search";
        case SearchAlgorithm::SearchAlgorithmType::DFS:
            return "Depth First Search";
        }

        return "Search";
    }

    std::string subtitleFor(SearchAlgorithm::SearchAlgorithmType type)
    {
        switch (type)
        {
        case SearchAlgorithm::SearchAlgorithmType::BFS:
            return "Edit the graph on the left, then run BFS step by step from the smallest node id.";
        case SearchAlgorithm::SearchAlgorithmType::DFS:
            return "Edit the graph on the left, then run DFS step by step from the smallest node id.";
        }

        return "Edit the graph on the left and control the traversal below.";
    }
}

AlgorithmScene::SceneConfig SearchAlgorithmScene::buildConfig(SearchAlgorithm::SearchAlgorithmType type)
{
    SearchAlgorithm algorithm(type);

    return SceneConfig{
        .title = titleFor(type),
        .subtitle = subtitleFor(type),
        .hint = "Left click adds nodes. Right click selects two nodes to connect them. Use Step or Run to control playback.",
        .unsupportedStatus = "",
        .codeLines = algorithm.getCodeLines(),
        .playbackSupported = true
    };
}

SearchAlgorithmScene::SearchAlgorithmScene(SearchAlgorithm::SearchAlgorithmType type)
    : AlgorithmScene(buildConfig(type)),
      algorithmType_(type)
{
}

std::vector<Operation> SearchAlgorithmScene::buildOperations(Graph& graph) const
{
    SearchAlgorithm algorithm(algorithmType_);
    return algorithm.run(graph);
}

BreadthFirstSearchScene::BreadthFirstSearchScene()
    : SearchAlgorithmScene(SearchAlgorithm::SearchAlgorithmType::BFS)
{
}

DepthFirstSearchScene::DepthFirstSearchScene()
    : SearchAlgorithmScene(SearchAlgorithm::SearchAlgorithmType::DFS)
{
}
