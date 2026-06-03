#include "ArrayAlgorithmScene.hpp"

#include <algorithm>
#include <numbers>

#include "core/Application.hpp"

using namespace sfal;

namespace
{
    constexpr float kTileGap = 12.f;
    constexpr float kPanelPadding = 24.f;
    constexpr float kMaximumTileSize = 60.f;
    constexpr float kMinimumTileSize = 18.f;

    std::vector<int> makeRandomValues(std::mt19937& engine, std::size_t count)
    {
        std::vector<int> values(count);
        std::uniform_int_distribution<int> distribution(12, 99);

        for (int& value : values)
        {
            value = distribution(engine);
        }

        return values;
    }

    float easeInOut(float value)
    {
        value = std::clamp(value, 0.f, 1.f);
        return value * value * (3.f - 2.f * value);
    }
}

ArrayAlgorithmScene::ArrayAlgorithmScene(SceneConfig config)
    : AlgorithmScene(std::move(config)),
      randomEngine_(std::random_device{}())
{
    randomizeData();
    resetVisualizationState();
    refreshSceneUiState();
}

Bar& ArrayAlgorithmScene::bar()
{
    return bar_;
}

const Bar& ArrayAlgorithmScene::bar() const
{
    return bar_;
}

void ArrayAlgorithmScene::handleVisualizationEvent(const sf::Event& event, sf::RenderWindow& window)
{
    const auto* mousePressed = event.getIf<sf::Event::MouseButtonPressed>();
    if (!mousePressed || mousePressed->button != sf::Mouse::Button::Left)
    {
        return;
    }

    const sf::Vector2f position = window.mapPixelToCoords({mousePressed->position.x, mousePressed->position.y});
    if (!containsPoint(visualizationPanel().getGlobalBounds(), position))
    {
        return;
    }

    randomizeData();
    invalidatePlayback();
    refreshSceneUiState();
}

void ArrayAlgorithmScene::updateVisualization(float deltaTime)
{
    if (!swapAnimation_.active)
    {
        return;
    }

    swapAnimation_.elapsed += deltaTime;
    if (swapAnimation_.elapsed >= swapAnimation_.duration)
    {
        settleSwapAnimation(true);
    }
}

void ArrayAlgorithmScene::renderVisualization(sf::RenderWindow& window)
{
    if (displayValues_.empty())
    {
        return;
    }

    const TileLayout layout = tileLayout();
    if (layout.tileSize <= 0.f)
    {
        return;
    }

    const bool validSwapAnimation =
        swapAnimation_.active &&
        swapAnimation_.firstIndex >= 0 &&
        swapAnimation_.secondIndex >= 0 &&
        swapAnimation_.firstIndex < static_cast<int>(displayValues_.size()) &&
        swapAnimation_.secondIndex < static_cast<int>(displayValues_.size()) &&
        swapAnimation_.firstIndex != swapAnimation_.secondIndex;

    if (!validSwapAnimation)
    {
        for (std::size_t i = 0; i < displayValues_.size(); ++i)
        {
            drawTile(window, i, displayValues_[i], tileCenter(i, layout), layout);
        }

        return;
    }

    const std::size_t firstIndex = static_cast<std::size_t>(swapAnimation_.firstIndex);
    const std::size_t secondIndex = static_cast<std::size_t>(swapAnimation_.secondIndex);

    for (std::size_t i = 0; i < displayValues_.size(); ++i)
    {
        if (i == firstIndex || i == secondIndex)
        {
            continue;
        }

        drawTile(window, i, displayValues_[i], tileCenter(i, layout), layout);
    }

    const float progress = easeInOut(swapAnimationProgress());
    const float arcHeight = layout.tileSize * 0.9f * std::sin(progress * std::numbers::pi_v<float>);

    const sf::Vector2f firstStart = tileCenter(firstIndex, layout);
    const sf::Vector2f firstEnd = tileCenter(secondIndex, layout);
    const sf::Vector2f secondStart = tileCenter(secondIndex, layout);
    const sf::Vector2f secondEnd = tileCenter(firstIndex, layout);

    const sf::Vector2f firstCenter = {
        firstStart.x + (firstEnd.x - firstStart.x) * progress,
        firstStart.y - arcHeight};
    const sf::Vector2f secondCenter = {
        secondStart.x + (secondEnd.x - secondStart.x) * progress,
        secondStart.y - arcHeight};

    drawTile(window, firstIndex, displayValues_[firstIndex], firstCenter, layout);
    drawTile(window, secondIndex, displayValues_[secondIndex], secondCenter, layout);
}

bool ArrayAlgorithmScene::hasVisualizationData() const
{
    return !bar_.empty();
}

void ArrayAlgorithmScene::resetVisualizationState()
{
    displayValues_ = bar_.data();
    sortedIndices_.clear();
    clearHighlights();
    swapAnimation_ = {};
}

