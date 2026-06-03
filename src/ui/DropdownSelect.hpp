#pragma once

#include <SFML/Graphics.hpp>

#include <cstddef>
#include <optional>
#include <string>
#include <vector>

namespace sfal
{
    struct DropdownInteraction
    {
        bool consumed = false;
        std::optional<std::size_t> selectionChanged;
    };

    class DropdownSelect
    {
    public:
        DropdownSelect();

        void setLabel(std::string label);
        void setOptions(std::vector<std::string> options);
        void setSelectedIndex(std::size_t index);
        std::size_t selectedIndex() const;

        void layout(sf::Vector2f position, sf::Vector2f size);
        DropdownInteraction handleEvent(const sf::Event& event, sf::RenderWindow& window);
        void render(sf::RenderWindow& window) const;

    private:
        std::string label_;
        std::vector<std::string> options_;
        std::size_t selectedIndex_ = 0;
        bool expanded_ = false;
        bool headerHovered_ = false;
        std::optional<std::size_t> hoveredOption_;
        sf::RectangleShape headerShape_{{1.f, 1.f}};
        sf::Vector2f optionSize_{180.f, 40.f};

        sf::FloatRect optionBounds(std::size_t index) const;
        bool containsPoint(const sf::FloatRect& bounds, sf::Vector2f point) const;
        void updateHoverState(sf::Vector2f mousePosition);
        void centerText(sf::Text& text) const;
    };
}
