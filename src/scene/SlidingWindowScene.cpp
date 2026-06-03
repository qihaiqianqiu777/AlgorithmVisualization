#include "SlidingWindowScene.hpp"

#include <algorithm>
#include <string>

using namespace sfal;

namespace
{
    std::string subtitleFor(int windowSize)
    {
        return "Current mode: fixed-size sliding window with k = " + std::to_string(windowSize) +
               ". Left click the array panel to reshuffle the data.";
    }
}

AlgorithmScene::SceneConfig SlidingWindowScene::buildConfig(int windowSize)
{
    SlidingWindowAlgorithm algorithm(windowSize);

    return SceneConfig{
        .title = "Sliding Window",
        .subtitle = subtitleFor(windowSize),
        .hint = "Use the dropdown to change the window size. The animation highlights the current window and marks the best window in green at the end.",
        .unsupportedStatus = "",
        .codeLines = algorithm.getCodeLines(),
        .playbackSupported = true};
}

SlidingWindowScene::SlidingWindowScene(int windowSize)
    : ArrayAlgorithmScene(buildConfig(windowSize)),
      windowSize_(std::max(1, windowSize))
{
    windowSizeDropdown_.setLabel("Window Size");
    windowSizeDropdown_.setOptions({"k = 3", "k = 4", "k = 5"});
    windowSizeDropdown_.setSelectedIndex(dropdownIndexForWindowSize(windowSize_));
    layoutDropdown();
}

void SlidingWindowScene::handleEventImpl(const sf::Event& event, sf::RenderWindow& window)
{
    const DropdownInteraction interaction = windowSizeDropdown_.handleEvent(event, window);
    if (interaction.selectionChanged.has_value())
    {
        applySelectedWindowSize(windowSizeFromDropdownIndex(*interaction.selectionChanged));
    }

    if (interaction.consumed)
    {
        return;
    }

    AlgorithmScene::handleEventImpl(event, window);
}

void SlidingWindowScene::renderImpl(sf::RenderWindow& window)
{
    AlgorithmScene::renderImpl(window);
    windowSizeDropdown_.render(window);
}

std::vector<Operation> SlidingWindowScene::buildBarOperations(Bar& bar)
{
    SlidingWindowAlgorithm algorithm(windowSize_);
    return algorithm.run(bar);
}

void SlidingWindowScene::layoutDropdown()
{
    const sf::FloatRect bounds = contentBounds();
    const sf::Vector2f size{170.f, 38.f};
    windowSizeDropdown_.layout({bounds.position.x + bounds.size.x - size.x - 28.f,
                                bounds.position.y + 18.f},
                               size);
}

void SlidingWindowScene::applySelectedWindowSize(int windowSize)
{
    if (windowSize_ == windowSize)
    {
        return;
    }

    windowSize_ = windowSize;
    windowSizeDropdown_.setSelectedIndex(dropdownIndexForWindowSize(windowSize_));
    invalidatePlayback();
    applySceneConfig(buildConfig(windowSize_));
}

int SlidingWindowScene::windowSizeFromDropdownIndex(std::size_t index) const
{
    switch (index)
    {
    case 0:
        return 3;
    case 2:
        return 5;
    case 1:
    default:
        return 4;
    }
}

std::size_t SlidingWindowScene::dropdownIndexForWindowSize(int windowSize) const
{
    switch (windowSize)
    {
    case 3:
        return 0;
    case 5:
        return 2;
    case 4:
    default:
        return 1;
    }
}

WindowScene::WindowScene()
    : SlidingWindowScene(4)
{
}
