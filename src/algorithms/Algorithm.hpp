#pragma once

#include <vector>
#include "../animation/Operation.hpp"
#include "../graph/Graph.hpp"

template <typename T>
// Algorithm 基类：定义算法接口
class Algorithm
{
public:
    virtual ~Algorithm() = default;

    // 运行算法，返回操作序列

    virtual std::vector<Operation> run(T &data) = 0;
};
