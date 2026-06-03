#include "graph/Graph.hpp"

#include <algorithm>
#include <cmath>

#include "graph/GraphRenderer.hpp"

namespace
{
    float squaredDistance(const sf::Vector2f &lhs, const sf::Vector2f &rhs)
    {
        const float dx = lhs.x - rhs.x;
        const float dy = lhs.y - rhs.y;
        return dx * dx + dy * dy;
    }

    float dot(const sf::Vector2f &lhs, const sf::Vector2f &rhs)
    {
        return lhs.x * rhs.x + lhs.y * rhs.y;
    }

    std::pair<sf::Vector2f, sf::Vector2f> getVisibleEdgeEndpoints(const Node &from, const Node &to)
    {
        const sf::Vector2f fromCenter = from.getPosition();
        const sf::Vector2f toCenter = to.getPosition();
        const sf::Vector2f delta = toCenter - fromCenter;
        const float lengthSquared = dot(delta, delta);

        if (lengthSquared <= 0.001f)
        {
            return {fromCenter, toCenter};
        }

        const float inverseLength = 1.f / std::sqrt(lengthSquared);
        const sf::Vector2f direction = {delta.x * inverseLength, delta.y * inverseLength};

        return {
            fromCenter + direction * from.getRadius(),
            toCenter - direction * to.getRadius()};
    }

    float distanceSquaredToSegment(
        const sf::Vector2f &point,
        const sf::Vector2f &segmentStart,
        const sf::Vector2f &segmentEnd)
    {
        const sf::Vector2f segment = segmentEnd - segmentStart;
        const float lengthSquared = dot(segment, segment);

        if (lengthSquared <= 0.001f)
        {
            return squaredDistance(point, segmentStart);
        }

        const float t = std::clamp(
            dot(point - segmentStart, segment) / lengthSquared,
            0.f,
            1.f);
        const sf::Vector2f projection = segmentStart + segment * t;
        return squaredDistance(point, projection);
    }
}

int Graph::addNode(sf::Vector2f position)
{
    if (!hasRoomForNode(position))
    {
        return -1;
    }

    const int nodeId = nextNodeId_++;
    nodes_.emplace(nodeId, Node(nodeId, position));
    adjacencyList_.try_emplace(nodeId);
    return nodeId;
}

bool Graph::addEdge(int u, int v)
{
    if (u == v || !nodes_.contains(u) || !nodes_.contains(v))
    {
        return false;
    }

    auto &neighborsU = adjacencyList_[u];
    if (std::find(neighborsU.begin(), neighborsU.end(), v) != neighborsU.end())
    {
        return false;
    }

    neighborsU.push_back(v);
    adjacencyList_[v].push_back(u);
    return true;
}

bool Graph::moveNode(int nodeId, sf::Vector2f newPosition)
{
    auto it = nodes_.find(nodeId);
    if (it == nodes_.end())
    {
        return false;
    }

    const sf::Vector2f originalPosition = it->second.getPosition();
    it->second.setPosition(newPosition);

    if (!hasRoomForNode(newPosition))
    {
        it->second.setPosition(originalPosition);
        return false;
    }

    return true;
}

bool Graph::handleLeftClick(sf::Vector2f position)
{
    return addNode(position) >= 0;
}

bool Graph::handleRightClick(sf::Vector2f position)
{
    const std::optional<int> nodeId = findNodeAt(position);
    if (!nodeId.has_value())
    {
        return false;
    }

    togglePendingConnection(*nodeId);
    return true;
}

bool Graph::handleDoubleLeftClick(sf::Vector2f position)
{
    const std::optional<int> nodeId = findNodeAt(position);
    if (!nodeId.has_value())
    {
        return false;
    }

    return deleteIsolatedNode(*nodeId);
}

bool Graph::handleDoubleRightClick(sf::Vector2f position)
{
    const std::optional<std::pair<int, int>> edge = findEdgeAt(position);
    if (!edge.has_value())
    {
        return false;
    }

    return deleteEdge(edge->first, edge->second);
}

bool Graph::hasNodeAt(sf::Vector2f position) const
{
    return findNodeAt(position).has_value();
}

bool Graph::hasEdgeAt(sf::Vector2f position) const
{
    return findEdgeAt(position).has_value();
}

void Graph::setPreviewConnectionTarget(std::optional<sf::Vector2f> position)
{
    if (pendingConnectionNodes_.size() != 1 || !position.has_value())
    {
        previewConnectionTarget_.reset();
        return;
    }

    previewConnectionTarget_ = *position;
}

void Graph::clearPreviewConnectionTarget()
{
    previewConnectionTarget_.reset();
}

Node &Graph::getNode(int node)
{
    return nodes_.at(node);
}

const Node &Graph::getNode(int node) const
{
    return nodes_.at(node);
}

const std::unordered_map<int, std::vector<int>> &Graph::getAdjacencyList() const
{
    return adjacencyList_;
}

const std::unordered_map<int, Node> &Graph::getNodes() const
{
    return nodes_;
}

