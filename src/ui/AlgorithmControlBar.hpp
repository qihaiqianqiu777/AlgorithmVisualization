#pragma once

#include <SFML/Graphics.hpp>

#include <optional>
#include <vector>

namespace sfal
{
    enum class AlgorithmControlAction
    {
        Run,
        Backward,
        Pause,
        Step,
        Reset
    };

    struct AlgorithmControlAvailability
    {
        bool runEnabled = false;
        bool pauseEnabled = false;
        bool stepEnabled = false;
        bool resetEnabled = false;
        bool backwardEnabled = false;
    };

    class AlgorithmControlBar
    {
    public:
        AlgorithmControlBar();

        void layout(const sf::FloatRect &contentBounds);
        void setAvailability(const AlgorithmControlAvailability &availability);
        void updateHover(sf::Vector2f mousePosition);
        std::optional<AlgorithmControlAction> handleClick(sf::Vector2f mousePosition) const;
        void render(sf::RenderWindow &window);

    private:
        struct Button
        {
            AlgorithmControlAction action;
            sf::RectangleShape shape{{1.f, 1.f}};
            sf::Text label;
            sf::Color baseColor;
            bool enabled = true;
            bool hovered = false;
        };

        std::vector<Button> buttons_;
        sf::RectangleShape containerShape_{{1.f, 1.f}};

        static void centerText(sf::Text &text);
        static bool containsPoint(const sf::FloatRect &bounds, sf::Vector2f point);
        void setButtonVisual(Button &button) const;
    };
}
