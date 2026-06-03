#include "ListButton.hpp"

#include "core/Application.hpp"
#include <iostream>

using namespace sfal;

ListButton::ListButton()
    : Button()
{
}


void ListButton::update(const sf::RenderWindow& window)
{
    auto mouse = sf::Mouse::getPosition(window);

    if (circle_contains(mouse))
    {
        focused_ = true;
    }
    else
    {
        focused_ = false;
    }

    // 平滑缩放（推荐）
    float targetScale = focused_ ? 1.2f : 1.f;

    float current = sprite_->getScale().x;
    float newScale = current + (targetScale - current) * 0.1f;

    sprite_->setScale({newScale, newScale});
}