std::vector<std::pair<int, int>> Graph::getEdges() const
{
    std::vector<std::pair<int, int>> edges;
    for (const auto &[u, neighbors] : adjacencyList_)
    {
        for (int v : neighbors)
        {
            if (u < v)
            {
                edges.emplace_back(u, v);
            }
        }
    }

    return edges;
}

const std::vector<int> &Graph::getPendingConnectionNodes() const
{
    return pendingConnectionNodes_;
}

const std::optional<sf::Vector2f> &Graph::getPreviewConnectionTarget() const
{
    return previewConnectionTarget_;
}

void Graph::clearPendingConnections()
{
    for (int nodeId : pendingConnectionNodes_)
    {
        auto it = nodes_.find(nodeId);
        if (it != nodes_.end())
        {
            it->second.setPendingConnection(false);
        }
    }

    pendingConnectionNodes_.clear();
    clearPreviewConnectionTarget();
}

void Graph::resetVisualizationState()
{
    clearPendingConnections();

    for (auto &[_, node] : nodes_)
    {
        node.setState(NodeState::Default);
    }
}

void Graph::render(sf::RenderWindow &window) const
{
    GraphRenderer renderer;
    renderer.render(*this, window);
}

std::optional<int> Graph::findNodeAt(sf::Vector2f position) const
{
    for (const auto &[nodeId, node] : nodes_)
    {
        const float radius = node.getRadius();
        if (squaredDistance(node.getPosition(), position) <= radius * radius)
        {
            return nodeId;
        }
    }

    return std::nullopt;
}

std::optional<std::pair<int, int>> Graph::findEdgeAt(sf::Vector2f position) const
{
    constexpr float edgePickThreshold = 10.f;
    const float thresholdSquared = edgePickThreshold * edgePickThreshold;

    for (const auto &[u, v] : getEdges())
    {
        const auto [start, end] = getVisibleEdgeEndpoints(nodes_.at(u), nodes_.at(v));
        if (distanceSquaredToSegment(position, start, end) <= thresholdSquared)
        {
            return std::pair<int, int>{u, v};
        }
    }

    return std::nullopt;
}

bool Graph::hasRoomForNode(sf::Vector2f position) const
{
    constexpr float minimumGapMultiplier = 2.4f;
    const float minimumGap = Node::kRadius * minimumGapMultiplier;
    const float minimumGapSquared = minimumGap * minimumGap;

    for (const auto &[_, node] : nodes_)
    {
        if (squaredDistance(node.getPosition(), position) < minimumGapSquared)
        {
            return false;
        }
    }

    return true;
}

void Graph::togglePendingConnection(int nodeId)
{
    auto existing = std::find(
        pendingConnectionNodes_.begin(),
        pendingConnectionNodes_.end(),
        nodeId);

    if (existing != pendingConnectionNodes_.end())
    {
        nodes_.at(nodeId).setPendingConnection(false);
        pendingConnectionNodes_.erase(existing);

        if (pendingConnectionNodes_.empty())
        {
            clearPreviewConnectionTarget();
        }

        return;
    }

    if (pendingConnectionNodes_.size() == 2)
    {
        clearPendingConnections();
    }

    pendingConnectionNodes_.push_back(nodeId);
    nodes_.at(nodeId).setPendingConnection(true);

    if (pendingConnectionNodes_.size() == 2)
    {
        const int first = pendingConnectionNodes_[0];
        const int second = pendingConnectionNodes_[1];
        addEdge(first, second);
        clearPendingConnections();
    }
}

bool Graph::deleteIsolatedNode(int nodeId)
{
    const auto adjacencyIt = adjacencyList_.find(nodeId);
    if (adjacencyIt == adjacencyList_.end() || !adjacencyIt->second.empty())
    {
        return false;
    }

    removePendingConnection(nodeId);
    adjacencyList_.erase(adjacencyIt);
    nodes_.erase(nodeId);
    return true;
}

bool Graph::deleteEdge(int u, int v)
{
    if (!adjacencyList_.contains(u) || !adjacencyList_.contains(v))
    {
        return false;
    }

    auto &neighborsU = adjacencyList_[u];
    auto &neighborsV = adjacencyList_[v];
    const auto oldSizeU = neighborsU.size();
    const auto oldSizeV = neighborsV.size();

    neighborsU.erase(
        std::remove(neighborsU.begin(), neighborsU.end(), v),
        neighborsU.end());
    neighborsV.erase(
        std::remove(neighborsV.begin(), neighborsV.end(), u),
        neighborsV.end());

    return neighborsU.size() != oldSizeU || neighborsV.size() != oldSizeV;
}

void Graph::removePendingConnection(int nodeId)
{
    auto pendingIt = std::find(
        pendingConnectionNodes_.begin(),
        pendingConnectionNodes_.end(),
        nodeId);

    if (pendingIt == pendingConnectionNodes_.end())
    {
        return;
    }

    auto nodeIt = nodes_.find(nodeId);
    if (nodeIt != nodes_.end())
    {
        nodeIt->second.setPendingConnection(false);
    }

    pendingConnectionNodes_.erase(pendingIt);

    if (pendingConnectionNodes_.empty())
    {
        clearPreviewConnectionTarget();
    }
}
