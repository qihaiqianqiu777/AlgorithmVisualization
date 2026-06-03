#pragma once
#include "State.hpp"

namespace sfal
{
    class GraphState : public State
    {
    public:
        GraphState() = default;
        std::unique_ptr<State> clone() const override
        {
            return std::make_unique<GraphState>(*this);
        }

        void apply(const Operation &op) override
        {
            switch (op.type)
            {
            case Operation::Type::VisitNode:
                nodes[op.cur] = NodeState::Visited;
                break;

            case Operation::Type::ActivateNode:
                nodes[op.cur] = NodeState::Active;
                break;
            }
        }

    private:
        std::vector<NodeState> nodes;
    };
}