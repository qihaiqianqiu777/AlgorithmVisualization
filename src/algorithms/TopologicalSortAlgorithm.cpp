#include "algorithms/TopologicalSortAlgorithm.hpp"

#include <algorithm>
#include <queue>
#include <unordered_map>
#include <vector>

namespace
{
    Operation makeOperation(
        Operation::Type type,
        int cur = -1,
        int next = -1,
        int codeLine = -1,
        float duration = 0.35f)
    {
        Operation operation;
        operation.type = type;
        operation.cur = cur;
        operation.next = next;
        operation.codeLine = codeLine;
        operation.duration = duration;
        return operation;
    }

    std::vector<int> sortedNodeIds(const Graph &graph)
    {
        std::vector<int> nodeIds;
        nodeIds.reserve(graph.getNodes().size());

        for (const auto &[nodeId, _] : graph.getNodes())
        {
            nodeIds.push_back(nodeId);
        }

        std::sort(nodeIds.begin(), nodeIds.end());
        return nodeIds;
    }
}

std::vector<Operation> TopologicalSortAlgorithm::run(Graph &data)
{
    if (data.getNodes().empty())
    {
        return {};
    }

    std::vector<Operation> operations;
    std::unordered_map<int, int> indegree;
    std::queue<int> queue;
    const std::vector<int> nodeIds = sortedNodeIds(data);

    for (int nodeId : nodeIds)
    {
        indegree[nodeId] = 0;
    }
    operations.push_back(makeOperation(Operation::Type::Highlight, -1, -1, 0, 0.2f));

    for (int nodeId : nodeIds)
    {
        operations.push_back(makeOperation(Operation::Type::Highlight, nodeId, -1, 1, 0.15f));
        for (const auto &edge : data.getNeighbors(nodeId))
        {
            ++indegree[edge.to];
            operations.push_back(makeOperation(Operation::Type::Highlight, nodeId, edge.to, 2, 0.2f));
        }
    }

    for (int nodeId : nodeIds)
    {
        operations.push_back(makeOperation(Operation::Type::Highlight, nodeId, -1, 4, 0.15f));
        if (indegree[nodeId] == 0)
        {
            queue.push(nodeId);
            operations.push_back(makeOperation(Operation::Type::ActivateNode, nodeId, -1, 4, 0.25f));
        }
    }

    // Kahn 算法不断弹出入度为 0 的节点，并在删除出边后更新后继节点的入度。
    while (!queue.empty())
    {
        operations.push_back(makeOperation(Operation::Type::Highlight, -1, -1, 5, 0.2f));

        const int currentNode = queue.front();
        operations.push_back(makeOperation(Operation::Type::ActivateNode, currentNode, -1, 6, 0.2f));
        queue.pop();
        operations.push_back(makeOperation(Operation::Type::Highlight, currentNode, -1, 7, 0.15f));
        operations.push_back(makeOperation(Operation::Type::VisitNode, currentNode, -1, 8, 0.25f));

        for (const auto &edge : data.getNeighbors(currentNode))
        {
            operations.push_back(makeOperation(Operation::Type::Highlight, currentNode, edge.to, 9, 0.2f));
            --indegree[edge.to];
            operations.push_back(makeOperation(Operation::Type::Highlight, currentNode, edge.to, 10, 0.2f));

            if (indegree[edge.to] == 0)
            {
                queue.push(edge.to);
                operations.push_back(makeOperation(Operation::Type::ActivateNode, edge.to, currentNode, 11, 0.25f));
            }
        }
    }

    operations.push_back(makeOperation(Operation::Type::Highlight, -1, -1, 13, 0.2f));
    return operations;
}

std::vector<std::string> TopologicalSortAlgorithm::getCodeLines() const
{
    return {
        "for (const auto& node : graph.nodes()) indegree[node.id] = 0;",
        "for (const auto& node : graph.nodes()) {",
        "    for (const auto& edge : graph.getNeighbors(node.id)) ++indegree[edge.to];",
        "}",
        "for (const auto& node : graph.nodes()) if (indegree[node.id] == 0) queue.push(node.id);",
        "while (!queue.empty()) {",
        "    current = queue.front();",
        "    queue.pop();",
        "    visit(current);",
        "    for (const auto& edge : graph.getNeighbors(current)) {",
        "        --indegree[edge.to];",
        "        if (indegree[edge.to] == 0) queue.push(edge.to);",
        "    }",
        "}"};
}
