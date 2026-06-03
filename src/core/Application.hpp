#pragma once

#include <SFML/Graphics.hpp>

#include <cmath>
#include <cstddef>
#include <iostream>
#include <string>

#include "../scene/SceneManager.hpp"

namespace sfal {

class Application {
public:
    Application();
    ~Application() = default;

    void run();

private:
    void handleInput();
    void update(sf::Time delta);
    void render();

    sf::RenderWindow window;
    sf::Time TimeperFrame;
    SceneManager sceneManager;

public:
    class Color {
    public:
        static const sf::Color Blue;
        static const sf::Color Green;
        static const sf::Color Red;
        static const sf::Color Yellow;
        static const sf::Color Background;
        static const sf::Color Grid;
        static const sf::Color White;
        static const sf::Color Black;
        static const sf::Color TextPrimary;
        static const sf::Color TextSecondary;
        static const sf::Color TextMuted;
        static const sf::Color Panel;
        static const sf::Color PanelOutline;
        static const sf::Color GraphPanel;
        static const sf::Color CodePanel;
        static const sf::Color CanvasOutline;
        static const sf::Color PreviewEdgeStart;
        static const sf::Color PreviewEdgeEnd;
        static const sf::Color CodeHighlight;
        static const sf::Color Transparent;
        static const sf::Color ButtonFocusTint;
        static const sf::Color ButtonOutline;
        static const sf::Color ButtonDisabledText;
        static const sf::Color RunButton;
        static const sf::Color PauseButton;
        static const sf::Color StepButton;
        static const sf::Color ResetButton;
    };

    class Resource {
    public:
        static constexpr const char* WindowTitle = "Algorithm Visualization";
        static constexpr const char* MainFont = "assets/fonts/Arial.ttf";
        static constexpr const char* ExitButtonTexture = "assets/image/exitUI.png";
        static constexpr const char* MenuListTexture = "assets/image/listUI.png";
        static constexpr const char* MenuPauseTexture = "assets/image/pauseUI.png";
        static constexpr const char* LogoTexture = "assets/image/logo.png";

        static std::string listButtonTexturePath(std::size_t index);
    };

    static sf::VideoMode initVideoMode_();

    static sf::VideoMode GlobalVideoMode;
    static sf::Font GlobalFont;

    static bool mouseButtonLocked;
    static sf::Clock mouseButtonClock;
    static sf::Time mouseButtonCDtime;
};

template<typename T>
inline sf::FloatRect setOriginMiddle(T& shape)
{
    sf::FloatRect shapeBounds = shape.getLocalBounds();
    shape.setOrigin({shapeBounds.size.x / 2.f, shapeBounds.size.y / 2.f});
    return shapeBounds;
}

template <typename T1, typename T2>
inline double dis(sf::Vector2<T1> node1, sf::Vector2<T2> node2) noexcept
{
    return std::sqrt(
        std::pow(
            static_cast<double>(node1.x) - static_cast<double>(node2.x),
            2) +
        std::pow(
            static_cast<double>(node1.y) - static_cast<double>(node2.y),
            2));
}

}
