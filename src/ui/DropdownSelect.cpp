#include "DropdownSelect.hpp"

#include <algorithm>
#include <cstdint>
#include <utility>

#include "core/Application.hpp"
#include "ui/SceneChrome.hpp"

using namespace sfal;

DropdownSelect::DropdownSelect()
    : label_("Algorithm")
{
}

void DropdownSelect::setLabel(std::string label)
{
    label_ = std::move(label);
}

void DropdownSelect::setOptions(std::vector<std::string> options)
{
    options_ = std::move(options);

    if (options_.empty())
    {
        selectedIndex_ = 0;
        expanded_ = false;
        hoveredOption_.reset();
        return;
    }

    selectedIndex_ = std::min(selectedIndex_, options_.size() - 1);
}

void DropdownSelect::setSelectedIndex(std::size_t index)
{
    if (options_.empty())
    {
        selectedIndex_ = 0;
        return;
    }

    selectedIndex_ = std::min(index, options_.size() - 1);
}

std::size_t DropdownSelect::selectedIndex() const
{
    return selectedIndex_;
}

void DropdownSelect::layout(sf::Vector2f position, sf::Vector2f size)
{
    optionSize_ = size;
    headerShape_.setSize(size);
    headerShape_.setPosition(position);
}

DropdownInteraction DropdownSelect::handleEvent(const sf::Event &event, sf::RenderWindow &window)
{
    DropdownInteraction result;
    const sf::Vector2f mousePosition = window.mapPixelToCoords(sf::Mouse::getPosition(window));
    updateHoverState(mousePosition);

    const auto *mousePressed = event.getIf<sf::Event::MouseButtonPressed>();
    if (!mousePressed || mousePressed->button != sf::Mouse::Button::Left)
    {
        return result;
    }

    const sf::Vector2f clickPosition =
        window.mapPixelToCoords({mousePressed->position.x, mousePressed->position.y});
    updateHoverState(clickPosition);

    if (containsPoint(headerShape_.getGlobalBounds(), clickPosition))
    {
        expanded_ = !expanded_;
        result.consumed = true;
        return result;
    }

    if (!expanded_)
    {
        return result;
    }

    result.consumed = true;

    for (std::size_t i = 0; i < options_.size(); ++i)
    {
        if (!containsPoint(optionBounds(i), clickPosition))
        {
            continue;
        }

        if (selectedIndex_ != i)
        {
            selectedIndex_ = i;
            result.selectionChanged = i;
        }

        expanded_ = false;
        hoveredOption_.reset();
        return result;
    }

    expanded_ = false;
    hoveredOption_.reset();
    return result;
}

void DropdownSelect::render(sf::RenderWindow &window) const
{
    ui::SceneChrome::drawChip(
        window,
        label_,
        {headerShape_.getPosition().x, headerShape_.getPosition().y - 32.f},
        Application::Color::ChipSurface,
        Application::Color::TextMuted,
        Application::Color::ChipOutline,
        12);

    sf::Color headerFill = Application::Color::HeroSurface;
    if (headerHovered_)
    {
        headerFill = Application::Color::CodeHighlight;
    }

    ui::SceneChrome::drawPanelShadow(window, headerShape_.getGlobalBounds(), Application::Color::Shadow, {0.f, 10.f});

    sf::RectangleShape header = headerShape_;
    header.setFillColor(headerFill);
    header.setOutlineThickness(2.f);
    header.setOutlineColor(headerHovered_
                               ? Application::Color::Blue
                               : Application::Color::HeroOutline);
    window.draw(header);

    const std::string selectedTextValue =
        options_.empty() ? "Select" : options_[selectedIndex_];
    sf::Text selectedText(Application::GlobalFont, selectedTextValue, 18);
    selectedText.setFillColor(Application::Color::TextPrimary);
    selectedText.setStyle(sf::Text::Bold);
    selectedText.setPosition({header.getPosition().x + 16.f,
                              header.getPosition().y + 7.f});
    window.draw(selectedText);

    sf::Text arrowText(Application::GlobalFont, expanded_ ? "^" : "v", 18);
    arrowText.setFillColor(Application::Color::TextSecondary);
    centerText(arrowText);
    arrowText.setPosition({header.getPosition().x + header.getSize().x - 18.f,
                           header.getPosition().y + header.getSize().y * 0.5f});
    window.draw(arrowText);

    if (!expanded_)
    {
        return;
    }

    const sf::FloatRect expandedBounds{
        {header.getPosition().x,
         header.getPosition().y + header.getSize().y + 6.f},
        {optionSize_.x,
         optionSize_.y * static_cast<float>(options_.size())}};
    ui::SceneChrome::drawPanelShadow(window, expandedBounds, Application::Color::ShadowStrong, {0.f, 12.f});

    for (std::size_t i = 0; i < options_.size(); ++i)
    {
        sf::RectangleShape optionShape(optionSize_);
        optionShape.setPosition({header.getPosition().x,
                                 header.getPosition().y + header.getSize().y + 6.f + static_cast<float>(i) * optionSize_.y});

        sf::Color optionFill = Application::Color::HeroSurface;
        if (hoveredOption_ && *hoveredOption_ == i)
        {
            optionFill = Application::Color::CodeHighlight;
        }
        else if (selectedIndex_ == i)
        {
            optionFill = sf::Color(
                Application::Color::CodeHighlight.r,
                Application::Color::CodeHighlight.g,
                Application::Color::CodeHighlight.b,
                180);
        }

        optionShape.setFillColor(optionFill);
        optionShape.setOutlineThickness(1.f);
        optionShape.setOutlineColor(Application::Color::HeroOutline);
        window.draw(optionShape);

        sf::Text optionText(Application::GlobalFont, options_[i], 18);
        optionText.setFillColor(Application::Color::TextPrimary);
        if (selectedIndex_ == i)
        {
            optionText.setStyle(sf::Text::Bold);
        }
        optionText.setPosition({optionShape.getPosition().x + 16.f,
                                optionShape.getPosition().y + 7.f});
        window.draw(optionText);
    }
}

sf::FloatRect DropdownSelect::optionBounds(std::size_t index) const
{
    return sf::FloatRect{
        {headerShape_.getPosition().x,
         headerShape_.getPosition().y + headerShape_.getSize().y + 6.f + static_cast<float>(index) * optionSize_.y},
        optionSize_};
}

bool DropdownSelect::containsPoint(const sf::FloatRect &bounds, sf::Vector2f point) const
{
    return point.x >= bounds.position.x &&
           point.x <= bounds.position.x + bounds.size.x &&
           point.y >= bounds.position.y &&
           point.y <= bounds.position.y + bounds.size.y;
}

void DropdownSelect::updateHoverState(sf::Vector2f mousePosition)
{
    headerHovered_ = containsPoint(headerShape_.getGlobalBounds(), mousePosition);
    hoveredOption_.reset();

    if (!expanded_)
    {
        return;
    }

    for (std::size_t i = 0; i < options_.size(); ++i)
    {
        if (containsPoint(optionBounds(i), mousePosition))
        {
            hoveredOption_ = i;
            return;
        }
    }
}

void DropdownSelect::centerText(sf::Text &text) const
{
    const sf::FloatRect bounds = text.getLocalBounds();
    text.setOrigin({bounds.position.x + bounds.size.x * 0.5f,
                    bounds.position.y + bounds.size.y * 0.5f});
}
