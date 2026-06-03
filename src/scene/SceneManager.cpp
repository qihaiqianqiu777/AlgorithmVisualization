#include "SceneManager.hpp"

using namespace sfal;

void SceneManager::pushScene(std::unique_ptr<Scene> scene)
{
    m_Scene.push(std::move(scene));
}

void SceneManager::popScene()
{
    if (!m_Scene.empty())
    {
        m_Scene.pop();
        
    }
}


void SceneManager::replaceScene(std::unique_ptr<Scene> scene)
{
    if (!m_Scene.empty())
    {
        m_Scene.pop();
    }
    pushScene(std::move(scene));
}

// 获取当前场景
Scene* SceneManager::getCurrentScene()
{
    if(!m_Scene.empty())
    {
        return m_Scene.top().get();
    }
    return nullptr;
}