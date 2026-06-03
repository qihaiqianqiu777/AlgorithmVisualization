cmake_minimum_required(VERSION 3.28)

project(AlgorithmVisualization LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

find_package(SFML 3 REQUIRED COMPONENTS Graphics Window System)

file(GLOB_RECURSE SOURCES
    src/*.cpp
)

add_executable(AlgorithmVisualization ${SOURCES})

target_compile_options(AlgorithmVisualization
    PRIVATE
    $<$<CXX_COMPILER_ID:MSVC>:/utf-8>
)

target_include_directories(AlgorithmVisualization
    PRIVATE
    ${PROJECT_SOURCE_DIR}/src
)

target_link_libraries(AlgorithmVisualization
    PRIVATE
    SFML::Graphics
    SFML::Window
    SFML::System
)

if(WIN32)
    add_custom_command(TARGET AlgorithmVisualization POST_BUILD
        COMMAND ${CMAKE_COMMAND} -E copy_if_different
        $<TARGET_RUNTIME_DLLS:AlgorithmVisualization>
        $<TARGET_FILE_DIR:AlgorithmVisualization>
        COMMAND_EXPAND_LISTS
    )
endif()
