#pragma once

#include <SFML/Graphics.hpp>

#include "AlgorithmScene.hpp"
#include "graph/Graph.hpp"

namespace sfal
{
    class GraphAlgorithmScene : public AlgorithmScene
    {
    protected:
        explicit GraphAlgorithmScene(SceneConfig config);

        Graph &graph();
        const Graph &graph() const;

        void handleVisualizationEvent(const sf::Event &event, sf::RenderWindow &window) override;
        void renderVisualization(sf::RenderWindow &window) override;
        void clearVisualizationInteraction() override;
        bool hasVisualizationData() const override;
        void resetVisualizationState() override;
        void applyVisualizationOperation(const Operation &operation) override;
        std::vector<Operation> buildOperations() override;
        std::string idleStatusText() const override;
        std::string emptyDataStatusText() const override;

        virtual std::vector<Operation> buildGraphOperations(Graph &graph) = 0;

    private:
        struct ClickState
        {
            bool valid = false;
            bool hitRemovableTarget = false;
            sf::Time time = sf::Time::Zero;
            sf::Vector2f position{};
        };

        static constexpr float kDoubleClickDistance = 16.f;
        static constexpr int kDoubleClickMs = 300;

        Graph graph_;
        sf::Clock clickClock_;
        ClickState leftClickState_;
        ClickState rightClickState_;

        bool suppressNextLeftClick_ = false;
        bool suppressNextRightClick_ = false;

        bool containsPoint(const sf::FloatRect &bounds, sf::Vector2f point) const;
        bool isInsideGraphCanvas(sf::Vector2f point) const;
        sf::Vector2f clampToGraphCanvas(sf::Vector2f point) const;
        bool isDoubleClick(const ClickState &state, sf::Time now, sf::Vector2f position) const;
        void rememberClick(ClickState &state, sf::Time now, sf::Vector2f position, bool hitRemovableTarget);
        void syncPreviewConnectionTarget(sf::RenderWindow &window);
    };
}
