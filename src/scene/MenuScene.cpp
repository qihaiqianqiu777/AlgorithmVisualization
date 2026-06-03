#include <SFML/Graphics.hpp>

#include <iostream>
#include <memory>

#include "MenuScene.hpp"
#include "ListScene.hpp"
#include "ui/ButtonHelper.hpp"

using namespace sfal;

MenuScene::MenuScene()
    : button_(2)

{
    
    
    button_[0].load(Application::Resource::MenuListTexture);
    button_[1].load(Application::Resource::MenuPauseTexture);

    button_[0].setPosition(
        Application::GlobalVideoMode.size.x / 3.0,
        Application::GlobalVideoMode.size.y / 5.0 * 3.0);

    button_[1].setPosition(
        Application::GlobalVideoMode.size.x / 2.0,
        Application::GlobalVideoMode.size.y / 5.0 * 3.0);

    isMenu_ = true;
}

void MenuScene::handleEventImpl(const sf::Event& event, sf::RenderWindow& window)
{
    if (ButtonHelper::handleButtonClick(button_[0], event, window))
    {   
        request_.type = SceneRequest::Type::Push;
        request_.scene = std::make_unique<ListScene>();
        std::cout << "List clicked\n";
    }

    if (ButtonHelper::handleButtonClick(button_[1], event, window))
    {
        std::cout << "Start clicked\n";
    }
}

void MenuScene::updateImpl(float deltaTime)
{
    title_.update(sf::seconds(deltaTime));
}

void MenuScene::renderImpl(sf::RenderWindow& window)
{
    title_.render(window);

    for (auto& button : button_)
    {
        button.render(window);
    }
}
