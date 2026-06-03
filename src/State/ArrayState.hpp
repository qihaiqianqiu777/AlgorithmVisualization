#pragma once

#include "State.hpp"

namespace sfal
{
    class ArrayState : public State
    {
    public:
        ArrayState() = default;
        std::unique_ptr<State> clone() const override
        {
            return std::make_unique<ArrayState>(*this);
        }

        void apply(const Operation &op) override
        {
            switch (op.type)
            {
            case Operation::Type::Compare:
                // 可以在这里记录比较的元素索引
                break;

            case Operation::Type::Swap:
                // 可以在这里记录交换的元素索引和新值
                break;

            case Operation::Type::Assign:
                // 可以在这里记录赋值的元素索引和新值
                break;

            default:
                break;
            }
        }

    private:
        std::vector<int> array; // 存储数组状态
    };
}