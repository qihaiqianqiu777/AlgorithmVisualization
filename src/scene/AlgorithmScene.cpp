#include "AlgorithmScene.hpp"

#include <algorithm>
#include <sstream>
#include <utility>

#include "core/Application.hpp"

using namespace sfal;

namespace
{
    constexpr float kPlaybackFallbackDuration = 0.45f;

    std::string formatProgress(std::size_t current, std::size_t total)
    {
        std::ostringstream stream;
        stream << current << " / " << total;
        return stream.str();
    }
}

AlgorithmScene::AlgorithmScene(SceneConfig config)
    : algorithmName_(std::move(config.title)),
      unsupportedStatus_(std::move(config.unsupportedStatus)),
      playbackSupported_(config.playbackSupported),
      titleText_(Application::GlobalFont, algorithmName_, 52),
      subtitleText_(Application::GlobalFont, config.subtitle, 22),
      hintText_(Application::GlobalFont, config.hint, 18),
      statusText_(Application::GlobalFont, "", 20)
{
    initializeLayout();
    initializeControlButtons();

    titleText_.setFillColor(Application::Color::Blue);
    titleText_.setStyle(sf::Text::Bold);
    centerText(titleText_);

    subtitleText_.setFillColor(Application::Color::TextSecondary);
    centerText(subtitleText_);

    hintText_.setFillColor(Application::Color::TextMuted);
    centerText(hintText_);

    statusText_.setFillColor(Application::Color::TextSecondary);
    codeHighlighter_.setCodeLines(std::move(config.codeLines));

    updateStatusText();
    updateControlButtonsEnabled();
    updateControlButtonsHover();
}

void AlgorithmScene::handleEventImpl(const sf::Event& event, sf::RenderWindow& window)
{
    if (const auto* mouseMoved = event.getIf<sf::Event::MouseMoved>())
    {
        mousePosition_ = window.mapPixelToCoords({mouseMoved->position.x, mouseMoved->position.y});
        updateControlButtonsHover();

        if (editingEnabled())
        {
            syncPreviewConnectionTarget(window);
        }
        else
        {
            graph_.clearPreviewConnectionTarget();
        }

        return;
    }

    const auto* mousePressed = event.getIf<sf::Event::MouseButtonPressed>();
    if (!mousePressed)
    {
        return;
    }

    mousePosition_ = window.mapPixelToCoords({mousePressed->position.x, mousePressed->position.y});
    updateControlButtonsHover();

    if (mousePressed->button == sf::Mouse::Button::Left &&
        handleControlButtonClick(mousePosition_))
    {
        return;
    }

    if (!editingEnabled())
    {
        graph_.clearPreviewConnectionTarget();
        return;
    }

    if (!isInsideGraphCanvas(mousePosition_))
    {
        graph_.clearPreviewConnectionTarget();
        return;
    }

    const sf::Vector2f clampedPosition = clampToGraphCanvas(mousePosition_);
    const sf::Time now = clickClock_.getElapsedTime();
    const std::size_t nodeCountBefore = graph_.getNodes().size();
    const std::size_t edgeCountBefore = graph_.getEdges().size();

    if (mousePressed->button == sf::Mouse::Button::Left)
    {
        const bool hitNode = graph_.hasNodeAt(clampedPosition);

        if (isDoubleClick(leftClickState_, now, clampedPosition) &&
            leftClickState_.hitRemovableTarget &&
            hitNode)
        {
            graph_.handleDoubleLeftClick(clampedPosition);
        }
        else
        {
            graph_.handleLeftClick(clampedPosition);
        }

        rememberClick(leftClickState_, now, clampedPosition, hitNode);
    }
    else if (mousePressed->button == sf::Mouse::Button::Right)
    {
        const bool hitEdge = graph_.hasEdgeAt(clampedPosition);
        graph_.clearPreviewConnectionTarget();

        if (isDoubleClick(rightClickState_, now, clampedPosition) &&
            rightClickState_.hitRemovableTarget &&
            hitEdge)
        {
            graph_.handleDoubleRightClick(clampedPosition);
        }
        else
        {
            graph_.handleRightClick(clampedPosition);
        }

        rememberClick(rightClickState_, now, clampedPosition, hitEdge);
    }

    if (graph_.getNodes().size() != nodeCountBefore ||
        graph_.getEdges().size() != edgeCountBefore)
    {
        invalidatePlayback();
    }

    syncPreviewConnectionTarget(window);
}

