#include "AlgorithmControlBar.hpp"

#include <algorithm>
#include <array>
#include <cstdint>

#include "core/Application.hpp"
#include "ui/SceneChrome.hpp"

using namespace sfal;

namespace
{
    struct ButtonConfig
    {
        AlgorithmControlAction action;
        const char *label; // 按钮文本
        sf::Color color;
    };

    const std::array<ButtonConfig, 5> kButtonConfigs{{{AlgorithmControlAction::Run, "Run", Application::Color::RunButton},
                                                      {AlgorithmControlAction::Pause, "Pause", Application::Color::PauseButton},
                                                      {AlgorithmControlAction::Step, "Step", Application::Color::StepButton},
                                                      {AlgorithmControlAction::Reset, "Reset", Application::Color::ResetButton},
                                                      {AlgorithmControlAction::Backward, "Backward", Application::Color::BackwardButton}}};
}

AlgorithmControlBar::AlgorithmControlBar()
{
    buttons_.reserve(kButtonConfigs.size());

    for (const auto &config : kButtonConfigs)
    {
        Button button{
            .action = config.action,
            .label = sf::Text(Application::GlobalFont, config.label, 18),
            .baseColor = config.color};

        button.label.setFillColor(Application::Color::White);
        button.label.setStyle(sf::Text::Bold);
        centerText(button.label);
        buttons_.push_back(std::move(button));
    }
}

void AlgorithmControlBar::layout(const sf::FloatRect &contentBounds)
{
    const sf::Vector2f buttonSize{118.f, 46.f};
    const float gap = 14.f;
    const float totalWidth = buttonSize.x * static_cast<float>(buttons_.size()) +
                             gap * static_cast<float>(buttons_.size() - 1);
    const float startX = contentBounds.position.x + (contentBounds.size.x - totalWidth) * 0.5f;
    const float y = contentBounds.position.y + contentBounds.size.y - 56.f;

    containerShape_.setSize({totalWidth + 34.f, 74.f});
    containerShape_.setOrigin(containerShape_.getSize() / 2.f);
    containerShape_.setPosition({contentBounds.position.x + contentBounds.size.x * 0.5f,
                                 y});

    for (std::size_t i = 0; i < buttons_.size(); ++i)
    {
        auto &button = buttons_[i];
        button.shape.setSize(buttonSize);
        button.shape.setOrigin(buttonSize / 2.f);
        button.shape.setPosition({startX + buttonSize.x * 0.5f + static_cast<float>(i) * (buttonSize.x + gap),
                                  y});
        button.label.setPosition(button.shape.getPosition());
    }
}

void AlgorithmControlBar::setAvailability(const AlgorithmControlAvailability &availability)
{
    for (auto &button : buttons_)
    {
        switch (button.action)
        {
        case AlgorithmControlAction::Run:
            button.enabled = availability.runEnabled;
            break;
        case AlgorithmControlAction::Pause:
            button.enabled = availability.pauseEnabled;
            break;
        case AlgorithmControlAction::Step:
            button.enabled = availability.stepEnabled;
            break;
        case AlgorithmControlAction::Reset:
            button.enabled = availability.resetEnabled;
            break;
        case AlgorithmControlAction::Backward:
            button.enabled = availability.backwardEnabled;
            break;
        }

        if (!button.enabled)
        {
            button.hovered = false;
        }
    }
}

void AlgorithmControlBar::updateHover(sf::Vector2f mousePosition)
{
    for (auto &button : buttons_)
    {
        button.hovered = button.enabled &&
                         containsPoint(button.shape.getGlobalBounds(), mousePosition);
    }
}

std::optional<AlgorithmControlAction> AlgorithmControlBar::handleClick(sf::Vector2f mousePosition) const
{
    for (const auto &button : buttons_)
    {
        if (!button.enabled)
        {
            continue;
        }

        if (!containsPoint(button.shape.getGlobalBounds(), mousePosition))
        {
            continue;
        }

        return button.action;
    }

    return std::nullopt;
}

void AlgorithmControlBar::render(sf::RenderWindow &window)
{
    ui::SceneChrome::drawPanelShadow(window, containerShape_.getGlobalBounds(), Application::Color::ShadowStrong, {0.f, 14.f});

    sf::RectangleShape container = containerShape_;
    container.setFillColor(Application::Color::HeroSurface);
    container.setOutlineThickness(1.5f);
    container.setOutlineColor(Application::Color::HeroOutline);
    window.draw(container);

    for (auto &button : buttons_)
    {
        setButtonVisual(button);

        sf::RectangleShape shadow = button.shape;
        shadow.move({0.f, button.hovered && button.enabled ? 10.f : 8.f});
        shadow.setFillColor(button.enabled ? Application::Color::Shadow : Application::Color::Transparent);
        shadow.setOutlineThickness(0.f);
        window.draw(shadow);

        sf::RectangleShape buttonShape = button.shape;
        sf::Text label = button.label;

        if (button.hovered && button.enabled)
        {
            buttonShape.move({0.f, -3.f});
            label.move({0.f, -3.f});
        }

        window.draw(buttonShape);
        window.draw(label);
    }
}

void AlgorithmControlBar::centerText(sf::Text &text)
{
    const sf::FloatRect bounds = text.getLocalBounds();
    text.setOrigin({bounds.position.x + bounds.size.x / 2.f,
                    bounds.position.y + bounds.size.y / 2.f});
}

bool AlgorithmControlBar::containsPoint(const sf::FloatRect &bounds, sf::Vector2f point)
{
    return point.x >= bounds.position.x &&
           point.x <= bounds.position.x + bounds.size.x &&
           point.y >= bounds.position.y &&
           point.y <= bounds.position.y + bounds.size.y;
}

void AlgorithmControlBar::setButtonVisual(Button &button) const
{
    sf::Color fill = button.baseColor;

    if (!button.enabled)
    {
        fill.a = 90;
    }
    else if (button.hovered)
    {
        fill.r = static_cast<std::uint8_t>(std::min(static_cast<int>(fill.r) + 18, 255));
        fill.g = static_cast<std::uint8_t>(std::min(static_cast<int>(fill.g) + 18, 255));
        fill.b = static_cast<std::uint8_t>(std::min(static_cast<int>(fill.b) + 18, 255));
        fill.a = 255;
    }

    button.shape.setFillColor(fill);
    button.shape.setOutlineThickness(button.hovered && button.enabled ? 2.f : 1.f);
    button.shape.setOutlineColor(button.hovered && button.enabled
                                     ? Application::Color::White
                                     : Application::Color::ButtonOutline);
    button.label.setFillColor(button.enabled
                                  ? Application::Color::White
                                  : Application::Color::ButtonDisabledText);
    button.label.setPosition(button.shape.getPosition());
}
