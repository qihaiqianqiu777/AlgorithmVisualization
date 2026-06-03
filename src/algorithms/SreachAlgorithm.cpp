#include "algorithms/SearchAlgorithm.hpp"

#include <algorithm>
#include <queue>
#include <stack>
#include <unordered_set>

namespace
{
    Operation makeOperation(
        Operation::Type type,
        int cur = -1,
        int next = -1,
        int codeLine = -1,
        float duration = 0.45f)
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

SearchAlgorithm::SearchAlgorithm(SearchAlgorithmType type)
    : type_(type)
{
}

std::vector<Operation> SearchAlgorithm::run(Graph& data)
{
    if (data.getNodes().empty())
    {
        return {};
    }

    switch (type_)
    {
        case SearchAlgorithmType::BFS:
            return BFSrun(data);
        case SearchAlgorithmType::DFS:
            return DFSrun(data);
    }

    return {};
}

std::vector<std::string> SearchAlgorithm::getCodeLines() const
{
    switch (type_)
    {
        case SearchAlgorithmType::BFS:
            return {
                "queue.push(start);",
                "visited.insert(start);",
                "while (!queue.empty()) {",
                "    current = queue.front(); queue.pop();",
                "    visit(current);",
                "    for (neighbor : adj[current]) {",
                "        if (!visited.contains(neighbor)) {",
                "            visited.insert(neighbor);",
                "            queue.push(neighbor);",
                "        }",
                "    }",
                "}"
            };
        case SearchAlgorithmType::DFS:
            return {
                "stack.push(start);",
                "while (!stack.empty()) {",
                "    current = stack.top(); stack.pop();",
                "    if (visited.contains(current)) {",
                "        continue;",
                "    }",
                "    visited.insert(current);",
                "    visit(current);",
                "    for (neighbor : adj[current]) {",
                "        if (!visited.contains(neighbor)) {",
                "            stack.push(neighbor);",
                "        }",
                "    }",
                "}"
            };
    }

    return {};
}

std::optional<SearchAlgorithm::SearchAlgorithmType> SearchAlgorithm::typeFromTitle(std::string_view algorithmName)
{
    if (algorithmName == "Breadth First Search")
    {
        return SearchAlgorithmType::BFS;
    }

    if (algorithmName == "Depth First Search")
    {
        return SearchAlgorithmType::DFS;
    }

    return std::nullopt;
}

std::vector<Operation> SearchAlgorithm::BFSrun(Graph& data) const
{
    std::vector<Operation> operations;
    std::unordered_set<int> visited;
    std::queue<int> toVisit;

    const int startNode = pickStartNode(data);
    toVisit.push(startNode);
    operations.push_back(makeOperation(Operation::Type::ActivateNode, startNode, -1, 0));

    visited.insert(startNode);
    operations.push_back(makeOperation(Operation::Type::Highlight, startNode, -1, 1, 0.2f));

    while (!toVisit.empty())
    {
        operations.push_back(makeOperation(Operation::Type::Highlight, -1, -1, 2, 0.2f));

        const int currentNode = toVisit.front();
        toVisit.pop();

        operations.push_back(makeOperation(Operation::Type::ActivateNode, currentNode, -1, 3));
        operations.push_back(makeOperation(Operation::Type::VisitNode, currentNode, -1, 4));

        for (int neighbor : data.getAdjacencyList().at(currentNode))
        {
            operations.push_back(makeOperation(Operation::Type::Highlight, currentNode, neighbor, 5, 0.2f));

            if (visited.contains(neighbor))
            {
                continue;
            }

            operations.push_back(makeOperation(Operation::Type::Highlight, currentNode, neighbor, 6, 0.2f));
            visited.insert(neighbor);
            operations.push_back(makeOperation(Operation::Type::Highlight, currentNode, neighbor, 7, 0.2f));
            operations.push_back(makeOperation(Operation::Type::ActivateNode, neighbor, currentNode, 8));
            toVisit.push(neighbor);
        }
    }

    return operations;
}

std::vector<Operation> SearchAlgorithm::DFSrun(Graph& data) const
{
    std::vector<Operation> operations;
    std::unordered_set<int> visited;
    std::stack<int> toVisit;

    const int startNode = pickStartNode(data);
    toVisit.push(startNode);
    operations.push_back(makeOperation(Operation::Type::ActivateNode, startNode, -1, 0));

    while (!toVisit.empty())
    {
        operations.push_back(makeOperation(Operation::Type::Highlight, -1, -1, 1, 0.2f));

        const int currentNode = toVisit.top();
        toVisit.pop();

        operations.push_back(makeOperation(Operation::Type::ActivateNode, currentNode, -1, 2));

        if (visited.contains(currentNode))
        {
            operations.push_back(makeOperation(Operation::Type::Highlight, currentNode, -1, 3, 0.15f));
            operations.push_back(makeOperation(Operation::Type::Highlight, currentNode, -1, 4, 0.15f));
            continue;
        }

        visited.insert(currentNode);
        operations.push_back(makeOperation(Operation::Type::Highlight, currentNode, -1, 6, 0.2f));
        operations.push_back(makeOperation(Operation::Type::VisitNode, currentNode, -1, 7));

        const auto& neighbors = data.getAdjacencyList().at(currentNode);
        for (auto it = neighbors.rbegin(); it != neighbors.rend(); ++it)
        {
            const int neighbor = *it;
            operations.push_back(makeOperation(Operation::Type::Highlight, currentNode, neighbor, 8, 0.2f));

            if (visited.contains(neighbor))
            {
                continue;
            }

            operations.push_back(makeOperation(Operation::Type::Highlight, currentNode, neighbor, 9, 0.2f));
            operations.push_back(makeOperation(Operation::Type::ActivateNode, neighbor, currentNode, 10));
            toVisit.push(neighbor);
        }
    }

    return operations;
}

int SearchAlgorithm::pickStartNode(const Graph& data)
{
    const auto& nodes = data.getNodes();
    const auto startIt = std::min_element(
        nodes.begin(),
        nodes.end(),
        [](const auto& lhs, const auto& rhs)
        {
            return lhs.first < rhs.first;
        });

    return startIt->first;
}
