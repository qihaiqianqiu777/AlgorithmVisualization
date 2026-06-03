#include "algorithms/DijkstraAlgorithm.hpp"

#include <functional>
#include <limits>
#include <queue>
#include <unordered_map>
#include <unordered_set>

namespace
{
    Operation makeOperation(
        Operation::Type type,
        int cur = -1,
        int next = -1,
        int codeLine = -1,
        float duration = 0.4f)
    {
        Operation operation;
        operation.type = type;
        operation.cur = cur;
        operation.next = next;
        operation.codeLine = codeLine;
        operation.duration = duration;
        return operation;
    }
}

std::vector<Operation> DijkstraAlgorithm::run(Graph &data)
{
    if (data.getNodes().empty())
    {
        return {};
    }

    using QueueEntry = std::pair<int, int>;

    std::vector<Operation> operations;
    std::priority_queue<QueueEntry, std::vector<QueueEntry>, std::greater<>> queue; // 最小堆，按照距离排序
    std::unordered_map<int, int> distance;
    std::unordered_set<int> visited;

    for (const auto &[nodeId, _] : data.getNodes())
    {
        distance[nodeId] = std::numeric_limits<int>::max();
    }

    const int startNode = Graph::pickStartNode(data);
    distance[startNode] = 0;
    operations.push_back(makeOperation(Operation::Type::ActivateNode, startNode, -1, 0));
    queue.push({0, startNode});
    operations.push_back(makeOperation(Operation::Type::Highlight, startNode, -1, 1, 0.2f));

    while (!queue.empty())
    {
        operations.push_back(makeOperation(Operation::Type::Highlight, -1, -1, 2, 0.2f));

        const auto [currentDistance, currentNode] = queue.top();
        operations.push_back(makeOperation(Operation::Type::ActivateNode, currentNode, -1, 3, 0.2f));
        queue.pop();
        operations.push_back(makeOperation(Operation::Type::Highlight, currentNode, -1, 4, 0.15f));

        if (visited.contains(currentNode))
        {
            operations.push_back(makeOperation(Operation::Type::Highlight, currentNode, -1, 5, 0.15f));
            operations.push_back(makeOperation(Operation::Type::Highlight, currentNode, -1, 6, 0.15f));
            continue;
        }

        visited.insert(currentNode);
        operations.push_back(makeOperation(Operation::Type::Highlight, currentNode, -1, 8, 0.2f));
        operations.push_back(makeOperation(Operation::Type::VisitNode, currentNode, -1, 8));

        for (const auto &edge : data.getNeighbors(currentNode))
        {
            operations.push_back(makeOperation(Operation::Type::Highlight, currentNode, edge.to, 9, 0.2f));

            if (currentDistance == std::numeric_limits<int>::max())
            {
                continue;
            }

            const int candidateDistance = currentDistance + edge.weight;
            operations.push_back(makeOperation(Operation::Type::Highlight, currentNode, edge.to, 10, 0.2f));

            if (candidateDistance >= distance[edge.to])
            {
                continue;
            }

            operations.push_back(makeOperation(Operation::Type::Highlight, currentNode, edge.to, 11, 0.2f));
            distance[edge.to] = candidateDistance;
            operations.push_back(makeOperation(Operation::Type::Highlight, currentNode, edge.to, 12, 0.2f));
            queue.push({candidateDistance, edge.to});
            operations.push_back(makeOperation(Operation::Type::ActivateNode, edge.to, currentNode, 13));
        }
    }

    return operations;
}

std::vector<std::string> DijkstraAlgorithm::getCodeLines() const
{
    return {
        "dist[start] = 0;",
        "pq.push({0, start});",
        "while (!pq.empty()) {",
        "    const auto [currentDist, current] = pq.top();",
        "    pq.pop();",
        "    if (visited.contains(current)) {",
        "        continue;",
        "    }",
        "    visited.insert(current);",
        "    for (const auto& edge : graph.getNeighbors(current)) {",
        "        const int candidate = currentDist + edge.weight;",
        "        if (candidate < dist[edge.to]) {",
        "            dist[edge.to] = candidate;",
        "            pq.push({candidate, edge.to});",
        "        }",
        "    }",
        "}"};
}
