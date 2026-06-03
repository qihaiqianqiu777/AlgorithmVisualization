#pragma once

#include <SFML/Graphics.hpp>

namespace sfal
{
    class TitleSprite
    {
    private:
        sf::Texture titleTexture_;
        // sf::Sprite titleSprite_;
         std::unique_ptr<sf::Sprite> titleSprite_;
        bool rotateDirection_;
        float currentRotation_; 

    public:
        TitleSprite();

        void update(sf::Time delta);
        void render(sf::RenderWindow& window);
    };
}
