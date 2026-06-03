#pragma once

#include "Animation.hpp"

#include <algorithm>
#include <cstddef>
#include <memory>
#include <vector>

namespace sfal
{
    class AnimationManager
    {
    public:
        void add(std::unique_ptr<Animation> anim, bool autoStart = true)
        {
            if (!anim)
            {
                return;
            }

            if (autoStart)
            {
                anim->start();
            }

            animations_.push_back(std::move(anim));
        }

        void update(float dt)
        {
            for (auto& anim : animations_)
            {
                anim->update(dt);
            }

            animations_.erase(
                std::remove_if(
                    animations_.begin(),
                    animations_.end(),
                    [](const auto& anim)
                    {
                        return !anim || anim->finished();
                    }),
                animations_.end());
        }

        void clear()
        {
            animations_.clear();
        }

        bool empty() const
        {
            return animations_.empty();
        }

        std::size_t size() const
        {
            return animations_.size();
        }

    private:
        std::vector<std::unique_ptr<Animation>> animations_;
    };
}
