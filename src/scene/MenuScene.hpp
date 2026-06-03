#pragma once

#include <SFML/Graphics.hpp>
#include "ui/Button.hpp"
#include "ui/TitleSprite.hpp"
#include "scene/BaseScene.hpp"
#include <vector>

namespace sfal
{
    class MenuScene : public BaseScene
    {
    public:
        MenuScene();

        
    void handleEventImpl(const sf::Event& event, sf::RenderWindow& window) override;
    void updateImpl(float deltaTime) override;
    void renderImpl(sf::RenderWindow& window) override;


    private:
        TitleSprite title_;
        std::vector<Button> button_;
    };
}
