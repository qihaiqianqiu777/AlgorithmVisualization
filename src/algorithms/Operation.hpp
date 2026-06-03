#pragma once

#include "../graph/Graph.hpp"
#include "../graph/Node.hpp"

/*
算法操作类型。
*/
struct Operation
{
    enum class Type
    {
        // 图可视化
        VisitNode,
        ActivateNode,

        // 数组可视化
        Compare,
        Swap,
        Assign,
        Window,
        Search,

        // 通用
        Highlight,
        Done

        // 其他类型可以在需要时添加，例如特定于某些算法的操作类型。
    };

    Type type;

    int cur = -1;
    int next = -1;
    int value = 0;

    int codeLine = -1;
    float duration = 0.3f;
};
