#include <iostream>
#include "TitleSprite.hpp"
#include "../core/Application.hpp"

using namespace sfal;

TitleSprite::TitleSprite()
    : titleTexture_()
    // , titleSprite_(std::make_unique<sf::Sprite>())
    , rotateDirection_(true)
    , currentRotation_(0.0f)
{
    
    bool loaded = titleTexture_.loadFromFile(Application::Resource::LogoTexture);
    if (!loaded) {
        std::cerr << "Failed to load logo1.png" << std::endl;
        // 处理错误：抛出异常
        throw std::runtime_error("Cannot load logo texture");
    }
    
    titleSprite_ = std::make_unique<sf::Sprite>(titleTexture_);


    titleTexture_.setSmooth(true);
    
    
    titleSprite_->setTexture(titleTexture_);
    
    // 设置原点为中心
    sf::FloatRect titleSpriteBounds = setOriginMiddle(*titleSprite_);
    
    
    float scale = Application::GlobalVideoMode.size.x / titleSpriteBounds.size.x * 0.5f;
    
    
    titleSprite_->setScale({scale, scale});
    
    
    titleSprite_->setPosition({
        Application::GlobalVideoMode.size.x / 2.0f, 
        Application::GlobalVideoMode.size.y / 4.0f
    });
}

void TitleSprite::update(sf::Time delta)
{
    float rotationSpeed = 1.0f;  // 每秒1度
    
    if (rotateDirection_)  // 顺时针
    {
        currentRotation_ += rotationSpeed * delta.asSeconds();
        
        if (currentRotation_ >= 10.0f) {
            currentRotation_ = 10.0f;
            rotateDirection_ = false;
        }
    }
    else  // 逆时针
    {
        currentRotation_ -= rotationSpeed * delta.asSeconds();
        
        if (currentRotation_ <= -10.0f) {
            currentRotation_ = -10.0f;
            rotateDirection_ = true;
        }
    }
    
    
    titleSprite_->setRotation(sf::degrees(currentRotation_));
}

void TitleSprite::render(sf::RenderWindow& window)
{
    window.draw(*titleSprite_);
}
