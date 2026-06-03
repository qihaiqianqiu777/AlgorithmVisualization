#pragma once                          
#include <SFML/Graphics.hpp>          
#include <cmath>                      

namespace sfal                        
{


inline std::unique_ptr<sf::Shape> makeRoundedButton(
    const sf::Vector2f& size,         // 按钮大小（宽, 高）
    const sf::Color& color,             // 填充颜色
    float radiusRatio = 0.25f)          // 圆角半径占高度的比例，默认25%
{
   
    class RoundedRect : public sf::Shape  // 继承SFML的Shape基类，获得draw/transform等功能
    {
        sf::Vector2f size_;               // 存储矩形大小
        float r_;                          // 存储圆角半径
        int n = 8;        // 每个角用8个点，共32个点
        
    public:
        
        RoundedRect(const sf::Vector2f& s, float radius) 
            : size_(s), r_(radius) 
        { 
            update();                      
        }
        
        
        std::size_t getPointCount() const override 
        { 
            return n * 4;                   
        }
        
        // 必须实现的纯虚函数：根据索引返回对应顶点坐标
        // SFML用这些顶点连接成多边形来绘制圆角矩形
        sf::Vector2f getPoint(std::size_t i) const override
        {
            int c = i / n;                  // 整数除法：确定当前顶点属于哪个角
                                            // c=0:右上, c=1:右下, c=2:左下, c=3:左上
            
            int p = i % n;                  // 取模：确定是当前角的第几个点（0~7）
            
            // 计算角度：从90度递减到0度（第一象限的圆弧）
            // p=0时90°(顶部), p=7时0°(右侧)，形成1/4圆弧
            float a = (90 - p * 90.f / (n - 1)) * 3.14159f / 180.f;
            
            // 计算圆心x坐标：
            // c=0,3（右上、左上）: x = r_（左侧）
            // c=1,2（右下、左下）: x = size_.x - r_（右侧）
            float cx = (c == 1 || c == 2) ? size_.x - r_ : r_;
            
            // 计算圆心y坐标：
            // c=0,1（右上、右下）: y = r_（顶部）
            // c=2,3（左下、左上）: y = size_.y - r_（底部）
            float cy = (c == 2 || c == 3) ? size_.y - r_ : r_;
            
            // x方向符号：c=2,3（左侧两个角）取负，向右偏移变向左
            float sx = (c == 2 || c == 3) ? -1 : 1;
            
            // y方向符号：c=0,3（上方两个角）取负，向下偏移变向上
            float sy = (c == 0 || c == 3) ? -1 : 1;
            
            // 最终顶点坐标 = 圆心 + 符号 × 半径 × 三角函数
            // cosf(a): x方向偏移, sinf(a): y方向偏移
            return {
                cx + sx * r_ * cosf(a),      // x坐标
                cy + sy * r_ * sinf(a)       // y坐标
            };
        }
    };
    
    // 创建对象：make_unique是C++14特性，安全地new对象并包裹在智能指针中
    auto btn = std::make_unique<RoundedRect>(size, size.y * radiusRatio);
    
    // 设置填充颜色
    btn->setFillColor(color);
    
    // 返回智能指针，所有权转移给调用者
    return btn;
}

} 