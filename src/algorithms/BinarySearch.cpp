#include "BinarySearch.hpp"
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

}

std::vector<Operation> BinarySearchAlgorithm::run(sfal::Bar &data)
{
    if (data.empty())
    {
        return {};
    }

    return binarySearch(data);
}

std::vector<Operation> BinarySearchAlgorithm::binarySearch(sfal::Bar &data) const
{
    std::vector<Operation> operations;
    const auto &values = data.data();
    int left = 0;
    int right = static_cast<int>(values.size()) - 1;

    while (left <= right)
    {
        const int mid = left + (right - left) / 2;
        operations.push_back(makeOperation(Operation::Type::Highlight, mid, -1, 0, 0.3f));

        if (values[mid] == data.target())
        {
            operations.push_back(makeOperation(Operation::Type::Done, mid, -1, 1));
            break;
        }
        else if (values[mid] < data.target())
        {
            operations.push_back(makeOperation(Operation::Type::Highlight, mid, -1, 2, 0.2f));
            left = mid + 1;
            operations.push_back(makeOperation(Operation::Type::Highlight, mid, -1, 3, 0.2f));
        }
        else
        {
            operations.push_back(makeOperation(Operation::Type::Highlight, mid, -1, 4, 0.2f));
            right = mid - 1;
            operations.push_back(makeOperation(Operation::Type::Highlight, mid, -1, 5, 0.2f));
        }
    }

    return operations;
}

std::vector<std::string> BinarySearchAlgorithm::getCodeLines() const
{
    return {
        "function binarySearch(arr, target):",
        "    left = 0",
        "    right = arr.length - 1",
        "    while left <= right:",
        "        mid = left + (right - left) // 2",
        "        if arr[mid] == target:",
        "            return mid",
        "        else if arr[mid] < target:",
        "            left = mid + 1",
        "        else:",
        "            right = mid - 1",
        "    return -1"};
}