void ArrayAlgorithmScene::applyVisualizationOperation(const Operation& operation)
{
    // 每次操作先结清上一帧的交换动画，再按操作类型刷新高亮和显示数据。
    settleSwapAnimation(true);
    clearHighlights();

    switch (operation.type)
    {
    case Operation::Type::Compare:
    case Operation::Type::Highlight:
        highlightMode_ = HighlightMode::Compare;
        if (operation.cur >= 0)
        {
            highlightedIndices_.push_back(operation.cur);
        }
        if (operation.next >= 0 && operation.next != operation.cur)
        {
            highlightedIndices_.push_back(operation.next);
        }
        break;

    case Operation::Type::Swap:
        highlightMode_ = HighlightMode::Swap;
        if (operation.cur >= 0 && operation.next >= 0 &&
            operation.cur < static_cast<int>(displayValues_.size()) &&
            operation.next < static_cast<int>(displayValues_.size()) &&
            operation.cur != operation.next)
        {
            highlightedIndices_.push_back(operation.cur);
            highlightedIndices_.push_back(operation.next);
            swapAnimation_ = SwapAnimation{
                .active = true,
                .firstIndex = operation.cur,
                .secondIndex = operation.next,
                .elapsed = 0.f,
                .duration = std::max(operation.duration, 0.35f)};
        }
        break;

    case Operation::Type::Assign:
        highlightMode_ = HighlightMode::Assign;
        if (operation.cur >= 0 && operation.cur < static_cast<int>(displayValues_.size()))
        {
            displayValues_[operation.cur] = operation.value;
            highlightedIndices_.push_back(operation.cur);
        }
        if (operation.next >= 0 && operation.next < static_cast<int>(displayValues_.size()) &&
            operation.next != operation.cur)
        {
            highlightedIndices_.push_back(operation.next);
        }
        break;

    case Operation::Type::Window:
        highlightMode_ = HighlightMode::Window;
        if (operation.cur >= 0 && operation.next >= operation.cur)
        {
            for (int index = operation.cur;
                 index <= operation.next && index < static_cast<int>(displayValues_.size());
                 ++index)
            {
                highlightedIndices_.push_back(index);
            }
        }
        break;

    case Operation::Type::Done:
        highlightMode_ = HighlightMode::None;
        if (operation.cur >= 0 &&
            operation.cur < static_cast<int>(displayValues_.size()) &&
            !indexSorted(static_cast<std::size_t>(operation.cur)))
        {
            sortedIndices_.push_back(operation.cur);
        }
        break;

    case Operation::Type::ActivateNode:
    case Operation::Type::VisitNode:
        break;
    }
}

std::vector<Operation> ArrayAlgorithmScene::buildOperations()
{
    Bar working = bar_;
    return buildBarOperations(working);
}

std::string ArrayAlgorithmScene::idleStatusText() const
{
    return "Left click the array panel to reshuffle, then click Run or Step.";
}

std::string ArrayAlgorithmScene::emptyDataStatusText() const
{
    return "Generate an array before running the algorithm.";
}

bool ArrayAlgorithmScene::containsPoint(const sf::FloatRect& bounds, sf::Vector2f point) const
{
    return point.x >= bounds.position.x &&
           point.x <= bounds.position.x + bounds.size.x &&
           point.y >= bounds.position.y &&
           point.y <= bounds.position.y + bounds.size.y;
}

ArrayAlgorithmScene::TileLayout ArrayAlgorithmScene::tileLayout() const
{
    const sf::FloatRect bounds = visualizationPanel().getGlobalBounds();
    const std::size_t count = displayValues_.size();
    if (count == 0)
    {
        return {};
    }

    const float usableWidth = bounds.size.x - kPanelPadding * 2.f;
    const float usableHeight = bounds.size.y - kPanelPadding * 2.f;
    const float totalGap = kTileGap * static_cast<float>(count > 0 ? count - 1 : 0);
    const float maxSizeByWidth = (usableWidth - totalGap) / static_cast<float>(count);
    const float tileSize = std::max(
        kMinimumTileSize,
        std::min({maxSizeByWidth, usableHeight * 0.7f, kMaximumTileSize}));
    const float totalWidth = tileSize * static_cast<float>(count) + totalGap;
    const float top = bounds.position.y + (bounds.size.y - tileSize) * 0.5f;

    return TileLayout{
        .tileSize = tileSize,
        .gap = kTileGap,
        .origin = {bounds.position.x + (bounds.size.x - totalWidth) * 0.5f, top}};
}

sf::Vector2f ArrayAlgorithmScene::tileCenter(std::size_t index, const TileLayout& layout) const
{
    return {
        layout.origin.x + layout.tileSize * 0.5f + static_cast<float>(index) * (layout.tileSize + layout.gap),
        layout.origin.y + layout.tileSize * 0.5f};
}

