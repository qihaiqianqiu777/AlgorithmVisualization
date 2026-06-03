#include "GraphAlgorithmScene.hpp"

#include <algorithm>

using namespace sfal;

GraphAlgorithmScene::GraphAlgorithmScene(SceneConfig config)
    : AlgorithmScene(std::move(config))
{
    refreshSceneUiState();
}

Graph &GraphAlgorithmScene::graph()
{
    return graph_;
}

const Graph &GraphAlgorithmScene::graph() const
{
    return graph_;
}

void GraphAlgorithmScene::handleVisualizationEvent(const sf::Event &event, sf::RenderWindow &window)
{
    // 图场景把鼠标事件翻译为“加点 / 连边 / 设起点 / 删除”的编辑动作。
    if (event.is<sf::Event::MouseMoved>())
    {
        syncPreviewConnectionTarget(window);
        return;
    }

    const auto *mousePressed = event.getIf<sf::Event::MouseButtonPressed>();
    if (!mousePressed)
    {
        return;
    }

    const sf::Vector2f position = mousePosition();
    if (!isInsideGraphCanvas(position))
    {
        graph_.clearPreviewConnectionTarget();
        return;
    }

    const sf::Vector2f clampedPosition = clampToGraphCanvas(position);
    const sf::Time now = clickClock_.getElapsedTime();

    const std::size_t nodeCountBefore = graph_.getNodes().size();
    const std::size_t edgeCountBefore = graph_.getEdges().size();
    const int startNodeBefore = graph_.getStartNodeId();

    if (mousePressed->button == sf::Mouse::Button::Left)
    {
        const bool hitNode = graph_.hasNodeAt(clampedPosition);
        const bool isDouble =
            isDoubleClick(leftClickState_, now, clampedPosition) &&
            leftClickState_.hitRemovableTarget &&
            hitNode;

        if (isDouble)
        {
            graph_.handleDoubleLeftClick(clampedPosition);
            leftClickState_.valid = false;
            suppressNextLeftClick_ = true;
        }
        else
        {
            if (suppressNextLeftClick_)
            {
                suppressNextLeftClick_ = false;
            }
            else
            {
                graph_.handleLeftClick(clampedPosition);
            }

            rememberClick(leftClickState_, now, clampedPosition, hitNode);
        }
    }
    else if (mousePressed->button == sf::Mouse::Button::Right)
    {
        const bool hitEdge = graph_.hasEdgeAt(clampedPosition);
        graph_.clearPreviewConnectionTarget();

        const bool isDouble =
            isDoubleClick(rightClickState_, now, clampedPosition) &&
            rightClickState_.hitRemovableTarget &&
            hitEdge;

        if (isDouble)
        {
            graph_.handleDoubleRightClick(clampedPosition);
            rightClickState_.valid = false;
            suppressNextRightClick_ = true;
        }
        else
        {
            if (suppressNextRightClick_)
            {
                suppressNextRightClick_ = false;
            }
            else
            {
                graph_.handleRightClick(clampedPosition);
            }

            rememberClick(rightClickState_, now, clampedPosition, hitEdge);
        }
    }
    else if (mousePressed->button == sf::Mouse::Button::Middle)
    {
        graph_.handleMouseMiddleClick(clampedPosition);
    }

    const bool graphChanged =
        graph_.getNodes().size() != nodeCountBefore ||
        graph_.getEdges().size() != edgeCountBefore ||
        graph_.getStartNodeId() != startNodeBefore;

    if (graphChanged)
    {
        invalidatePlayback();
    }

    syncPreviewConnectionTarget(window);
}

void GraphAlgorithmScene::renderVisualization(sf::RenderWindow &window)
{
    graph_.render(window);
}

void GraphAlgorithmScene::clearVisualizationInteraction()
{
    graph_.clearPreviewConnectionTarget();
}

bool GraphAlgorithmScene::hasVisualizationData() const
{
    return !graph_.getNodes().empty();
}

void GraphAlgorithmScene::resetVisualizationState()
{
    graph_.resetVisualizationState();
}