void AlgorithmScene::updateImpl(float deltaTime)
{
    if (isPlaying_)
    {
        playbackCountdown_ -= deltaTime;

        while (isPlaying_ && playbackCountdown_ <= 0.f)
        {
            executeNextOperation();

            if (!control_.canStepForward())
            {
                isPlaying_ = false;
                break;
            }
        }
    }

    updateStatusText();
    updateControlButtonsEnabled();
    updateControlButtonsHover();
}

void AlgorithmScene::renderImpl(sf::RenderWindow& window)
{
    window.draw(titleText_);
    window.draw(subtitleText_);
    window.draw(contentPanel_);
    window.draw(graphPanel_);
    graph_.render(window);
    renderCodePanel(window);
    window.draw(statusText_);
    renderControlButtons(window);
    window.draw(hintText_);
}

void AlgorithmScene::centerText(sf::Text& text) const
{
    const sf::FloatRect bounds = text.getLocalBounds();
    text.setOrigin({
        bounds.position.x + bounds.size.x / 2.f,
        bounds.position.y + bounds.size.y / 2.f
    });
}

bool AlgorithmScene::containsPoint(const sf::FloatRect& bounds, sf::Vector2f point) const
{
    return point.x >= bounds.position.x &&
           point.x <= bounds.position.x + bounds.size.x &&
           point.y >= bounds.position.y &&
           point.y <= bounds.position.y + bounds.size.y;
}

bool AlgorithmScene::isInsideGraphCanvas(sf::Vector2f point) const
{
    return containsPoint(graphPanel_.getGlobalBounds(), point);
}

sf::Vector2f AlgorithmScene::clampToGraphCanvas(sf::Vector2f point) const
{
    const float padding = Node::kRadius + 8.f;
    const sf::FloatRect bounds = graphPanel_.getGlobalBounds();

    return {
        std::clamp(point.x, bounds.position.x + padding, bounds.position.x + bounds.size.x - padding),
        std::clamp(point.y, bounds.position.y + padding, bounds.position.y + bounds.size.y - padding)
    };
}

bool AlgorithmScene::isDoubleClick(const ClickState& state, sf::Time now, sf::Vector2f position) const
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

void AlgorithmScene::rememberClick(
    ClickState& state,
    sf::Time now,
    sf::Vector2f position,
    bool hitRemovableTarget)
{
    state.valid = true;
    state.hitRemovableTarget = hitRemovableTarget;
    state.time = now;
    state.position = position;
}

void AlgorithmScene::syncPreviewConnectionTarget(sf::RenderWindow& window)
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

bool AlgorithmScene::editingEnabled() const
{
    return !isPlaying_ && control_.currentStep() == 0;
}

void AlgorithmScene::invalidatePlayback()
{
    isPlaying_ = false;
    playbackCountdown_ = 0.f;
    control_.clear();
    codeHighlighter_.clearHighlights();
    graph_.resetVisualizationState();
}

bool AlgorithmScene::prepareOperationsIfNeeded()
{
    if (!playbackSupported_)
    {
        return false;
    }

    if (!control_.empty())
    {
        if (control_.currentStep() == 0)
        {
            graph_.resetVisualizationState();
            codeHighlighter_.clearHighlights();
        }

        return true;
    }

    if (graph_.getNodes().empty())
    {
        return false;
    }

    graph_.resetVisualizationState();
    codeHighlighter_.clearHighlights();
    control_.load(buildOperations(graph_));
    return !control_.empty();
}

