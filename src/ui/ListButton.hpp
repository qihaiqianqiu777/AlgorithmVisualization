#pragma once

#include <SFML/Graphics.hpp>
#include "Button.hpp"


namespace sfal
{   
    
    class ListButton : public Button
    {
    public:
        ListButton();
        
        void update(const sf::RenderWindow& window);

    };
}
