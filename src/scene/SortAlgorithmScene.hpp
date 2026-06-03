#pragma once

#include "ArrayAlgorithmScene.hpp"
#include "algorithms/SortAlgorithm.hpp"
#include "ui/DropdownSelect.hpp"

namespace sfal
{
    class SortAlgorithmScene : public ArrayAlgorithmScene
    {
    public:
        explicit SortAlgorithmScene(SortAlgorithm::SortAlgorithmType type);

    protected:
        void handleEventImpl(const sf::Event& event, sf::RenderWindow& window) override;
        void renderImpl(sf::RenderWindow& window) override;
        std::vector<Operation> buildBarOperations(Bar& bar) override;

    private:
        static SceneConfig buildConfig(SortAlgorithm::SortAlgorithmType type);
        void layoutDropdown();
        void applySelectedAlgorithm(SortAlgorithm::SortAlgorithmType type);
        SortAlgorithm::SortAlgorithmType typeFromDropdownIndex(std::size_t index) const;
        std::size_t dropdownIndexForType(SortAlgorithm::SortAlgorithmType type) const;

        SortAlgorithm::SortAlgorithmType algorithmType_;
        DropdownSelect algorithmDropdown_;
    };

    class SortScene : public SortAlgorithmScene
    {
    public:
        SortScene();
    };
}