sf::Color ArrayAlgorithmScene::tileFillColor(std::size_t index) const
{
    if (indexSorted(index))
    {
        return Application::Color::RunButton;
    }

    if (indexHighlighted(index))
    {
        switch (highlightMode_)
        {
        case HighlightMode::Compare:
            return Application::Color::Yellow;
        case HighlightMode::Swap:
            return Application::Color::Red;
        case HighlightMode::Assign:
            return Application::Color::StepButton;
        case HighlightMode::Window:
            return Application::Color::PauseButton;
        case HighlightMode::None:
            break;
        }
    }

    return Application::Color::Blue;
}

void ArrayAlgorithmScene::drawTile(
    sf::RenderWindow& window,
    std::size_t index,
    int value,
    sf::Vector2f center,
    const TileLayout& layout) const
{
    sf::RectangleShape shadow({layout.tileSize, layout.tileSize});
    shadow.setOrigin({layout.tileSize * 0.5f, layout.tileSize * 0.5f});
    shadow.setPosition(center + sf::Vector2f{0.f, layout.tileSize * 0.14f});
    shadow.setFillColor(Application::Color::ShadowStrong);
    window.draw(shadow);

    sf::RectangleShape tile({layout.tileSize, layout.tileSize});
    tile.setOrigin({layout.tileSize * 0.5f, layout.tileSize * 0.5f});
    tile.setPosition(center);
    tile.setFillColor(tileFillColor(index));
    tile.setOutlineThickness(indexHighlighted(index) ? 3.f : 2.f);
    tile.setOutlineColor(indexHighlighted(index)
                             ? Application::Color::White
                             : Application::Color::ButtonOutline);
    window.draw(tile);

    sf::RectangleShape shine({layout.tileSize, layout.tileSize * 0.18f});
    shine.setOrigin({layout.tileSize * 0.5f, layout.tileSize * 0.5f});
    shine.setPosition(center - sf::Vector2f{0.f, layout.tileSize * 0.26f});
    shine.setFillColor(sf::Color(
        Application::Color::White.r,
        Application::Color::White.g,
        Application::Color::White.b,
        34));
    window.draw(shine);

    const bool useDarkText = tileFillColor(index) == Application::Color::Yellow;
    const unsigned int characterSize = static_cast<unsigned int>(std::max(14.f, layout.tileSize * 0.34f));
    sf::Text valueText(Application::GlobalFont, std::to_string(value), characterSize);
    valueText.setFillColor(useDarkText ? Application::Color::TextPrimary : Application::Color::White);
    const sf::FloatRect textBounds = valueText.getLocalBounds();
    valueText.setOrigin({
        textBounds.position.x + textBounds.size.x * 0.5f,
        textBounds.position.y + textBounds.size.y * 0.5f});
    valueText.setPosition(center);
    window.draw(valueText);
}

void ArrayAlgorithmScene::settleSwapAnimation(bool applySwap)
{
    if (!swapAnimation_.active)
    {
        return;
    }

    if (applySwap &&
        swapAnimation_.firstIndex >= 0 &&
        swapAnimation_.secondIndex >= 0 &&
        swapAnimation_.firstIndex < static_cast<int>(displayValues_.size()) &&
        swapAnimation_.secondIndex < static_cast<int>(displayValues_.size()))
    {
        std::swap(displayValues_[swapAnimation_.firstIndex], displayValues_[swapAnimation_.secondIndex]);
    }

    swapAnimation_ = {};
}

float ArrayAlgorithmScene::swapAnimationProgress() const
{
    if (!swapAnimation_.active || swapAnimation_.duration <= 0.f)
    {
        return 1.f;
    }

    return std::clamp(swapAnimation_.elapsed / swapAnimation_.duration, 0.f, 1.f);
}

void ArrayAlgorithmScene::randomizeData()
{
    // 随机生成一组可直接用于排序/窗口演示的数据，并交给 Bar 保存原始状态。
    bar_.setData(makeRandomValues(randomEngine_, kDefaultBarCount));
}

void ArrayAlgorithmScene::clearHighlights()
{
    highlightedIndices_.clear();
    highlightMode_ = HighlightMode::None;
}

bool ArrayAlgorithmScene::indexHighlighted(std::size_t index) const
{
    return std::find(
               highlightedIndices_.begin(),
               highlightedIndices_.end(),
               static_cast<int>(index)) != highlightedIndices_.end();
}

bool ArrayAlgorithmScene::indexSorted(std::size_t index) const
{
    return std::find(
               sortedIndices_.begin(),
               sortedIndices_.end(),
               static_cast<int>(index)) != sortedIndices_.end();
}
