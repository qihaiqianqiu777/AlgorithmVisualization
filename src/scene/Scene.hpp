#pragma once

#include <SFML/Graphics.hpp>
#include <memory>

namespace sfal{
    //  前向声明
class Scene;

struct SceneRequest
{
    enum class Type
    {   
        None,
        Push,
        Pop,
        Replace,

    };

    Type type = Type::None;

    
    std::unique_ptr<Scene> scene = nullptr;
};


// Scene 基类
class Scene {
public:
    virtual ~Scene() = default;

    virtual void handleEvent(const sf::Event& event, sf::RenderWindow& window) = 0;
    virtual void update(float deltaTime) = 0;
    virtual void render(sf::RenderWindow& window) = 0;



    SceneRequest nextSceneRequest() 
    {   

        SceneRequest r=std::move(request_);

        request_=SceneRequest{SceneRequest::Type::None, nullptr}; // 重置请求

        return r;
        
    }

protected:
    SceneRequest request_;
    

};
}
