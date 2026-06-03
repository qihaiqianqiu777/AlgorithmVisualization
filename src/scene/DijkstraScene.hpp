#pragma once

#include "GraphAlgorithmScene.hpp"
#include "algorithms/DijkstraAlgorithm.hpp"
#include "ui/DropdownSelect.hpp"

namespace sfal
{
    class DijkstraScene : public GraphAlgorithmScene
    {
    public:
        DijkstraScene();

    protected:
        void handleEventImpl(const sf::Event& event, sf::RenderWindow& window) override;
        void renderImpl(sf::RenderWindow& window) override;
        std::vector<Operation> buildGraphOperations(Graph& graph) override;

    private:
        static SceneConfig buildConfig(bool directed);
        void layoutDropdown();
        void applyDirectionSelection(bool directed);
        bool directionFromDropdownIndex(std::size_t index) const;
        std::size_t dropdownIndexForDirection(bool directed) const;

        DropdownSelect directionDropdown_;
    };
}