void AlgorithmScene::executeNextOperation()
{
    const Operation* operation = control_.stepForward();
    if (!operation)
    {
        isPlaying_ = false;
        playbackCountdown_ = 0.f;
        return;
    }

    applyOperation(*operation);
    playbackCountdown_ += std::max(operation->duration, kPlaybackFallbackDuration);
}

void AlgorithmScene::applyOperation(const Operation& operation)
{
    codeHighlighter_.apply(operation);

    if (operation.cur >= 0 && !graph_.getNodes().contains(operation.cur))
    {
        return;
    }

    switch (operation.type)
    {
    case Operation::Type::ActivateNode:
        if (graph_.getNode(operation.cur).getState() != NodeState::Visited)
        {
            graph_.getNode(operation.cur).setState(NodeState::Active);
        }
        break;
    case Operation::Type::VisitNode:
        graph_.getNode(operation.cur).setState(NodeState::Visited);
        break;
    case Operation::Type::Highlight:
    case Operation::Type::Compare:
    case Operation::Type::Swap:
    case Operation::Type::Assign:
    case Operation::Type::Done:
        break;
    }
}

void AlgorithmScene::resetPlayback(bool keepOperations)
{
    isPlaying_ = false;
    playbackCountdown_ = 0.f;
    graph_.resetVisualizationState();
    codeHighlighter_.clearHighlights();

    if (keepOperations)
    {
        control_.reset();
    }
    else
    {
        control_.clear();
    }
}

void AlgorithmScene::updateStatusText()
{
    std::string status;

    if (!playbackSupported_)
    {
        status = unsupportedStatus_;
    }
    else if (graph_.getNodes().empty())
    {
        status = "Add at least one node to run the algorithm.";
    }
    else if (isPlaying_)
    {
        status = "Running step " + formatProgress(control_.currentStep(), control_.totalSteps());
    }
    else if (control_.finished())
    {
        status = "Finished " + formatProgress(control_.currentStep(), control_.totalSteps()) + ".";
    }
    else if (!control_.empty() && control_.currentStep() > 0)
    {
        status = "Paused at step " + formatProgress(control_.currentStep(), control_.totalSteps()) + ".";
    }
    else
    {
        status = "Graph editing is enabled. Build a graph, then click Run or Step.";
    }

    statusText_.setString(status);

    const float windowWidth = static_cast<float>(Application::GlobalVideoMode.size.x);
    const float windowHeight = static_cast<float>(Application::GlobalVideoMode.size.y);
    const sf::FloatRect contentBounds = contentPanel_.getGlobalBounds();

    titleText_.setPosition({windowWidth / 2.f, windowHeight * 0.09f});
    subtitleText_.setPosition({windowWidth / 2.f, windowHeight * 0.15f});
    hintText_.setPosition({windowWidth / 2.f, windowHeight * 0.93f});
    statusText_.setPosition({
        contentBounds.position.x + 28.f,
        contentBounds.position.y + 26.f
    });
}

