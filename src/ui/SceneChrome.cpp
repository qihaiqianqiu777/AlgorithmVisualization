#include "ui/SceneChrome.hpp"

#include <algorithm>
#include <cstdint>

#include "core/Application.hpp"

namespace
{
    void centerText(sf::Text &text)
    {
        const sf::FloatRect bounds = text.getLocalBounds();
        text.setOrigin({
            bounds.position.x + bounds.size.x * 0.5f,
            bounds.position.y + bounds.size.y * 0.5f});
    }

    void drawGlow(sf::RenderWindow &window, sf::Vector2f center, float radius, sf::Color color)
    {
        sf::CircleShape glow(radius);
        glow.setPointCount(80);
        glow.setOrigin({radius, radius});
        glow.setPosition(center);
        glow.setFillColor(color);
        window.draw(glow);
    }
}

void sfal::ui::SceneChrome::drawBackdrop(sf::RenderWindow &window)
{
    const sf::Vector2f windowSize{
        static_cast<float>(Application::GlobalVideoMode.size.x),
        static_cast<float>(Application::GlobalVideoMode.size.y)};

    sf::RectangleShape base(windowSize);
    base.setFillColor(Application::Color::Background);
    window.draw(base);

    drawGlow(window, {windowSize.x * 0.16f, windowSize.y * 0.2f}, windowSize.x * 0.19f, Application::Color::BackgroundGlowBlue);
    drawGlow(window, {windowSize.x * 0.84f, windowSize.y * 0.26f}, windowSize.x * 0.14f, Application::Color::BackgroundGlowMint);
    drawGlow(window, {windowSize.x * 0.82f, windowSize.y * 0.82f}, windowSize.x * 0.22f, Application::Color::BackgroundGlowAmber);

    constexpr int stripeCount = 7;
    for (int i = 0; i < stripeCount; ++i)
    {
        const float progress = static_cast<float>(i) / static_cast<float>(stripeCount - 1);

        sf::RectangleShape stripe({windowSize.x * (0.36f + progress * 0.24f), 1.4f});
        stripe.setPosition({
            windowSize.x * (0.08f + progress * 0.06f),
            windowSize.y * (0.2f + progress * 0.09f)});
        stripe.setFillColor(sf::Color(
            Application::Color::PanelOutline.r,
            Application::Color::PanelOutline.g,
            Application::Color::PanelOutline.b,
            static_cast<std::uint8_t>(36 - i * 3)));
        window.draw(stripe);
    }

    sf::RectangleShape footerBand({windowSize.x * 0.62f, windowSize.y * 0.16f});
    footerBand.setPosition({windowSize.x * 0.2f, windowSize.y * 0.84f});
    footerBand.setFillColor(sf::Color(
        Application::Color::White.r,
        Application::Color::White.g,
        Application::Color::White.b,
        30));
    window.draw(footerBand);
}

void sfal::ui::SceneChrome::drawPanelShadow(
    sf::RenderWindow &window,
    const sf::FloatRect &bounds,
    sf::Color color,
    sf::Vector2f offset)
{
    for (int layer = 0; layer < 3; ++layer)
    {
        const float spread = 12.f + static_cast<float>(layer) * 10.f;
        sf::RectangleShape shadow({
            bounds.size.x + spread * 2.f,
            bounds.size.y + spread * 2.f});
        shadow.setPosition({
            bounds.position.x - spread + offset.x,
            bounds.position.y - spread + offset.y + static_cast<float>(layer) * 2.f});

        const std::uint8_t alpha = static_cast<std::uint8_t>(std::max(8, color.a - layer * 10));
        shadow.setFillColor(sf::Color(color.r, color.g, color.b, alpha));
        window.draw(shadow);
    }
}

void sfal::ui::SceneChrome::drawChip(
    sf::RenderWindow &window,
    const std::string &label,
    sf::Vector2f position,
    sf::Color fillColor,
    sf::Color textColor,
    sf::Color outlineColor,
    unsigned int characterSize)
{
    sf::Text text(Application::GlobalFont, label, characterSize);
    text.setFillColor(textColor);
    text.setStyle(sf::Text::Bold);

    const sf::FloatRect textBounds = text.getLocalBounds();
    sf::RectangleShape chip({
        textBounds.size.x + 24.f,
        textBounds.size.y + 16.f});
    chip.setPosition(position);
    chip.setFillColor(fillColor);
    chip.setOutlineThickness(1.4f);
    chip.setOutlineColor(outlineColor);
    window.draw(chip);

    centerText(text);
    text.setPosition({
        position.x + chip.getSize().x * 0.5f,
        position.y + chip.getSize().y * 0.5f - 1.f});
    window.draw(text);
}
