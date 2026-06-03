#pragma once

#include <cstddef>
#include <vector>

#include "BaseScene.hpp"
#include "ui/ListButton.hpp"

namespace sfal
{
    struct Item
    {
        ListButton button;
        int layer = 0;
        int slotIndex = 0;
        int slotCount = 1;
        float angle = 0.f;
        sf::Vector2f anchorPosition{};
        sf::Vector2f visualOffset{};
        bool isCenter = false;
        bool isHovered = false;
    };

    class ListScene : public BaseScene
    {
    public:
        ListScene();

    protected:
        void handleEventImpl(const sf::Event& event, sf::RenderWindow& window) override;
        void updateImpl(float deltaTime) override;
        void renderImpl(sf::RenderWindow& window) override;

    private:
        static constexpr int kButtonCount = 6;

        std::vector<Item> items_;
        float centerScale_ = 0.18f;
        float outerBaseScale_ = 0.125f;
        float outerScaleDecay_ = 0.02f;
        float minimumOuterScale_ = 0.075f;
        float radialGap_ = 44.f;
        float tangentialGap_ = 28.f;
        float hoverScaleMultiplier_ = 1.16f;
        float hoverPushDistance_ = 42.f;
        float hoverInfluenceRadius_ = 420.f;
        float animationLerpSpeed_ = 10.f;
        sf::Vector2f mousePosition_{};

        void initializeLayout();
        int ringCapacity(int layer) const;
        int layerItemCount(int layer) const;
        float layerRadius(int layer) const;
        float layerScaleFactor(int layer) const;
        float layerDiameter(int layer) const;
        sf::Vector2f sceneCenter() const;
        std::unique_ptr<Scene> createSceneForItem(std::size_t index) const;
    };
}
