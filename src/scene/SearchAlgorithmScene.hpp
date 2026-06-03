#pragma once

#include "AlgorithmScene.hpp"
#include "algorithms/SearchAlgorithm.hpp"

namespace sfal
{
    class SearchAlgorithmScene : public AlgorithmScene
    {
    public:
        explicit SearchAlgorithmScene(SearchAlgorithm::SearchAlgorithmType type);

    protected:
        std::vector<Operation> buildOperations(Graph& graph) const override;

    private:
        static SceneConfig buildConfig(SearchAlgorithm::SearchAlgorithmType type);

        SearchAlgorithm::SearchAlgorithmType algorithmType_;
    };

    class BreadthFirstSearchScene : public SearchAlgorithmScene
    {
    public:
        BreadthFirstSearchScene();
    };

    class DepthFirstSearchScene : public SearchAlgorithmScene
    {
    public:
        DepthFirstSearchScene();
    };
}
