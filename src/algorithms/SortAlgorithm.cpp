#include "algorithms/SortAlgorithm.hpp"

#include <algorithm>

namespace
{
    Operation makeOperation(
        Operation::Type type,
        int cur = -1,
        int next = -1,
        int value = 0,
        int codeLine = -1,
        float duration = 0.35f)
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

    void markRangeDone(std::vector<Operation> &operations, int first, int last)
    {
        for (int index = first; index <= last; ++index)
        {
            operations.push_back(makeOperation(Operation::Type::Done, index, -1, 0, -1, 0.15f));
        }
    }
}

SortAlgorithm::SortAlgorithm(SortAlgorithmType type)
    : type_(type)
{
}

std::vector<Operation> SortAlgorithm::run(sfal::Bar &data)
{
    if (data.size() < 2)
    {
        std::vector<Operation> operations;
        if (data.size() == 1)
        {
            operations.push_back(makeOperation(Operation::Type::Done, 0, -1, 0, -1, 0.15f));
        }
        return operations;
    }

    switch (type_)
    {
    case SortAlgorithmType::Bubble:
        return bubbleSort(data);
    case SortAlgorithmType::Selection:
        return selectionSort(data);
    case SortAlgorithmType::Insertion:
        return insertionSort(data);
    }

    return {};
}

std::vector<std::string> SortAlgorithm::getCodeLines() const
{
    switch (type_)
    {
    case SortAlgorithmType::Bubble:
        return {
            "for (int end = n - 1; end > 0; --end) {",
            "    bool swapped = false;",
            "    for (int i = 0; i < end; ++i) {",
            "        if (arr[i] > arr[i + 1]) {",
            "            std::swap(arr[i], arr[i + 1]);",
            "            swapped = true;",
            "        }",
            "    }",
            "    if (!swapped) {",
            "        break;",
            "    }",
            "}"};

    case SortAlgorithmType::Selection:
        return {
            "for (int start = 0; start < n; ++start) {",
            "    int minIndex = start;",
            "    for (int i = start + 1; i < n; ++i) {",
            "        if (arr[i] < arr[minIndex]) {",
            "            minIndex = i;",
            "        }",
            "    }",
            "    if (minIndex != start) {",
            "        std::swap(arr[start], arr[minIndex]);",
            "    }",
            "}"};

    case SortAlgorithmType::Insertion:
        return {
            "for (int i = 1; i < n; ++i) {",
            "    const int key = arr[i];",
            "    int j = i;",
            "    while (j > 0 && arr[j - 1] > key) {",
            "        arr[j] = arr[j - 1];",
            "        --j;",
            "    }",
            "    arr[j] = key;",
            "}"};
    }

    return {};
}

std::optional<SortAlgorithm::SortAlgorithmType> SortAlgorithm::typeFromTitle(std::string_view algorithmName)
{
    if (algorithmName == "Bubble Sort" || algorithmName == "Bubble")
    {
        return SortAlgorithmType::Bubble;
    }

    if (algorithmName == "Selection Sort" || algorithmName == "Selection")
    {
        return SortAlgorithmType::Selection;
    }

    if (algorithmName == "Insertion Sort" || algorithmName == "Insertion")
    {
        return SortAlgorithmType::Insertion;
    }

    return std::nullopt;
}

std::vector<Operation> SortAlgorithm::bubbleSort(sfal::Bar &data) const
{
    std::vector<Operation> operations;
    auto &values = data.data();
    const int size = static_cast<int>(values.size());

    for (int end = size - 1; end > 0; --end)
    {
        bool swapped = false;
        operations.push_back(makeOperation(Operation::Type::Highlight, end, -1, 0, 0, 0.2f));
        operations.push_back(makeOperation(Operation::Type::Highlight, -1, -1, 0, 1, 0.2f));

        for (int index = 0; index < end; ++index)
        {
            operations.push_back(makeOperation(Operation::Type::Compare, index, index + 1, 0, 3, 0.3f));

            if (values[index] <= values[index + 1])
            {
                continue;
            }

            std::swap(values[index], values[index + 1]);
            swapped = true;

            operations.push_back(makeOperation(Operation::Type::Swap, index, index + 1, 0, 4, 0.45f));
            operations.push_back(makeOperation(Operation::Type::Highlight, index + 1, -1, 0, 5, 0.15f));
        }

        if (!swapped)
        {
            operations.push_back(makeOperation(Operation::Type::Highlight, -1, -1, 0, 6, 0.2f));
            markRangeDone(operations, 0, end);
            return operations;
        }

        operations.push_back(makeOperation(Operation::Type::Done, end, -1, 0, -1, 0.15f));
    }

    operations.push_back(makeOperation(Operation::Type::Done, 0, -1, 0, -1, 0.15f));
    return operations;
}

std::vector<Operation> SortAlgorithm::selectionSort(sfal::Bar &data) const
{
    std::vector<Operation> operations;
    auto &values = data.data();
    const int size = static_cast<int>(values.size());

    for (int start = 0; start < size; ++start)
    {
        int minIndex = start;
        operations.push_back(makeOperation(Operation::Type::Highlight, start, -1, 0, 0, 0.2f));
        operations.push_back(makeOperation(Operation::Type::Highlight, minIndex, -1, 0, 1, 0.2f));

        for (int index = start + 1; index < size; ++index)
        {
            operations.push_back(makeOperation(Operation::Type::Compare, minIndex, index, 0, 3, 0.3f));

            if (values[index] >= values[minIndex])
            {
                continue;
            }

            minIndex = index;
            operations.push_back(makeOperation(Operation::Type::Highlight, start, minIndex, 0, 4, 0.2f));
        }

        if (minIndex != start)
        {
            operations.push_back(makeOperation(Operation::Type::Highlight, start, minIndex, 0, 5, 0.2f));
            std::swap(values[start], values[minIndex]);
            operations.push_back(makeOperation(Operation::Type::Swap, start, minIndex, 0, 6, 0.45f));
        }

        operations.push_back(makeOperation(Operation::Type::Done, start, -1, 0, -1, 0.15f));
    }

    return operations;
}

std::vector<Operation> SortAlgorithm::insertionSort(sfal::Bar &data) const
{
    std::vector<Operation> operations;
    auto &values = data.data();
    const int size = static_cast<int>(values.size());

    for (int index = 1; index < size; ++index)
    {
        const int key = values[index];
        int current = index;

        operations.push_back(makeOperation(Operation::Type::Highlight, index, -1, 0, 0, 0.2f));
        operations.push_back(makeOperation(Operation::Type::Highlight, index, -1, 0, 1, 0.2f));
        operations.push_back(makeOperation(Operation::Type::Highlight, current, -1, 0, 2, 0.15f));

        while (current > 0)
        {
            operations.push_back(makeOperation(Operation::Type::Compare, current - 1, current, 0, 3, 0.3f));
            if (values[current - 1] <= key)
            {
                break;
            }

            values[current] = values[current - 1];
            operations.push_back(makeOperation(
                Operation::Type::Assign,
                current,
                current - 1,
                values[current - 1],
                4,
                0.35f));

            --current;
            operations.push_back(makeOperation(Operation::Type::Highlight, current, -1, 0, 5, 0.15f));
        }

        values[current] = key;
        operations.push_back(makeOperation(Operation::Type::Assign, current, index, key, 6, 0.35f));
    }

    markRangeDone(operations, 0, size - 1);
    return operations;
}
