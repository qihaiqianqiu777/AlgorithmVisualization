#pragma once

#include "ArrayAlgorithmScene.hpp"
#include "bar/bar.hpp"
namespace sfal
{
    class BinarySearchScene : public ArrayAlgorithmScene
    {
    public:
        explicit BinarySearchScene();

    protected:
        void handleEventImpl(const sf::Event &event, sf::RenderWindow &window) override;
        void renderImpl(sf::RenderWindow &window) override;
        std::vector<Operation> buildBarOperations(Bar &bar) override;
    };

}