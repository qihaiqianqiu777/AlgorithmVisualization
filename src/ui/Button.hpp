#pragma once

#include <SFML/Graphics.hpp>

#include <iostream>
#include <optional>
#include <string>

#include "../core/Application.hpp"

namespace sfal {

class Button {
protected:
    sf::Texture texture_;
    std::optional<sf::Sprite> sprite_;

    bool focused_;
    float baseScale_{1.f};

public:
    Button();

    bool load(const std::string& filename, float scale = 0.125f);

    void setPosition(float x, float y);
    sf::Vector2f getPosition() const;
    void setScale(float x, float y);
    sf::Vector2f getScale() const;
    float getBaseScale() const;

    void setFocused(bool status);
    bool isFocused() const;

    template <typename T>
    bool circle_contains(sf::Vector2<T> point) const
    {
        if (!sprite_) return false;
        return dis(point, sprite_->getPosition()) < (sprite_->getGlobalBounds().size.x) / 2.0f;
    }

    void render(sf::RenderWindow& window) const;
};

}
