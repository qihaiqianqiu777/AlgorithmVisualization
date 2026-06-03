#pragma once

#include <SFML/Graphics.hpp>

#include <string>

namespace sfal::ui
{
    class SceneChrome
    {
    public:
        static void drawBackdrop(sf::RenderWindow &window);
        static void drawPanelShadow(
            sf::RenderWindow &window,
            const sf::FloatRect &bounds,
            sf::Color color,
            sf::Vector2f offset = {0.f, 12.f});
        static void drawChip(
            sf::RenderWindow &window,
            const std::string &label,
            sf::Vector2f position,
            sf::Color fillColor,
            sf::Color textColor,
            sf::Color outlineColor,
            unsigned int characterSize = 14);
    };
}
