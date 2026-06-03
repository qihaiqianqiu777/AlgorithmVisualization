#include "BinarySearchScene.hpp"

using namespace sfal;
namespace
{
    std::string subtitleFor()
    {
        return "Current mode: binary search on a sorted array. Left click the array panel to reshuffle the data and generate a new target value. The target value is highlighted in orange when found.";
    }
}

AlgorithmScene::SceneConfig BinarySearchScene::buildConfig()
{
    BinarySearchAlgorithm algorithm;

    return SceneConfig{
        .title = "Binary Search",
        .subtitle = subtitleFor(),
        .hint = "Left click the array panel to reshuffle the data and generate a new target value. The target value is highlighted in orange when found.",
        .unsupportedStatus = "",
        .codeLines = algorithm.getCodeLines(),
        .playbackSupported = true};
}
BinarySearchScene::BinarySearchScene()
    : ArrayAlgorithmScene(buildConfig()) {};

BinarySearchScene::handleEventImpl(const sf::Event &event, sf::RenderWindow &window)
{
    AlgorithmScene::renderImpl(window);
    ArrayAlgorithmScene::handleEventImpl(event, window);
}

std::vector<Operation> BinarySearchScene::buildBarOperations(Bar &bar)
{
    BinarySearchAlgorithm algorithm(windowSize_);
    return algorithm.run(bar);
}
