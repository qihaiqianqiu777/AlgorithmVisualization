#include "ListScene.hpp"

#include "PendingAlgorithmScene.hpp"
#include "SearchAlgorithmScene.hpp"

#include <algorithm>
#include <cmath>
#include <numbers>
#include <string>

using namespace sfal;

namespace sfal
{
    float vectorLength(const sf::Vector2f& value)
    {
        return std::sqrt(value.x * value.x + value.y * value.y);
    }

    sf::Vector2f normalizeOrFallback(const sf::Vector2f& value, const sf::Vector2f& fallback)
    {
        const float length = vectorLength(value);
        if (length <= 0.001f)
        {
            return fallback;
        }

        return {value.x / length, value.y / length};
    }

    float smoothStep(float value)
    {
        value = std::clamp(value, 0.f, 1.f);
        return value * value * (3.f - 2.f * value);
    }
}

ListScene::ListScene()
    : items_(kButtonCount)
{
    mousePosition_ = sceneCenter();
    initializeLayout();
}

void ListScene::initializeLayout()
{
    if (items_.empty())
    {
        return;
    }

    items_[0].isCenter = true;

    int nextIndex = 1;
    for (int layer = 1; nextIndex < static_cast<int>(items_.size()); ++layer)
    {
        const int countInLayer = std::min(
            ringCapacity(layer),
            static_cast<int>(items_.size()) - nextIndex
        );

        for (int slot = 0; slot < countInLayer; ++slot)
        {
            auto& item = items_[nextIndex + slot];
            item.layer = layer;
            item.slotIndex = slot;
            item.slotCount = countInLayer;
        }

        nextIndex += countInLayer;
    }

    const sf::Vector2f center = sceneCenter();
    constexpr float pi = std::numbers::pi_v<float>;
    for (std::size_t i = 0; i < items_.size(); ++i)
    {
        auto& item = items_[i];
        item.visualOffset = {};

        if (item.isCenter)
        {
            item.anchorPosition = center;
            item.angle = 0.f;
        }
        else
        {
            const float step = (2.f * pi) / static_cast<float>(item.slotCount);
            const float staggerOffset = (item.layer % 2 == 0) ? step * 0.5f : 0.f;
            item.angle = -pi / 2.f + staggerOffset + step * static_cast<float>(item.slotIndex);

            const float radius = layerRadius(item.layer);
            item.anchorPosition = center + sf::Vector2f(
                std::cos(item.angle) * radius,
                std::sin(item.angle) * radius
            );
        }

        item.button.load(
            Application::Resource::listButtonTexturePath(i + 1),
            layerScaleFactor(item.layer)
        );
        item.button.setPosition(item.anchorPosition.x, item.anchorPosition.y);
    }
}

int ListScene::ringCapacity(int layer) const
{
    return std::max(6, layer * 6);
}

int ListScene::layerItemCount(int layer) const
{
    return static_cast<int>(std::count_if(
        items_.begin(),
        items_.end(),
        [layer](const Item& item)
        {
            return item.layer == layer;
        }));
}

float ListScene::layerRadius(int layer) const
{
    if (layer <= 0)
    {
        return 0.f;
    }

    constexpr float pi = std::numbers::pi_v<float>;

    float radius = 0.f;
    float previousDiameter = layerDiameter(0);

    for (int currentLayer = 1; currentLayer <= layer; ++currentLayer)
    {
        const float currentDiameter = layerDiameter(currentLayer);
        const int itemCount = std::max(1, layerItemCount(currentLayer));

        const float radiusFromInnerLayer =
            radius + (previousDiameter + currentDiameter) * 0.5f + radialGap_;

        float radiusFromTangentialSpacing = 0.f;
        if (itemCount > 1)
        {
            const float sinHalfStep = std::sin(pi / static_cast<float>(itemCount));
            if (sinHalfStep > 0.001f)
            {
                radiusFromTangentialSpacing =
                    (currentDiameter + tangentialGap_) / (2.f * sinHalfStep);
            }
        }

        radius = std::max(radiusFromInnerLayer, radiusFromTangentialSpacing);
        previousDiameter = currentDiameter;
    }

    return radius;
}

float ListScene::layerScaleFactor(int layer) const
{
    if (layer <= 0)
    {
        return centerScale_;
    }

    return std::max(
        minimumOuterScale_,
        outerBaseScale_ - static_cast<float>(layer - 1) * outerScaleDecay_
    );
}

float ListScene::layerDiameter(int layer) const
{
    return Application::GlobalVideoMode.size.x * layerScaleFactor(layer);
}

sf::Vector2f ListScene::sceneCenter() const
{
    return {
        Application::GlobalVideoMode.size.x / 2.f,
        Application::GlobalVideoMode.size.y / 2.f
    };
}

