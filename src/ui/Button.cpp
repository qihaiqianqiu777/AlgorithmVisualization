#include "ui/Button.hpp"

#include "core/Application.hpp"

using namespace sfal;

Button::Button()
    : focused_(false)
{
}



bool Button::load(const std::string& filename, float scale)
{
    if (!texture_.loadFromFile(filename))
    {
        std::cerr << "Failed to load button texture: " << filename << std::endl;
        return false;
    }

    texture_.setSmooth(true);
    sprite_.emplace(texture_);

    sf::FloatRect bounds = sprite_->getLocalBounds();
    sprite_->setOrigin({bounds.size.x / 2.f, bounds.size.y / 2.f});

    float factor = Application::GlobalVideoMode.size.x / bounds.size.x * scale;
    sprite_->setScale({factor, factor});

    baseScale_ = factor;
    return true;
}

void Button::setPosition(float x, float y)
{
    if (!sprite_) return;
    sprite_->setPosition({x, y});
}

sf::Vector2f Button::getPosition() const
{
    if (!sprite_) return {};
    return sprite_->getPosition();
}

void Button::setScale(float x, float y)
{
    if (!sprite_) return;
    sprite_->setScale({x, y});
}

sf::Vector2f Button::getScale() const
{
    if (!sprite_) return {1.f, 1.f};
    return sprite_->getScale();
}

float Button::getBaseScale() const
{
    return baseScale_;
}

void Button::setFocused(bool status)
{
    if (!sprite_) return;
    if (focused_ == status) return;

    focused_ = status;

    if (status)
    {
        sprite_->setScale({baseScale_ * 1.1f, baseScale_ * 1.1f});
        sprite_->setColor(Application::Color::ButtonFocusTint);
    }
    else
    {
        sprite_->setScale({baseScale_, baseScale_});
        sprite_->setColor(Application::Color::White);
    }
}

bool Button::isFocused() const
{
    return focused_;
}

void Button::render(sf::RenderWindow& window) const
{
    if (!sprite_) return;
    window.draw(*sprite_);
}
