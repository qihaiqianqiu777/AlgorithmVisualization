#include "DijkstraScene.hpp"

#include <string>

using namespace sfal;

namespace
{
    std::string subtitleFor(bool directed)
    {
        if (directed)
        {
            return "Current mode: Dijkstra on a directed weighted graph. Middle click selects the source node.";
        }

        return "Current mode: Dijkstra on an undirected weighted graph. Middle click selects the source node.";
    }
}

AlgorithmScene::SceneConfig DijkstraScene::buildConfig(bool directed)
{
    DijkstraAlgorithm algorithm;

    return SceneConfig{
        .title = "Shortest Path",
        .subtitle = subtitleFor(directed),
        .hint = "Edge weights are generated automatically from node distance. Right click connects two nodes; in directed mode the edge goes from the first node to the second.",
        .unsupportedStatus = "",
        .codeLines = algorithm.getCodeLines(),
        .playbackSupported = true};
}

DijkstraScene::DijkstraScene()
    : GraphAlgorithmScene(buildConfig(false))
{
    graph().setWeighted(true);
    graph().setDirected(false);

    directionDropdown_.setLabel("Edge Mode");
    directionDropdown_.setOptions({"Undirected", "Directed"});
    directionDropdown_.setSelectedIndex(dropdownIndexForDirection(graph().isDirected()));
    layoutDropdown();
}

void DijkstraScene::handleEventImpl(const sf::Event& event, sf::RenderWindow& window)
{
    const DropdownInteraction interaction = directionDropdown_.handleEvent(event, window);
    if (interaction.selectionChanged.has_value())
    {
        applyDirectionSelection(directionFromDropdownIndex(*interaction.selectionChanged));
    }

    if (interaction.consumed)
    {
        return;
    }

    AlgorithmScene::handleEventImpl(event, window);
}

void DijkstraScene::renderImpl(sf::RenderWindow& window)
{
    AlgorithmScene::renderImpl(window);
    directionDropdown_.render(window);
}

std::vector<Operation> DijkstraScene::buildGraphOperations(Graph& graph)
{
    DijkstraAlgorithm algorithm;
    return algorithm.run(graph);
}

void DijkstraScene::layoutDropdown()
{
    const sf::FloatRect bounds = contentBounds();
    const sf::Vector2f size{180.f, 38.f};
    directionDropdown_.layout({bounds.position.x + bounds.size.x - size.x - 28.f,
                               bounds.position.y + 18.f},
                              size);
}

void DijkstraScene::applyDirectionSelection(bool directed)
{
    if (graph().isDirected() == directed)
    {
        return;
    }

    graph().setDirected(directed);
    graph().setWeighted(true);
    directionDropdown_.setSelectedIndex(dropdownIndexForDirection(directed));
    invalidatePlayback();
    applySceneConfig(buildConfig(directed));
}

bool DijkstraScene::directionFromDropdownIndex(std::size_t index) const
{
    return index == 1;
}

std::size_t DijkstraScene::dropdownIndexForDirection(bool directed) const
{
    return directed ? 1 : 0;
}
