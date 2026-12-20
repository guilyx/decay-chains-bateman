cmake_minimum_required(VERSION 3.16)
project(decay-chains-bateman VERSION 2.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
if(NOT CMAKE_BUILD_TYPE AND NOT CMAKE_CONFIGURATION_TYPES)
  set(CMAKE_BUILD_TYPE Release CACHE STRING "Build type" FORCE)
endif()

option(BATEMAN_WERROR "Treat warnings as errors" OFF)

add_library(bateman_lib STATIC
  src/Nucleus.cpp
  src/Reader.cpp
  src/NumericalMethod.cpp
  src/SolveBateman.cpp)
target_include_directories(bateman_lib PUBLIC include)
if(MSVC)
  target_compile_options(bateman_lib PUBLIC /W4)
else()
  target_compile_options(bateman_lib PUBLIC -Wall -Wextra -Wpedantic -Wshadow -Wconversion)
endif()
if(BATEMAN_WERROR)
  target_compile_options(bateman_lib PUBLIC $<IF:$<CXX_COMPILER_ID:MSVC>,/WX,-Werror>)
endif()

add_executable(bateman src/main.cpp)
target_link_libraries(bateman PRIVATE bateman_lib)
# The bundled chain, so `bateman` works from any directory.
target_compile_definitions(bateman PRIVATE
  BATEMAN_DEFAULT_CHAIN="${CMAKE_CURRENT_SOURCE_DIR}/radon222.txt")

include(CTest)
if(BUILD_TESTING)
  add_executable(bateman_tests tests/test_bateman.cpp)
  target_link_libraries(bateman_tests PRIVATE bateman_lib)
  target_compile_definitions(bateman_tests PRIVATE
    BATEMAN_DEFAULT_CHAIN="${CMAKE_CURRENT_SOURCE_DIR}/radon222.txt")
  add_test(NAME bateman_tests COMMAND bateman_tests)
  add_test(NAME cli_auto COMMAND bateman --points 5)
  add_test(NAME cli_expm COMMAND bateman --points 5 --method expm)
  add_test(NAME cli_rk4 COMMAND bateman --points 5 --method rk4 --t-max 1e6)
  add_test(NAME cli_bad_option COMMAND bateman --nope)
  set_tests_properties(cli_bad_option PROPERTIES WILL_FAIL TRUE)
endif()
