#pragma once
#include <memory>
#include <stack>
#include "Scene.hpp"

namespace sfal
{
 
// SceneManager 类：管理场景切换
class SceneManager {
private:
    std::stack<std::unique_ptr<Scene>> m_Scene;
public:
   
    void pushScene(std::unique_ptr<Scene> scene);

    void popScene();

    void replaceScene(std::unique_ptr<Scene> scene);

    // 获取当前场景
    Scene* getCurrentScene();



};

}