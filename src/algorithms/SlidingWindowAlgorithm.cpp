#include "algorithms/SlidingWindowAlgorithm.hpp"

#include <algorithm>

namespace
{
    Operation makeOperation(
        Operation::Type type,
        int cur = -1,
        int next = -1,
        int value = 0,
        int codeLine = -1,
        float duration = 0.3f)
    {
        Operation operation;
        operation.type = type;
        operation.cur = cur;
        operation.next = next;
        operation.value = value;
        operation.codeLine = codeLine;
        operation.duration = duration;
        return operation;
    }
}

SlidingWindowAlgorithm::SlidingWindowAlgorithm(int windowSize)
    : windowSize_(std::max(1, windowSize))
{
}

std::vector<Operation> SlidingWindowAlgorithm::run(sfal::Bar& data)
{
    std::vector<Operation> operations;
    const auto& values = data.data();
    if (values.empty())
    {
        return operations;
    }

    const int size = static_cast<int>(values.size());
    const int k = std::min(windowSize_, size);

    int currentSum = 0;
    operations.push_back(makeOperation(Operation::Type::Highlight, -1, -1, 0, 0, 0.2f));

    for (int index = 0; index < k; ++index)
    {
        operations.push_back(makeOperation(Operation::Type::Highlight, -1, -1, 0, 1, 0.15f));
        currentSum += values[index];
        operations.push_back(makeOperation(Operation::Type::Window, 0, index, currentSum, 2, 0.25f));
    }

    int bestSum = currentSum;
    int bestStart = 0;
    operations.push_back(makeOperation(Operation::Type::Window, 0, k - 1, bestSum, 4, 0.25f));
    operations.push_back(makeOperation(Operation::Type::Highlight, -1, -1, bestStart, 5, 0.2f));

    for (int end = k; end < size; ++end)
    {
        operations.push_back(makeOperation(Operation::Type::Highlight, -1, -1, 0, 6, 0.15f));
        currentSum += values[end];
        operations.push_back(makeOperation(Operation::Type::Window, end - k, end, currentSum, 7, 0.25f));

        currentSum -= values[end - k];
        operations.push_back(makeOperation(Operation::Type::Window, end - k + 1, end, currentSum, 8, 0.25f));

        const int start = end - k + 1;
        operations.push_back(makeOperation(Operation::Type::Window, start, end, currentSum, 9, 0.25f));

        if (currentSum <= bestSum)
        {
            continue;
        }

        operations.push_back(makeOperation(Operation::Type::Highlight, -1, -1, currentSum, 10, 0.2f));
        bestSum = currentSum;
        operations.push_back(makeOperation(Operation::Type::Highlight, -1, -1, bestSum, 11, 0.15f));
        bestStart = start;
        operations.push_back(makeOperation(Operation::Type::Window, bestStart, bestStart + k - 1, bestSum, 12, 0.3f));
    }

    operations.push_back(makeOperation(Operation::Type::Highlight, -1, -1, bestSum, 15, 0.2f));
    for (int index = bestStart; index < bestStart + k; ++index)
    {
        operations.push_back(makeOperation(Operation::Type::Done, index, -1, bestSum, 15, 0.12f));
    }

    return operations;
}

std::vector<std::string> SlidingWindowAlgorithm::getCodeLines() const
{
    return {
        "int currentSum = 0;",
        "for (int i = 0; i < k; ++i) {",
        "    currentSum += arr[i];",
        "}",
        "int bestSum = currentSum;",
        "int bestStart = 0;",
        "for (int end = k; end < n; ++end) {",
        "    currentSum += arr[end];",
        "    currentSum -= arr[end - k];",
        "    const int start = end - k + 1;",
        "    if (currentSum > bestSum) {",
        "        bestSum = currentSum;",
        "        bestStart = start;",
        "    }",
        "}",
        "return best window [bestStart, bestStart + k - 1];"};
}

int SlidingWindowAlgorithm::windowSize() const
{
    return windowSize_;
}
