#include "core/Application.hpp"

#include "scene/MenuScene.hpp"

using namespace sfal;

const sf::Color Application::Color::Blue = sf::Color(0x3498dbff);
const sf::Color Application::Color::Green = sf::Color(0x2ecc71ff);
const sf::Color Application::Color::Red = sf::Color(0xff0000ff);
const sf::Color Application::Color::Yellow = sf::Color(0xf1c40fff);
const sf::Color Application::Color::Background = sf::Color(0xeaeaeaee);
const sf::Color Application::Color::Grid = sf::Color(0x3c3c3cff);
const sf::Color Application::Color::White = sf::Color(0xffffffff);
const sf::Color Application::Color::Black = sf::Color(0x202124ff);
const sf::Color Application::Color::TextPrimary = sf::Color(0x30363dff);
const sf::Color Application::Color::TextSecondary = sf::Color(0x4d5966ff);
const sf::Color Application::Color::TextMuted = sf::Color(0x6d7782ff);
const sf::Color Application::Color::Panel = sf::Color(0xf7f8faff);
const sf::Color Application::Color::PanelOutline = sf::Color(0x3c3c3c55);
const sf::Color Application::Color::GraphPanel = sf::Color(0xffffffff);
const sf::Color Application::Color::CodePanel = sf::Color(0xfcfcfdff);
const sf::Color Application::Color::CanvasOutline = sf::Color(0x46464646);
const sf::Color Application::Color::PreviewEdgeStart = sf::Color(0xf2b820dc);
const sf::Color Application::Color::PreviewEdgeEnd = sf::Color(0xf2b8208c);
const sf::Color Application::Color::CodeHighlight = sf::Color(0xffe8baff);
const sf::Color Application::Color::Transparent = sf::Color(0x00000000);
const sf::Color Application::Color::ButtonFocusTint = sf::Color(0xc8ffc8ff);
const sf::Color Application::Color::ButtonOutline = sf::Color(0x1e1e1e50);
const sf::Color Application::Color::ButtonDisabledText = sf::Color(0xf0f0f0aa);
const sf::Color Application::Color::RunButton = sf::Color(0x41a05aff);
const sf::Color Application::Color::PauseButton = sf::Color(0xdda042ff);
const sf::Color Application::Color::StepButton = sf::Color(0x4c84dcff);
const sf::Color Application::Color::ResetButton = sf::Color(0x787d8aff);

sf::VideoMode Application::initVideoMode_()
{
    sf::VideoMode desktopMode = sf::VideoMode::getDesktopMode();

    return sf::VideoMode(
        sf::Vector2u(
            static_cast<unsigned int>(desktopMode.size.x * 0.8f),
            static_cast<unsigned int>(desktopMode.size.y * 0.8f)),
        desktopMode.bitsPerPixel);
}

sf::VideoMode Application::GlobalVideoMode = Application::initVideoMode_();
sf::Font Application::GlobalFont = sf::Font();

sf::Clock Application::mouseButtonClock = sf::Clock();
sf::Time Application::mouseButtonCDtime = sf::Time();
bool Application::mouseButtonLocked = false;

std::string Application::Resource::listButtonTexturePath(std::size_t index)
{
    return "assets/image/listbutton/listUI" + std::to_string(index) + ".png";
}

Application::Application()
    : window(GlobalVideoMode, Resource::WindowTitle, sf::Style::Close),
      TimeperFrame(sf::seconds(1.f / 60.f))
{

    if (!GlobalFont.openFromFile(Resource::MainFont))
    {
        std::cerr << "Failed to load font" << std::endl;
        throw std::runtime_error("Cannot load font");
    }

    sceneManager.pushScene(std::make_unique<MenuScene>());
}

void Application::handleInput()
{
    while (const auto event = window.pollEvent())
    {
        if (event->is<sf::Event::Closed>())
        {
            window.close();
        }

        if (Scene *currentScene = sceneManager.getCurrentScene())
        {
            currentScene->handleEvent(*event, window);
        }
    }
}

void Application::update(sf::Time delta)
{
    if (Scene *currentScene = sceneManager.getCurrentScene())
    {
        currentScene->update(delta.asSeconds());

        auto request = currentScene->nextSceneRequest();

        if (request.type == SceneRequest::Type::Push)
        {
            sceneManager.pushScene(std::move(request.scene));
        }
        else if (request.type == SceneRequest::Type::Pop)
        {
            sceneManager.popScene();
        }
        else if (request.type == SceneRequest::Type::Replace)
        {
            sceneManager.replaceScene(std::move(request.scene));
        }
    }
}

void Application::render()
{
    window.clear(Color::Background);

    if (Scene *currentScene = sceneManager.getCurrentScene())
    {
        currentScene->render(window);
    }

    window.display();
}

void Application::run()
{
    sf::Clock clock;
    sf::Time timeSinceLastUpdate = sf::Time::Zero;
    mouseButtonClock.restart();

    while (window.isOpen())
    {
        sf::Time deltaTime = clock.restart();
        timeSinceLastUpdate += deltaTime;

        while (timeSinceLastUpdate >= TimeperFrame)
        {
            timeSinceLastUpdate -= TimeperFrame;
            handleInput();
            update(TimeperFrame);
            render();
        }

        deltaTime = mouseButtonClock.restart();
        mouseButtonCDtime += deltaTime;

        if (mouseButtonCDtime.asSeconds() > 0.5f)
        {
            mouseButtonCDtime -= sf::seconds(0.5f);
            mouseButtonLocked = false;
        }

        sf::sleep(sf::milliseconds(1));
    }
}
