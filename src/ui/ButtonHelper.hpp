#pragma once
#include <SFML/Graphics.hpp>
#include "ui/Button.hpp"
#include "core/Application.hpp"

namespace sfal::ButtonHelper
{   


    //点击事件处理，返回是否点击成功
    inline bool handleButtonClick(
        Button& button,
        const sf::Event& event,
        sf::RenderWindow& window)
    {
        sf::Vector2f mousePos = window.mapPixelToCoords(
            sf::Mouse::getPosition(window));

        const bool hovered = button.circle_contains(mousePos);
        button.setFocused(hovered);

        if (!event.is<sf::Event::MouseButtonPressed>())
            return false;

        if (hovered)
        {
            if (!Application::mouseButtonLocked)
            {
                Application::mouseButtonLocked = true;
                Application::mouseButtonCDtime = sf::Time::Zero;
                return true;
            }
        }

        return false;
    }
}