// 访问态和高亮态由算法操作驱动，不随用户编辑而改变。
void GraphAlgorithmScene::applyVisualizationOperation(const Operation &operation)
{
    if (operation.cur >= 0 && !graph_.getNodes().contains(operation.cur))
    {
        return;
    }

    switch (operation.type)
    {
    case Operation::Type::ActivateNode:
        graph_.clearHighlightedEdge();
        if (graph_.getNode(operation.cur).getState() != NodeState::Visited)
        {
            graph_.getNode(operation.cur).setState(NodeState::Active);
        }
        break;

    case Operation::Type::VisitNode:
        graph_.clearHighlightedEdge();
        graph_.getNode(operation.cur).setState(NodeState::Visited);
        break;

    case Operation::Type::Highlight:
        if (operation.cur >= 0 &&
            operation.next >= 0 &&
            graph_.getNodes().contains(operation.next))
        {
            graph_.setHighlightedEdge(std::make_pair(operation.cur, operation.next));
        }
        else
        {
            graph_.clearHighlightedEdge();
        }
        break;

    case Operation::Type::Compare:
    case Operation::Type::Swap:
    case Operation::Type::Assign:
    case Operation::Type::Window:
    case Operation::Type::Done:
        break;
    }
}

std::vector<Operation> GraphAlgorithmScene::buildOperations()
{
    return buildGraphOperations(graph_);
}

std::string GraphAlgorithmScene::idleStatusText() const
{
    return "Left click adds nodes, right click links them, and middle click selects the start node.";
}

std::string GraphAlgorithmScene::emptyDataStatusText() const
{
    return "Add at least one node to run the algorithm.";
}

bool GraphAlgorithmScene::containsPoint(const sf::FloatRect &bounds, sf::Vector2f point) const
{
    return point.x >= bounds.position.x &&
           point.x <= bounds.position.x + bounds.size.x &&
           point.y >= bounds.position.y &&
           point.y <= bounds.position.y + bounds.size.y;
}

// 判断点击位置是否在画布内，允许有少量溢出以方便点击边缘的节点。
bool GraphAlgorithmScene::isInsideGraphCanvas(sf::Vector2f point) const
{
    return containsPoint(visualizationPanel().getGlobalBounds(), point);
}

sf::Vector2f GraphAlgorithmScene::clampToGraphCanvas(sf::Vector2f point) const
{
    const float padding = Node::kRadius + 8.f;
    const sf::FloatRect bounds = visualizationPanel().getGlobalBounds();

    return {
        std::clamp(point.x, bounds.position.x + padding, bounds.position.x + bounds.size.x - padding),
        std::clamp(point.y, bounds.position.y + padding, bounds.position.y + bounds.size.y - padding)};
}

bool GraphAlgorithmScene::isDoubleClick(const ClickState &state, sf::Time now, sf::Vector2f position) const
{
    if (!state.valid)
    {
        return false;
    }

    const sf::Time elapsed = now - state.time;
    if (elapsed > sf::milliseconds(kDoubleClickMs))
    {
        return false;
    }

    const float dx = position.x - state.position.x;
    const float dy = position.y - state.position.y;
    return dx * dx + dy * dy <= kDoubleClickDistance * kDoubleClickDistance;
}
// 记录点击状态以供后续双击判断。
void GraphAlgorithmScene::rememberClick(
    ClickState &state,
    sf::Time now,
    sf::Vector2f position,
    bool hitRemovableTarget)
{
    state.valid = true;
    state.hitRemovableTarget = hitRemovableTarget;
    state.time = now;
    state.position = position;
}

// 鼠标移动时如果有且仅有一个待连接节点，则在鼠标位置显示预览连线。
void GraphAlgorithmScene::syncPreviewConnectionTarget(sf::RenderWindow &window)
{
    if (graph_.getPendingConnectionNodes().size() != 1)
    {
        graph_.clearPreviewConnectionTarget();
        return;
    }

    const sf::Vector2f position = window.mapPixelToCoords(sf::Mouse::getPosition(window));
    if (!isInsideGraphCanvas(position))
    {
        graph_.clearPreviewConnectionTarget();
        return;
    }

    graph_.setPreviewConnectionTarget(clampToGraphCanvas(position));
}
