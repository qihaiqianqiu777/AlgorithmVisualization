#include "BaseScene.hpp"

#include "ui/ButtonHelper.hpp"

using namespace sfal;

BaseScene::BaseScene()
{
    initBackButton();
}

void BaseScene::initBackButton()
{
    backButton_.load(Application::Resource::ExitButtonTexture, 0.075f);

    backButton_.setPosition(
        Application::GlobalVideoMode.size.x / 15.0 * 14.0,
        Application::GlobalVideoMode.size.y / 15.0);

}

void BaseScene::handleEvent(const sf::Event& event, sf::RenderWindow& window)
{
    handleBackEvent(event, window);
    handleEventImpl(event, window);
}

void BaseScene::update(float deltaTime)
{
    updateImpl(deltaTime);
}

void BaseScene::render(sf::RenderWindow& window)
{
    renderImpl(window);
    renderBackButton(window);
}

void BaseScene::handleBackEvent(const sf::Event& event, sf::RenderWindow& window)
{
    if (ButtonHelper::handleButtonClick(backButton_, event, window))
    {
        if (isMenu_)
        {
            window.close();
        }

        request_.type = SceneRequest::Type::Pop;
    }
}

void BaseScene::renderBackButton(sf::RenderWindow& window)
{
    backButton_.render(window);
}
