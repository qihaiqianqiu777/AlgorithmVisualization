#pragma once

#include <SFML/Graphics.hpp>

enum class NodeState
{
    Default,
    Visited,
    Active
};

class Node
{
public:
    static constexpr float kRadius = 20.f;

    Node();
    Node(int id, sf::Vector2f position);

    void setState(NodeState state);
    NodeState getState() const;

    void setPendingConnection(bool pending);
    bool isPendingConnection() const;

    int getId() const;

    sf::Vector2f getPosition() const;
    void setPosition(sf::Vector2f position);
    float getRadius() const;

    sf::CircleShape& getShape();
    const sf::CircleShape& getShape() const;

    void render(sf::RenderWindow& window) const;

private:
    void refreshAppearance();

    int id_ = -1;
    sf::Vector2f position_{};
    NodeState state_ = NodeState::Default;
    bool pendingConnection_ = false;
    sf::CircleShape shape_;
};
