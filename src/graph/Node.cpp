#include "graph/Node.hpp"

#include "core/Application.hpp"

Node::Node()
{
    shape_.setRadius(kRadius);
    shape_.setOrigin({kRadius, kRadius});
    shape_.setPosition(position_);
    refreshAppearance();
}

Node::Node(int id, sf::Vector2f position)
    : id_(id), position_(position)
{
    shape_.setRadius(kRadius);
    shape_.setOrigin({kRadius, kRadius});
    shape_.setPosition(position_);
    refreshAppearance();
}

void Node::setState(NodeState state)
{
    state_ = state;
    refreshAppearance();
}

NodeState Node::getState() const
{
    return state_;
}

void Node::setPendingConnection(bool pending)
{
    pendingConnection_ = pending;
    refreshAppearance();
}

bool Node::isPendingConnection() const
{
    return pendingConnection_;
}

int Node::getId() const
{
    return id_;
}

sf::Vector2f Node::getPosition() const
{
    return position_;
}

void Node::setPosition(sf::Vector2f position)
{
    position_ = position;
    shape_.setPosition(position_);
}

float Node::getRadius() const
{
    return kRadius * shape_.getScale().x;
}

sf::CircleShape &Node::getShape()
{
    return shape_;
}

const sf::CircleShape &Node::getShape() const
{
    return shape_;
}

void Node::render(sf::RenderWindow &window) const
{
    window.draw(shape_);
}

void Node::refreshAppearance()
{
    switch (state_)
    {
    case NodeState::Default:
        shape_.setFillColor(sfal::Application::Color::White);
        break;
    case NodeState::Visited:
        shape_.setFillColor(sfal::Application::Color::Red);
        break;
    case NodeState::Active:
        shape_.setFillColor(sfal::Application::Color::Green);
        break;
    }

    if (pendingConnection_)
    {
        shape_.setOutlineThickness(4.f);
        shape_.setOutlineColor(sfal::Application::Color::Yellow);
    }
    else
    {
        shape_.setOutlineThickness(2.f);
        shape_.setOutlineColor(sfal::Application::Color::Black);
    }
}
