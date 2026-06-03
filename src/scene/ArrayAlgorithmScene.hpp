#pragma once

#include <SFML/Graphics.hpp>

#include <cmath>
#include <random>
#include <vector>

#include "AlgorithmScene.hpp"
#include "bar/bar.hpp"

namespace sfal
{
    class ArrayAlgorithmScene : public AlgorithmScene
    {
    protected:
        explicit ArrayAlgorithmScene(SceneConfig config);

        Bar &bar();
        const Bar &bar() const;

        void handleVisualizationEvent(const sf::Event &event, sf::RenderWindow &window) override;
        void updateVisualization(float deltaTime) override;
        void renderVisualization(sf::RenderWindow &window) override;
        bool hasVisualizationData() const override;
        void resetVisualizationState() override;
        void applyVisualizationOperation(const Operation &operation) override;
        std::vector<Operation> buildOperations() override;
        std::string idleStatusText() const override;
        std::string emptyDataStatusText() const override;

        virtual std::vector<Operation> buildBarOperations(Bar &bar) = 0;

    private:
        enum class HighlightMode
        {
            None,
            Compare,
            Swap,
            Assign,
            Window,
            MiddleSearch,
            Search
        };

        static constexpr std::size_t kDefaultBarCount = 12;

        struct TileLayout
        {
            float tileSize = 0.f;
            float gap = 0.f;
            sf::Vector2f origin{};
        };

        struct SwapAnimation
        {
            bool active = false;
            int firstIndex = -1;
            int secondIndex = -1;
            float elapsed = 0.f;
            float duration = 0.f;
        };

        Bar bar_;
        std::vector<int> displayValues_;
        std::vector<int> highlightedIndices_;
        std::vector<int> sortedIndices_;
        int searchLeftIndex_ = -1;
        int searchMiddleIndex_ = -1;
        int searchRightIndex_ = -1;
        bool searchActive_ = false;
        HighlightMode highlightMode_ = HighlightMode::None;
        std::mt19937 randomEngine_; // 随机数生成器
        SwapAnimation swapAnimation_;

        bool containsPoint(const sf::FloatRect &bounds, sf::Vector2f point) const;
        TileLayout tileLayout() const;
        sf::Vector2f tileCenter(std::size_t index, const TileLayout &layout) const;
        sf::Color tileFillColor(std::size_t index) const;
        sf::Color tileOutlineColor(std::size_t index) const;
        void drawSearchPointerBadges(
            sf::RenderWindow &window,
            std::size_t index,
            sf::Vector2f center,
            const TileLayout &layout) const;
        void drawTile(
            sf::RenderWindow &window,
            std::size_t index,
            int value,
            sf::Vector2f center,
            const TileLayout &layout) const;
        void settleSwapAnimation(bool applySwap);
        float swapAnimationProgress() const;
        void randomizeData();
        void clearHighlights();
        void clearSearchPointers();
        bool indexHighlighted(std::size_t index) const;
        bool indexSorted(std::size_t index) const;
    };
}