void AlgorithmScene::initializeLayout()
{
    const sf::Vector2f windowSize{
        static_cast<float>(Application::GlobalVideoMode.size.x),
        static_cast<float>(Application::GlobalVideoMode.size.y)
    };

    contentPanel_.setSize({windowSize.x * 0.86f, windowSize.y * 0.72f});
    contentPanel_.setOrigin(contentPanel_.getSize() / 2.f);
    contentPanel_.setPosition({windowSize.x / 2.f, windowSize.y * 0.56f});
    contentPanel_.setFillColor(Application::Color::Panel);
    contentPanel_.setOutlineColor(Application::Color::PanelOutline);
    contentPanel_.setOutlineThickness(2.f);

    const sf::FloatRect contentBounds = contentPanel_.getGlobalBounds();
    constexpr float padding = 28.f;
    constexpr float headerHeight = 66.f;
    constexpr float buttonRowHeight = 72.f;
    constexpr float gap = 22.f;

    const float panelTop = contentBounds.position.y + headerHeight;
    const float panelHeight = contentBounds.size.y - headerHeight - buttonRowHeight - padding;
    const float graphWidth = contentBounds.size.x * 0.58f;
    const float codeWidth = contentBounds.size.x - graphWidth - padding * 2.f - gap;

    graphPanel_.setSize({graphWidth, panelHeight});
    graphPanel_.setPosition({contentBounds.position.x + padding, panelTop});
    graphPanel_.setFillColor(Application::Color::GraphPanel);
    graphPanel_.setOutlineThickness(2.f);
    graphPanel_.setOutlineColor(Application::Color::CanvasOutline);

    codePanel_.setSize({codeWidth, panelHeight});
    codePanel_.setPosition({
        graphPanel_.getPosition().x + graphPanel_.getSize().x + gap,
        panelTop
    });
    codePanel_.setFillColor(Application::Color::CodePanel);
    codePanel_.setOutlineThickness(2.f);
    codePanel_.setOutlineColor(Application::Color::CanvasOutline);
}

void AlgorithmScene::initializeControlButtons()
{
    controlButtons_.clear();
    controlButtons_.reserve(4);

    const std::array<std::pair<ControlButtonId, std::pair<const char*, sf::Color>>, 4> buttonConfigs{{
        {ControlButtonId::Run, {"Run", Application::Color::RunButton}},
        {ControlButtonId::Pause, {"Pause", Application::Color::PauseButton}},
        {ControlButtonId::Step, {"Step", Application::Color::StepButton}},
        {ControlButtonId::Reset, {"Reset", Application::Color::ResetButton}}
    }};

    const sf::FloatRect contentBounds = contentPanel_.getGlobalBounds();
    const sf::Vector2f buttonSize{112.f, 42.f};
    const float gap = 18.f;
    const float totalWidth = buttonSize.x * static_cast<float>(buttonConfigs.size()) +
                             gap * static_cast<float>(buttonConfigs.size() - 1);
    const float startX = contentBounds.position.x + (contentBounds.size.x - totalWidth) * 0.5f;
    const float y = contentBounds.position.y + contentBounds.size.y - 52.f;

    for (std::size_t i = 0; i < buttonConfigs.size(); ++i)
    {
        ControlButton button{
            .id = buttonConfigs[i].first,
            .label = sf::Text(Application::GlobalFont, buttonConfigs[i].second.first, 18),
            .baseColor = buttonConfigs[i].second.second
        };

        button.shape.setSize(buttonSize);
        button.shape.setOrigin(buttonSize / 2.f);
        button.shape.setPosition({startX + buttonSize.x * 0.5f + i * (buttonSize.x + gap), y});

        button.label.setFillColor(Application::Color::White);
        button.label.setStyle(sf::Text::Bold);
        centerText(button.label);
        button.label.setPosition(button.shape.getPosition());

        controlButtons_.push_back(std::move(button));
    }
}

void AlgorithmScene::updateControlButtonsEnabled()
{
    const bool hasGraph = !graph_.getNodes().empty();
    const bool canPrepare = playbackSupported_ && hasGraph;

    for (auto& button : controlButtons_)
    {
        switch (button.id)
        {
        case ControlButtonId::Run:
            button.enabled = canPrepare && !isPlaying_;
            break;
        case ControlButtonId::Pause:
            button.enabled = isPlaying_;
            break;
        case ControlButtonId::Step:
            button.enabled = canPrepare && !isPlaying_ &&
                             (control_.empty() || control_.canStepForward());
            break;
        case ControlButtonId::Reset:
            button.enabled = playbackSupported_ && !control_.empty();
            break;
        }
    }
}

void AlgorithmScene::updateControlButtonsHover()
{
    for (auto& button : controlButtons_)
    {
        button.hovered = button.enabled &&
                         containsPoint(button.shape.getGlobalBounds(), mousePosition_);
    }
}

