#pragma once
#include "../graph/Graph.hpp"
#include "../graph/Node.hpp"

/*
算法操作类型
*/

struct Operation
{
    enum class Type
    {
        // 图
        VisitNode,
        ActivateNode,

        // 数组
        Compare,
        Swap,
        Assign,

        // 通用
        Highlight,
        Done
    };

    Type type;

    int cur = -1;
    int next = -1;
    int value = 0;

    int codeLine = -1;
    float duration = 0.3f;
};