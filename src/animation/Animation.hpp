#pragma once

#include <functional>

namespace sfal
{
    class Animation
    {
    public:
        Animation(float duration, std::function<void(float)> updateCallback);

        void start();
        void stop();
        void reset();

        bool update(float deltaTime);

        bool isRunning() const;
        bool finished() const;
        float progress() const;
        float getDuration() const;

    private:
        float duration_;
        float currentTime_ = 0.f;
        bool running_ = false;
        bool finished_ = false;
        std::function<void(float)> updateCallback_;
    };
}