bool AlgorithmScene::handleControlButtonClick(sf::Vector2f mousePosition)
{
    for (auto& button : controlButtons_)
    {
        if (!button.enabled)
        {
            continue;
        }

        if (!containsPoint(button.shape.getGlobalBounds(), mousePosition))
        {
            continue;
        }

        triggerControlButton(button.id);
        return true;
    }

    return false;
}

void AlgorithmScene::triggerControlButton(ControlButtonId id)
{
    switch (id)
    {
    case ControlButtonId::Run:
        if (!prepareOperationsIfNeeded())
        {
            return;
        }

        if (control_.finished())
        {
            resetPlayback(true);
        }

        isPlaying_ = true;
        playbackCountdown_ = 0.f;
        break;

    case ControlButtonId::Pause:
        isPlaying_ = false;
        playbackCountdown_ = 0.f;
        break;

    case ControlButtonId::Step:
        if (!prepareOperationsIfNeeded() || !control_.canStepForward())
        {
            return;
        }

        isPlaying_ = false;
        playbackCountdown_ = 0.f;
        executeNextOperation();
        break;

    case ControlButtonId::Reset:
        resetPlayback(true);
        break;
    }

    updateStatusText();
    updateControlButtonsEnabled();
    updateControlButtonsHover();
}

void AlgorithmScene::setButtonVisual(ControlButton& button)
{
    sf::Color fill = button.baseColor;

    if (!button.enabled)
    {
        fill.a = 90;
    }
    else if (button.hovered)
    {
        fill.r = static_cast<std::uint8_t>(std::min(static_cast<int>(fill.r) + 18, 255));
        fill.g = static_cast<std::uint8_t>(std::min(static_cast<int>(fill.g) + 18, 255));
        fill.b = static_cast<std::uint8_t>(std::min(static_cast<int>(fill.b) + 18, 255));
        fill.a = 255;
    }

    button.shape.setFillColor(fill);
    button.shape.setOutlineThickness(button.hovered && button.enabled ? 2.f : 0.f);
    button.shape.setOutlineColor(Application::Color::ButtonOutline);
    button.label.setFillColor(button.enabled
        ? Application::Color::White
        : Application::Color::ButtonDisabledText);
    button.label.setPosition(button.shape.getPosition());
}

void AlgorithmScene::renderCodePanel(sf::RenderWindow& window)
{
    window.draw(codePanel_);

    sf::Text panelTitle(Application::GlobalFont, "Pseudo Code", 24);
    panelTitle.setFillColor(Application::Color::TextPrimary);
    panelTitle.setStyle(sf::Text::Bold);
    panelTitle.setPosition({
        codePanel_.getPosition().x + 18.f,
        codePanel_.getPosition().y + 16.f
    });
    window.draw(panelTitle);

    const auto& codeLines = codeHighlighter_.getCodeLines();
    const float lineHeight = 28.f;
    const float left = codePanel_.getPosition().x + 16.f;
    float top = codePanel_.getPosition().y + 54.f;
    const float width = codePanel_.getSize().x - 32.f;

    for (std::size_t i = 0; i < codeLines.size(); ++i)
    {
        sf::RectangleShape background({width, lineHeight - 3.f});
        background.setPosition({left, top});
        background.setFillColor(codeHighlighter_.isHighlighted(static_cast<int>(i))
            ? Application::Color::CodeHighlight
            : Application::Color::Transparent);
        window.draw(background);

        std::ostringstream numberedLine;
        numberedLine << (i + 1) << ". " << codeLines[i];

        sf::Text lineText(Application::GlobalFont, numberedLine.str(), 18);
        lineText.setFillColor(Application::Color::TextSecondary);
        lineText.setPosition({left + 10.f, top + 2.f});
        window.draw(lineText);

        top += lineHeight;
    }
}

void AlgorithmScene::renderControlButtons(sf::RenderWindow& window)
{
    for (auto& button : controlButtons_)
    {
        setButtonVisual(button);
        window.draw(button.shape);
        window.draw(button.label);
    }
}
