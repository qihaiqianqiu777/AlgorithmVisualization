#include "Animation.hpp"

#include <algorithm>
#include <utility>

using namespace sfal;

Animation::Animation(float duration, std::function<void(float)> updateCallback)
    : duration_(std::max(duration, 0.f)),
      updateCallback_(std::move(updateCallback))
{
}

void Animation::start()
{
    currentTime_ = 0.f;
    finished_ = false;
    running_ = true;

    if (duration_ <= 0.f)
    {
        if (updateCallback_)
        {
            updateCallback_(1.f);
        }

        running_ = false;
        finished_ = true;
        return;
    }

    if (updateCallback_)
    {
        updateCallback_(0.f);
    }
}

void Animation::stop()
{
    running_ = false;
}

void Animation::reset()
{
    currentTime_ = 0.f;
    running_ = false;
    finished_ = false;
}

bool Animation::update(float deltaTime)
{
    if (finished_)
    {
        return true;
    }

    if (!running_)
    {
        return false;
    }

    currentTime_ = std::min(currentTime_ + std::max(deltaTime, 0.f), duration_);
    const float currentProgress = progress();

    if (updateCallback_)
    {
        updateCallback_(currentProgress);
    }

    if (currentProgress >= 1.f)
    {
        running_ = false;
        finished_ = true;
        return true;
    }

    return false;
}

bool Animation::isRunning() const
{
    return running_;
}

bool Animation::finished() const
{
    return finished_;
}

float Animation::progress() const
{
    if (duration_ <= 0.f)
    {
        return finished_ ? 1.f : 0.f;
    }

    return std::clamp(currentTime_ / duration_, 0.f, 1.f);
}

float Animation::getDuration() const
{
    return duration_;
}