std::unique_ptr<Scene> ListScene::createSceneForItem(std::size_t index) const
{
    switch (index)
    {
    case 0:
        return std::make_unique<BreadthFirstSearchScene>();
    case 1:
        return std::make_unique<DepthFirstSearchScene>();
    case 2:
        return std::make_unique<DijkstraScene>();
    case 3:
        return std::make_unique<PrimScene>();
    case 4:
        return std::make_unique<KruskalScene>();
    case 5:
        return std::make_unique<TopologicalSortScene>();
    default:
        return nullptr;
    }
}

void ListScene::handleEventImpl(const sf::Event& event, sf::RenderWindow& window)
{
    mousePosition_ = window.mapPixelToCoords(sf::Mouse::getPosition(window));

    const auto* mousePressed = event.getIf<sf::Event::MouseButtonPressed>();
    if (!mousePressed || mousePressed->button != sf::Mouse::Button::Left)
    {
        return;
    }

    if (Application::mouseButtonLocked)
    {
        return;
    }

    for (std::size_t i = 0; i < items_.size(); ++i)
    {
        if (!items_[i].button.circle_contains(mousePosition_))
        {
            continue;
        }

        Application::mouseButtonLocked = true;
        Application::mouseButtonCDtime = sf::Time::Zero;

        if (auto nextScene = createSceneForItem(i))
        {
            request_.type = SceneRequest::Type::Push;
            request_.scene = std::move(nextScene);
        }

        return;
    }
}

void ListScene::updateImpl(float deltaTime)
{
    const sf::Vector2f center = sceneCenter();
    const float blend = std::min(animationLerpSpeed_ * deltaTime, 1.f);
    constexpr float pi = std::numbers::pi_v<float>;

    for (auto& item : items_)
    {
        if (item.isCenter)
        {
            item.angle = 0.f;
            item.anchorPosition = center;
            continue;
        }

        const float step = (2.f * pi) / static_cast<float>(item.slotCount);
        const float staggerOffset = (item.layer % 2 == 0) ? step * 0.5f : 0.f;
        item.angle = -pi / 2.f + staggerOffset + step * static_cast<float>(item.slotIndex);

        const float radius = layerRadius(item.layer);
        item.anchorPosition = center + sf::Vector2f(
            std::cos(item.angle) * radius,
            std::sin(item.angle) * radius
        );
    }

    int hoveredIndex = -1;
    for (std::size_t i = 0; i < items_.size(); ++i)
    {
        items_[i].isHovered = false;
        if (items_[i].button.circle_contains(mousePosition_))
        {
            hoveredIndex = static_cast<int>(i);
        }
    }

    if (hoveredIndex >= 0)
    {
        items_[hoveredIndex].isHovered = true;
    }

    const sf::Vector2f hoveredAnchor =
        (hoveredIndex >= 0) ? items_[hoveredIndex].anchorPosition : center;

    for (auto& item : items_)
    {
        sf::Vector2f targetOffset{};

        if (hoveredIndex >= 0 && !item.isHovered && !item.isCenter)
        {
            const sf::Vector2f awayFromHovered = item.anchorPosition - hoveredAnchor;
            const sf::Vector2f radialFallback =
                normalizeOrFallback(item.anchorPosition - center, {1.f, 0.f});
            const sf::Vector2f direction =
                normalizeOrFallback(awayFromHovered, radialFallback);

            const float distance = vectorLength(awayFromHovered);
            const float influence = smoothStep(1.f - distance / hoverInfluenceRadius_);
            const float layerBoost = 1.f + static_cast<float>(item.layer - 1) * 0.08f;
            targetOffset = direction * (hoverPushDistance_ * influence * layerBoost);
        }

        item.visualOffset += (targetOffset - item.visualOffset) * blend;

        const sf::Vector2f displayPosition = item.anchorPosition + item.visualOffset;
        item.button.setPosition(displayPosition.x, displayPosition.y);

        float targetScale = item.button.getBaseScale();
        if (item.isHovered)
        {
            targetScale *= hoverScaleMultiplier_;
        }

        const float currentScale = item.button.getScale().x;
        const float newScale = currentScale + (targetScale - currentScale) * blend;
        item.button.setScale(newScale, newScale);
    }
}

void ListScene::renderImpl(sf::RenderWindow& window)
{
    std::vector<Item*> drawOrder;
    drawOrder.reserve(items_.size());

    for (auto& item : items_)
    {
        drawOrder.push_back(&item);
    }

    std::sort(drawOrder.begin(), drawOrder.end(),
        [](const Item* lhs, const Item* rhs)
        {
            if (lhs->isHovered != rhs->isHovered)
            {
                return !lhs->isHovered && rhs->isHovered;
            }

            const float lhsScale = lhs->button.getScale().x;
            const float rhsScale = rhs->button.getScale().x;
            if (lhsScale != rhsScale)
            {
                return lhsScale < rhsScale;
            }

            return lhs->layer > rhs->layer;
        });

    for (const Item* item : drawOrder)
    {
        item->button.render(window);
    }
}
