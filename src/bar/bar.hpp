#pragma once

#include <cstddef>
#include <vector>

namespace sfal
{
    class Bar
    {
    public:
        Bar() = default;
        explicit Bar(std::vector<int> data);
        std::vector<int> &data();
        std::vector<int> &data_binary();
        const std::vector<int> &data() const;

        void setData(std::vector<int> newData);
        bool empty() const;
        std::size_t size() const;
        int maxValue() const;

        int target() const;
        void setTarget(int newTarget);

    private:
        std::vector<int> data_;
        std::vector<int> data_binary_; // 用于二分搜索等需要预排序数据的算法，保持与 data_ 同步但始终排序。
        int target_;                   // 用于搜索算法，表示当前的目标值，可以在需要时设置和获取。
    };
}
