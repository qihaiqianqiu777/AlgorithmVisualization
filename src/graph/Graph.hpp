#pragma once

#include <optional>
#include <unordered_map>
#include <vector>

#include <SFML/Graphics.hpp>

#include "Node.hpp"

class Graph
{
public:
    int addNode(sf::Vector2f position);
    bool addEdge(int u, int v);

    bool handleLeftClick(sf::Vector2f position);
    bool handleRightClick(sf::Vector2f position);
    bool handleDoubleLeftClick(sf::Vector2f position);
    bool handleDoubleRightClick(sf::Vector2f position);

    // 移动节点，如果目标位置合法且不与其他节点重叠，则移动并返回true；否则返回false
    bool moveNode(int nodeId, sf::Vector2f newPosition);

    bool hasNodeAt(sf::Vector2f position) const;
    bool hasEdgeAt(sf::Vector2f position) const;

    void setPreviewConnectionTarget(std::optional<sf::Vector2f> position);
    void clearPreviewConnectionTarget();

    Node &getNode(int node);
    const Node &getNode(int node) const;

    const std::unordered_map<int, std::vector<int>> &getAdjacencyList() const;
    const std::unordered_map<int, Node> &getNodes() const;
    std::vector<std::pair<int, int>> getEdges() const;

    const std::vector<int> &getPendingConnectionNodes() const;
    const std::optional<sf::Vector2f> &getPreviewConnectionTarget() const;
    void clearPendingConnections();
    void resetVisualizationState();

    void render(sf::RenderWindow &window) const;

private:
    std::optional<int> findNodeAt(sf::Vector2f position) const;
    std::optional<std::pair<int, int>> findEdgeAt(sf::Vector2f position) const;
    bool hasRoomForNode(sf::Vector2f position) const;
    void togglePendingConnection(int nodeId);

    bool deleteIsolatedNode(int nodeId);
    bool deleteEdge(int u, int v);
    void removePendingConnection(int nodeId);

    int nextNodeId_ = 0;
    std::unordered_map<int, std::vector<int>> adjacencyList_;
    std::unordered_map<int, Node> nodes_;
    std::vector<int> pendingConnectionNodes_;
    std::optional<sf::Vector2f> previewConnectionTarget_;
};
