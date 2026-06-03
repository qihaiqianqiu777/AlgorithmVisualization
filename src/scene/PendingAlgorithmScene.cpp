#include "PendingAlgorithmScene.hpp"

#include <utility>

using namespace sfal;

namespace
{
    AlgorithmScene::SceneConfig buildPendingConfig(std::string algorithmName)
    {
        return AlgorithmScene::SceneConfig{
            .title = std::move(algorithmName),
            .subtitle = "The graph editor is available now. Playback controls for this algorithm will be added in a later step.",
            .hint = "You can already build graphs here. Once the algorithm logic is implemented, this panel can reuse the same base scene.",
            .unsupportedStatus = "Playback is not available for this algorithm yet.",
            .codeLines = {
                "// Playback is not implemented yet.",
                "// This scene already uses the shared algorithm UI base.",
                "// Add algorithm-specific logic in a dedicated subclass later."
            },
            .playbackSupported = false
        };
    }
}

PendingAlgorithmScene::PendingAlgorithmScene(std::string algorithmName)
    : AlgorithmScene(buildPendingConfig(std::move(algorithmName)))
{
}

std::vector<Operation> PendingAlgorithmScene::buildOperations(Graph& graph) const
{
    static_cast<void>(graph);
    return {};
}

DijkstraScene::DijkstraScene()
    : PendingAlgorithmScene("Dijkstra")
{
}

PrimScene::PrimScene()
    : PendingAlgorithmScene("Prim")
{
}

KruskalScene::KruskalScene()
    : PendingAlgorithmScene("Kruskal")
{
}

TopologicalSortScene::TopologicalSortScene()
    : PendingAlgorithmScene("Topological Sort")
{
}
