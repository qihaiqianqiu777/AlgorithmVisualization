#pragma once

#include <cstddef>
#include <vector>

#include "../animation/Operation.hpp"

namespace sfal
{
    class Control
    {
    public:
        void load(std::vector<Operation> operations);
        void clear();
        void reset();

        const Operation* stepForward();

        bool empty() const;
        bool canStepForward() const;
        bool finished() const;

        std::size_t currentStep() const;
        std::size_t totalSteps() const;

    private:
        std::vector<Operation> operations_;
        std::size_t cursor_ = 0;
    };
}
