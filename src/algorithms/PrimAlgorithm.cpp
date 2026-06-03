#include "algorithms/PrimAlgorithm.hpp"

#include <functional>
#include <queue>
#include <tuple>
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

std::vector<Operation> PrimAlgorithm::run(Graph &data)
{
    if (data.getNodes().empty())
    {
        return {};
    }

    using QueueEntry = std::tuple<int, int, int>;

    std::vector<Operation> operations;
    std::priority_queue<QueueEntry, std::vector<QueueEntry>, std::greater<>> queue;
    std::unordered_set<int> inTree;

    const int startNode = Graph::pickStartNode(data);
    operations.push_back(makeOperation(Operation::Type::ActivateNode, startNode, -1, 0));
    queue.push({0, -1, startNode});
    operations.push_back(makeOperation(Operation::Type::Highlight, startNode, -1, 1, 0.2f));

    // 从起点开始，反复选择当前生成树边界上权重最小的那条边扩展树。
    while (!queue.empty())
    {
        operations.push_back(makeOperation(Operation::Type::Highlight, -1, -1, 2, 0.2f));

        const auto [edgeWeight, parent, currentNode] = queue.top();
        static_cast<void>(edgeWeight);
        operations.push_back(makeOperation(Operation::Type::ActivateNode, currentNode, parent, 3, 0.2f));
        queue.pop();
        operations.push_back(makeOperation(Operation::Type::Highlight, currentNode, parent, 4, 0.15f));

        if (inTree.contains(currentNode))
        {
            operations.push_back(makeOperation(Operation::Type::Highlight, currentNode, parent, 5, 0.15f));
            operations.push_back(makeOperation(Operation::Type::Highlight, currentNode, parent, 6, 0.15f));
            continue;
        }

        inTree.insert(currentNode);
        operations.push_back(makeOperation(Operation::Type::Highlight, currentNode, parent, 8, 0.2f));
        operations.push_back(makeOperation(Operation::Type::VisitNode, currentNode, parent, 9));

        for (const auto &edge : data.getNeighbors(currentNode))
        {
            operations.push_back(makeOperation(Operation::Type::Highlight, currentNode, edge.to, 10, 0.2f));

            if (inTree.contains(edge.to))
            {
                continue;
            }

            operations.push_back(makeOperation(Operation::Type::Highlight, currentNode, edge.to, 11, 0.2f));
            queue.push({edge.weight, currentNode, edge.to});
            operations.push_back(makeOperation(Operation::Type::ActivateNode, edge.to, currentNode, 12, 0.25f));
        }
    }

    return operations;
}

std::vector<std::string> PrimAlgorithm::getCodeLines() const
{
    return {
        "const int start = Graph::pickStartNode(graph);",
        "pq.push({0, -1, start});",
        "while (!pq.empty()) {",
        "    const auto [weight, parent, current] = pq.top();",
        "    pq.pop();",
        "    if (inTree.contains(current)) {",
        "        continue;",
        "    }",
        "    inTree.insert(current);",
        "    visit(current);",
        "    for (const auto& edge : graph.getNeighbors(current)) {",
        "        if (!inTree.contains(edge.to)) {",
        "            pq.push({edge.weight, current, edge.to});",
        "        }",
        "    }",
        "}"};
}
