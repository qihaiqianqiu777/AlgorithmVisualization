#include "SortAlgorithmScene.hpp"

#include <string>

using namespace sfal;

namespace
{
    std::string subtitleFor(SortAlgorithm::SortAlgorithmType type)
    {
        switch (type)
        {
        case SortAlgorithm::SortAlgorithmType::Bubble:
            return "Current mode: Bubble Sort. Left click the array panel to reshuffle the data.";
        case SortAlgorithm::SortAlgorithmType::Selection:
            return "Current mode: Selection Sort. Left click the array panel to reshuffle the data.";
        case SortAlgorithm::SortAlgorithmType::Insertion:
            return "Current mode: Insertion Sort. Left click the array panel to reshuffle the data.";
        }

        return "Left click the array panel to reshuffle the data.";
    }
}

AlgorithmScene::SceneConfig SortAlgorithmScene::buildConfig(SortAlgorithm::SortAlgorithmType type)
{
    SortAlgorithm algorithm(type);

    return SceneConfig{
        .title = "Sort",
        .subtitle = subtitleFor(type),
        .hint = "Use the dropdown in the top-right to switch between Bubble, Selection, and Insertion sort.",
        .unsupportedStatus = "",
        .codeLines = algorithm.getCodeLines(),
        .playbackSupported = true};
}

SortAlgorithmScene::SortAlgorithmScene(SortAlgorithm::SortAlgorithmType type)
    : ArrayAlgorithmScene(buildConfig(type)),
      algorithmType_(type)
{
    algorithmDropdown_.setLabel("Sort Mode");
    algorithmDropdown_.setOptions({"Bubble", "Selection", "Insertion"});
    algorithmDropdown_.setSelectedIndex(dropdownIndexForType(type));
    layoutDropdown();
}

void SortAlgorithmScene::handleEventImpl(const sf::Event &event, sf::RenderWindow &window)
{
    const DropdownInteraction interaction = algorithmDropdown_.handleEvent(event, window);
    if (interaction.selectionChanged.has_value())
    {
        applySelectedAlgorithm(typeFromDropdownIndex(*interaction.selectionChanged));
    }

    if (interaction.consumed)
    {
        return;
    }

    AlgorithmScene::handleEventImpl(event, window);
}

void SortAlgorithmScene::renderImpl(sf::RenderWindow &window)
{
    AlgorithmScene::renderImpl(window);
    algorithmDropdown_.render(window);
}

std::vector<Operation> SortAlgorithmScene::buildBarOperations(Bar &bar)
{
    SortAlgorithm algorithm(algorithmType_);
    return algorithm.run(bar);
}

void SortAlgorithmScene::layoutDropdown()
{
    const sf::FloatRect bounds = contentBounds();
    const sf::Vector2f size{180.f, 38.f};
    algorithmDropdown_.layout({bounds.position.x + bounds.size.x - size.x - 28.f,
                               bounds.position.y + 18.f},
                              size);
}

void SortAlgorithmScene::applySelectedAlgorithm(SortAlgorithm::SortAlgorithmType type)
{
    if (algorithmType_ == type)
    {
        return;
    }

    algorithmType_ = type;
    algorithmDropdown_.setSelectedIndex(dropdownIndexForType(type));
    invalidatePlayback();
    applySceneConfig(buildConfig(type));
}

SortAlgorithm::SortAlgorithmType SortAlgorithmScene::typeFromDropdownIndex(std::size_t index) const
{
    switch (index)
    {
    case 1:
        return SortAlgorithm::SortAlgorithmType::Selection;
    case 2:
        return SortAlgorithm::SortAlgorithmType::Insertion;
    case 0:
    default:
        return SortAlgorithm::SortAlgorithmType::Bubble;
    }
}

std::size_t SortAlgorithmScene::dropdownIndexForType(SortAlgorithm::SortAlgorithmType type) const
{
    switch (type)
    {
    case SortAlgorithm::SortAlgorithmType::Selection:
        return 1;
    case SortAlgorithm::SortAlgorithmType::Insertion:
        return 2;
    case SortAlgorithm::SortAlgorithmType::Bubble:
    default:
        return 0;
    }
}

SortScene::SortScene()
    : SortAlgorithmScene(SortAlgorithm::SortAlgorithmType::Bubble)
{
}
