#pragma once

#include <SFML/Graphics.hpp>

#include "Graph.hpp"
#include "Node.hpp"

class GraphRenderer
{
public:
    void render(const Graph& graph, sf::RenderWindow& window);

private:
    void renderNode(const Node& node, sf::RenderWindow& window);
    void renderNodeLabel(const Node& node, sf::RenderWindow& window);
    void renderEdge(const Node& from, const Node& to, sf::RenderWindow& window);
    void renderPreviewEdge(const Graph& graph, sf::RenderWindow& window);
};
