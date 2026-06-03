#pragma once

#include <SFML/Graphics.hpp>

#include <array>
#include <cstdint>
#include <string>
#include <vector>

#include "BaseScene.hpp"
#include "animation/CodeHighlighter.hpp"
#include "control/Control.hpp"
#include "graph/Graph.hpp"

namespace sfal
{
    class AlgorithmScene : public BaseScene
    {
    public:
        struct SceneConfig
        {
            std::string title;
            std::string subtitle;
            std::string hint;
            std::string unsupportedStatus;
            std::vector<std::string> codeLines;
            bool playbackSupported = true;
        };

    protected:
        explicit AlgorithmScene(SceneConfig config);

        void handleEventImpl(const sf::Event& event, sf::RenderWindow& window) override;
        void updateImpl(float deltaTime) override;
        void renderImpl(sf::RenderWindow& window) override;

        virtual std::vector<Operation> buildOperations(Graph& graph) const = 0;

    private:
        struct ClickState
        {
            bool valid = false;
            bool hitRemovableTarget = false;
            sf::Time time = sf::Time::Zero;
            sf::Vector2f position{};
        };

        enum class ControlButtonId
        {
            Run,
            Pause,
            Step,
            Reset
        };

        struct ControlButton
        {
            ControlButtonId id;
            sf::RectangleShape shape{{1.f, 1.f}};
            sf::Text label;
            sf::Color baseColor;
            bool enabled = true;
            bool hovered = false;
        };

        static constexpr float kDoubleClickDistance = 16.f;
        static constexpr int kDoubleClickMs = 300;

        std::string algorithmName_;
        std::string unsupportedStatus_;
        bool playbackSupported_ = true;
        Graph graph_;
        Control control_;
        CodeHighlighter codeHighlighter_;
        sf::RectangleShape contentPanel_;
        sf::RectangleShape graphPanel_;
        sf::RectangleShape codePanel_;
        sf::Text titleText_;
        sf::Text subtitleText_;
        sf::Text hintText_;
        sf::Text statusText_;
        sf::Clock clickClock_;
        ClickState leftClickState_;
        ClickState rightClickState_;
        std::vector<ControlButton> controlButtons_;
        sf::Vector2f mousePosition_{};
        bool isPlaying_ = false;
        float playbackCountdown_ = 0.f;

        void centerText(sf::Text& text) const;
        bool containsPoint(const sf::FloatRect& bounds, sf::Vector2f point) const;
        bool isInsideGraphCanvas(sf::Vector2f point) const;
        sf::Vector2f clampToGraphCanvas(sf::Vector2f point) const;
        bool isDoubleClick(const ClickState& state, sf::Time now, sf::Vector2f position) const;
        void rememberClick(ClickState& state, sf::Time now, sf::Vector2f position, bool hitRemovableTarget);
        void syncPreviewConnectionTarget(sf::RenderWindow& window);
        bool editingEnabled() const;
        void invalidatePlayback();
        bool prepareOperationsIfNeeded();
        void executeNextOperation();
        void applyOperation(const Operation& operation);
        void resetPlayback(bool keepOperations = true);
        void updateStatusText();
        void initializeLayout();
        void initializeControlButtons();
        void updateControlButtonsEnabled();
        void updateControlButtonsHover();
        bool handleControlButtonClick(sf::Vector2f mousePosition);
        void triggerControlButton(ControlButtonId id);
        void setButtonVisual(ControlButton& button);
        void renderCodePanel(sf::RenderWindow& window);
        void renderControlButtons(sf::RenderWindow& window);
    };
}
