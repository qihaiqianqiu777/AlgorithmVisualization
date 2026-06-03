#pragma once

#include "AlgorithmScene.hpp"

namespace sfal
{
    class PendingAlgorithmScene : public AlgorithmScene
    {
    public:
        explicit PendingAlgorithmScene(std::string algorithmName);

    protected:
        std::vector<Operation> buildOperations(Graph& graph) const override;
    };

    class DijkstraScene : public PendingAlgorithmScene
    {
    public:
        DijkstraScene();
    };

    class PrimScene : public PendingAlgorithmScene
    {
    public:
        PrimScene();
    };

    class KruskalScene : public PendingAlgorithmScene
    {
    public:
        KruskalScene();
    };

    class TopologicalSortScene : public PendingAlgorithmScene
    {
    public:
        TopologicalSortScene();
    };
}
