#pragma once

#include "Scene.hpp"
#include "../ui/Button.hpp"
#include "core/Application.hpp"

namespace sfal
{
    class BaseScene : public Scene
    {
    public:
        BaseScene();
        virtual ~BaseScene() = default;

        void handleEvent(const sf::Event& event, sf::RenderWindow& window) override;
        void update(float deltaTime) override;
        void render(sf::RenderWindow& window) override;

    protected:
        virtual void handleEventImpl(const sf::Event& event, sf::RenderWindow& window) {}
        virtual void updateImpl(float deltaTime) {}
        virtual void renderImpl(sf::RenderWindow& window) {}

        Button backButton_;
        bool isMenu_ = false;

    private:
        void initBackButton();
        void handleBackEvent(const sf::Event& event, sf::RenderWindow& window);
        void renderBackButton(sf::RenderWindow& window);
    };
}
