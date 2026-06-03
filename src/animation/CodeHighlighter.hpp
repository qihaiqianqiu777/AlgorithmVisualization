#pragma once

#include "Operation.hpp"

#include <algorithm>
#include <string>
#include <utility>
#include <vector>

namespace sfal
{
    class CodeHighlighter
    {
    public:
        void setCodeLines(std::vector<std::string> codeLines)
        {
            codeLines_ = std::move(codeLines);
            highlightedLines_.clear();
        }

        const std::vector<std::string>& getCodeLines() const
        {
            return codeLines_;
        }

        void highlightLine(int line)
        {
            if (line < 0 || line >= static_cast<int>(codeLines_.size()))
            {
                highlightedLines_.clear();
                return;
            }

            highlightedLines_ = {line};
        }

        void highlightLines(std::vector<int> lines)
        {
            lines.erase(
                std::remove_if(
                    lines.begin(),
                    lines.end(),
                    [this](int line)
                    {
                        return line < 0 || line >= static_cast<int>(codeLines_.size());
                    }),
                lines.end());

            std::sort(lines.begin(), lines.end());
            lines.erase(std::unique(lines.begin(), lines.end()), lines.end());
            highlightedLines_ = std::move(lines);
        }

        void clearHighlights()
        {
            highlightedLines_.clear();
        }

        void apply(const Operation& operation)
        {
            if (operation.codeLine >= 0)
            {
                highlightLine(operation.codeLine);
                return;
            }

            clearHighlights();
        }

        const std::vector<int>& getHighlightedLines() const
        {
            return highlightedLines_;
        }

        bool isHighlighted(int line) const
        {
            return std::find(
                       highlightedLines_.begin(),
                       highlightedLines_.end(),
                       line) != highlightedLines_.end();
        }

    private:
        std::vector<std::string> codeLines_;
        std::vector<int> highlightedLines_;
    };
}
