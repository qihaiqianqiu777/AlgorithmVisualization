#pragma once
#include <vector>
#include <memory>
#include "../animation/Operation.hpp"

namespace sfal
{

    class State
    {
    public:
        virtual ~State() = default;
        virtual void apply(const Operation &op) = 0;
        virtual std::unique_ptr<State> clone() const = 0;

    private:
        std::vector<std::unique_ptr<State>> history;
        int currentIndex;
    };

}