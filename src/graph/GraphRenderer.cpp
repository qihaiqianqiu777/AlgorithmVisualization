#include "graph/GraphRenderer.hpp"

#include <cmath>
#include <string>

#include "core/Application.hpp"

namespace
{
    sf::Vector2f scaleVector(const sf::Vector2f& value, float factor)
    {
        return {value.x * factor, value.y * factor};
    }

    float vectorLength(const sf::Vector2f& value)
    {
        return std::sqrt(value.x * value.x + value.y * value.y);
    }

    std::pair<sf::Vector2f, sf::Vector2f> getVisibleEdgeEndpoints(const Node& from, const Node& to)
    {
        const sf::Vector2f fromCenter = from.getPosition();
        const sf::Vector2f toCenter = to.getPosition();
        const sf::Vector2f delta = toCenter - fromCenter;
        const float length = vectorLength(delta);

        if (length <= 0.001f)
        {
            return {fromCenter, toCenter};
        }

        const sf::Vector2f direction = scaleVector(delta, 1.f / length);
        return {
            fromCenter + scaleVector(direction, from.getRadius()),
            toCenter - scaleVector(direction, to.getRadius())
        };
    }

    void centerText(sf::Text& text)
    {
        const sf::FloatRect bounds = text.getLocalBounds();
        text.setOrigin({
            bounds.position.x + bounds.size.x / 2.f,
            bounds.position.y + bounds.size.y / 2.f
        });
    }
}

void GraphRenderer::render(const Graph& graph, sf::RenderWindow& window)
{
    for (const auto& edge : graph.getEdges())
    {
        const Node& from = graph.getNode(edge.first);
        const Node& to = graph.getNode(edge.second);
        renderEdge(from, to, window);
    }

    renderPreviewEdge(graph, window);

    for (const auto& [_, node] : graph.getNodes())
    {
        renderNode(node, window);
    }

    for (const auto& [_, node] : graph.getNodes())
    {
        renderNodeLabel(node, window);
    }
}

void GraphRenderer::renderNode(const Node& node, sf::RenderWindow& window)
{
    window.draw(node.getShape());
}

void GraphRenderer::renderNodeLabel(const Node& node, sf::RenderWindow& window)
{
    sf::Text label(sfal::Application::GlobalFont, std::to_string(node.getId()), 16);
    label.setFillColor(sfal::Application::Color::TextPrimary);
    label.setStyle(sf::Text::Bold);
    centerText(label);
    label.setPosition(node.getPosition());
    window.draw(label);
}

void GraphRenderer::renderEdge(const Node& from, const Node& to, sf::RenderWindow& window)
{
    const auto [start, end] = getVisibleEdgeEndpoints(from, to);
    sf::Vertex line[] = {
        {start, sfal::Application::Color::Black},
        {end, sfal::Application::Color::Black}
    };
    window.draw(line, 2, sf::PrimitiveType::Lines);
}

void GraphRenderer::renderPreviewEdge(const Graph& graph, sf::RenderWindow& window)
{
    if (graph.getPendingConnectionNodes().size() != 1 ||
        !graph.getPreviewConnectionTarget().has_value())
    {
        return;
    }

    const Node& from = graph.getNode(graph.getPendingConnectionNodes().front());
    const sf::Vector2f fromCenter = from.getPosition();
    const sf::Vector2f toPoint = *graph.getPreviewConnectionTarget();
    const sf::Vector2f delta = toPoint - fromCenter;
    const float length = vectorLength(delta);

    if (length <= 0.001f)
    {
        return;
    }

    const sf::Vector2f direction = scaleVector(delta, 1.f / length);
    const sf::Vector2f start = fromCenter + scaleVector(direction, from.getRadius());

    sf::Vertex preview[] = {
        {start, sfal::Application::Color::PreviewEdgeStart},
        {toPoint, sfal::Application::Color::PreviewEdgeEnd}
    };
    window.draw(preview, 2, sf::PrimitiveType::Lines);
}
