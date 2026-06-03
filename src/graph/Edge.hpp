#pragma once

class Edge
{
public:
    Edge(int from, int to, int weight = 1);

    int getFrom() const;
    int getTo() const;
    int getWeight() const;

private:
    int m_from;
    int m_to;
    int m_weight;
};