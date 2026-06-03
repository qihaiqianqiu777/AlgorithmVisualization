#pragma once

#include "ArrayAlgorithmScene.hpp"
#include "algorithms/SlidingWindowAlgorithm.hpp"
#include "ui/DropdownSelect.hpp"

namespace sfal
{
    class SlidingWindowScene : public ArrayAlgorithmScene
    {
    public:
        explicit SlidingWindowScene(int windowSize = 4);

    protected:
        void handleEventImpl(const sf::Event& event, sf::RenderWindow& window) override;
        void renderImpl(sf::RenderWindow& window) override;
        std::vector<Operation> buildBarOperations(Bar& bar) override;

    private:
        static SceneConfig buildConfig(int windowSize);
        void layoutDropdown();
        void applySelectedWindowSize(int windowSize);
        int windowSizeFromDropdownIndex(std::size_t index) const;
        std::size_t dropdownIndexForWindowSize(int windowSize) const;

        int windowSize_ = 4;
        DropdownSelect windowSizeDropdown_;
    };

    class WindowScene : public SlidingWindowScene
    {
    public:
        WindowScene();
    };
}
