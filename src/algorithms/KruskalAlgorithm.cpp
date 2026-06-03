#include "algorithms/KruskalAlgorithm.hpp"

#include <algorithm>
#include <unordered_map>
#include <vector>

namespace
{
    class DisjointSet
    {
    public:
        explicit DisjointSet(const std::unordered_map<int, Node> &nodes)
        {
            for (const auto &[nodeId, _] : nodes)
            {
                parent_[nodeId] = nodeId;
                rank_[nodeId] = 0;
            }
        }

        int find(int node)
        {
            const auto it = parent_.find(node);
            if (it == parent_.end() || it->second == node)
            {
                return node;
            }

            it->second = find(it->second);
            return it->second;
        }

        bool unite(int lhs, int rhs)
        {
            lhs = find(lhs);
            rhs = find(rhs);

            if (lhs == rhs)
            {
                return false;
            }

            if (rank_[lhs] < rank_[rhs])
            {
                std::swap(lhs, rhs);
            }

            parent_[rhs] = lhs;
            if (rank_[lhs] == rank_[rhs])
            {
                ++rank_[lhs];
            }

            return true;
        }

    private:
        std::unordered_map<int, int> parent_;
        std::unordered_map<int, int> rank_;
    };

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
}

std::vector<Operation> KruskalAlgorithm::run(Graph &data)
{
    if (data.getNodes().empty())
    {
        return {};
    }

    std::vector<Operation> operations;
    DisjointSet disjointSet(data.getNodes());
    operations.push_back(makeOperation(Operation::Type::Highlight, -1, -1, 0, 0.2f));

    std::vector<Edge> edges = data.getEdges();
    operations.push_back(makeOperation(Operation::Type::Highlight, -1, -1, 1, 0.2f));

    std::sort(
        edges.begin(),
        edges.end(),
        [](const Edge &lhs, const Edge &rhs)
        {
            if (lhs.getWeight() != rhs.getWeight())
            {
                return lhs.getWeight() < rhs.getWeight();
            }

            if (lhs.getFrom() != rhs.getFrom())
            {
                return lhs.getFrom() < rhs.getFrom();
            }

            return lhs.getTo() < rhs.getTo();
        });
    operations.push_back(makeOperation(Operation::Type::Highlight, -1, -1, 2, 0.2f));

    // 按权重从小到大扫描边，只接受不会形成环的边。
    for (const Edge &edge : edges)
    {
        const int from = edge.getFrom();
        const int to = edge.getTo();

        operations.push_back(makeOperation(Operation::Type::Highlight, -1, -1, 3, 0.15f));
        operations.push_back(makeOperation(Operation::Type::Highlight, from, to, 4, 0.25f));

        if (disjointSet.find(from) == disjointSet.find(to))
        {
            operations.push_back(makeOperation(Operation::Type::Highlight, from, to, 5, 0.2f));
            continue;
        }

        operations.push_back(makeOperation(Operation::Type::Highlight, from, to, 7, 0.2f));
        disjointSet.unite(from, to);

        operations.push_back(makeOperation(Operation::Type::ActivateNode, from, to, 8, 0.2f));
        operations.push_back(makeOperation(Operation::Type::ActivateNode, to, from, 8, 0.2f));
        operations.push_back(makeOperation(Operation::Type::Highlight, from, to, 8, 0.3f));
        operations.push_back(makeOperation(Operation::Type::VisitNode, from, to, 8, 0.2f));
        operations.push_back(makeOperation(Operation::Type::VisitNode, to, from, 8, 0.2f));
    }

    operations.push_back(makeOperation(Operation::Type::Highlight, -1, -1, 9, 0.2f));
    return operations;
}

std::vector<std::string> KruskalAlgorithm::getCodeLines() const
{
    return {
        "DisjointSet dsu(graph.nodes());",
        "auto edges = graph.getEdges();",
        "sort(edges.begin(), edges.end(), byWeight);",
        "for (const auto& edge : edges) {",
        "    if (dsu.find(edge.getFrom()) == dsu.find(edge.getTo())) {",
        "        continue;",
        "    }",
        "    dsu.unite(edge.getFrom(), edge.getTo());",
        "    use(edge);",
        "}"};
}
