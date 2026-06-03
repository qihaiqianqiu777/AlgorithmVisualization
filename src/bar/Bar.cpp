#include "bar.hpp"

#include <algorithm>
#include <utility>

using namespace sfal;

Bar::Bar(std::vector<int> data)
    : data_(std::move(data)),
      data_binary_(data_),

{
}

std::vector<int> &Bar::data()
{
    return data_;
}

std::vector<int> &Bar::data_binary()
{
    auto sorted = data_;
    std::sort(sorted.begin(), sorted.end());
    data_binary_ = std::move(sorted);
    return data_binary_;
}

const std::vector<int> &Bar::data() const
{
    return data_;
}

void Bar::setData(std::vector<int> newData)
{
    data_ = std::move(newData);
}

bool Bar::empty() const
{
    return data_.empty();
}

std::size_t Bar::size() const
{
    return data_.size();
}

int Bar::maxValue() const
{
    if (data_.empty())
    {
        return 0;
    }

    return *std::max_element(data_.begin(), data_.end());
}
