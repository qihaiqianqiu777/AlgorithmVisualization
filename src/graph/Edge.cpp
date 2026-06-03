#include "Edge.hpp"

Edge::Edge(int from, int to, int weight)
    : m_from(from), m_to(to), m_weight(weight)
{
}

int Edge::getFrom() const
{
    return m_from;
}

int Edge::getTo() const
{
    return m_to;
}

int Edge::getWeight() const
{
    return m_weight;
}