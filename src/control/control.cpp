#include "Control.hpp"

#include <utility>

using namespace sfal;

void Control::load(std::vector<Operation> operations)
{
    operations_ = std::move(operations);
    cursor_ = 0;
}

void Control::clear()
{
    operations_.clear();
    cursor_ = 0;
}

void Control::reset()
{
    cursor_ = 0;
}

const Operation *Control::stepForward()
{
    if (!canStepForward())
    {
        return nullptr;
    }

    return &operations_[cursor_++];
}

const Operation *Control::stepBackward()
{
    if (!canStepBackward())
    {
        return nullptr;
    }

    return &operations_[cursor_--];
}

bool Control::empty() const
{
    return operations_.empty();
}

bool Control::canStepForward() const
{
    return cursor_ < operations_.size();
}

bool Control::canStepBackward() const
{
    return cursor_ > 0;
}

bool Control::finished() const
{
    return !operations_.empty() && cursor_ >= operations_.size();
}

std::size_t Control::currentStep() const
{
    return cursor_;
}

std::size_t Control::totalSteps() const
{
    return operations_.size();
}