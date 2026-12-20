cmake_minimum_required(VERSION 3.24)
project(decay-chains-bateman VERSION 2.1 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
set(CMAKE_EXPORT_COMPILE_COMMANDS ON)
if(NOT CMAKE_BUILD_TYPE AND NOT CMAKE_CONFIGURATION_TYPES)
  set(CMAKE_BUILD_TYPE Release CACHE STRING "Build type" FORCE)
endif()

option(BATEMAN_WERROR "Treat warnings as errors" OFF)
option(BATEMAN_SANITIZE "Build with AddressSanitizer and UndefinedBehaviorSanitizer" OFF)

# Warnings and sanitizers travel with the targets, not global flags.
add_library(bateman_options INTERFACE)
if(MSVC)
  target_compile_options(bateman_options INTERFACE /W4 $<$<BOOL:${BATEMAN_WERROR}>:/WX>)
else()
  target_compile_options(bateman_options INTERFACE
    -Wall -Wextra -Wpedantic -Wshadow -Wconversion -Wsign-conversion
    $<$<BOOL:${BATEMAN_WERROR}>:-Werror>
    # Never fuse a*b+c into one FMA: on CPUs that have FMA it rounds once
    # instead of twice, so results would depend on the machine. With this off,
    # the CLI is bit-reproducible, and the web port can match it exactly.
    -ffp-contract=off)
  if(BATEMAN_SANITIZE)
    target_compile_options(bateman_options INTERFACE
      -fsanitize=address,undefined -fno-omit-frame-pointer -fno-sanitize-recover=all)
    target_link_options(bateman_options INTERFACE -fsanitize=address,undefined)
  endif()
endif()

add_library(bateman_lib STATIC
  src/Nucleus.cpp
  src/Reader.cpp
  src/NumericalMethod.cpp
  src/SolveBateman.cpp
  src/Simulation.cpp)
target_include_directories(bateman_lib PUBLIC include)
target_compile_features(bateman_lib PUBLIC cxx_std_20)
target_link_libraries(bateman_lib PUBLIC bateman_options)

add_executable(bateman src/main.cpp)
target_link_libraries(bateman PRIVATE bateman_lib)
# The bundled chain, so `bateman` works from any directory.
target_compile_definitions(bateman PRIVATE
  BATEMAN_DEFAULT_CHAIN="${CMAKE_CURRENT_SOURCE_DIR}/radon222.txt")

include(CTest)
if(BUILD_TESTING)
  include(FetchContent)
  # Uses an installed GoogleTest when there is one, else fetches it.
  FetchContent_Declare(googletest
    GIT_REPOSITORY https://github.com/google/googletest.git
    GIT_TAG v1.17.0
    GIT_SHALLOW TRUE
    FIND_PACKAGE_ARGS NAMES GTest)
  set(INSTALL_GTEST OFF CACHE BOOL "" FORCE)
  FetchContent_MakeAvailable(googletest)

  add_executable(bateman_tests tests/test_bateman.cpp)
  target_link_libraries(bateman_tests PRIVATE bateman_lib GTest::gtest_main)
  target_compile_definitions(bateman_tests PRIVATE
    BATEMAN_DEFAULT_CHAIN="${CMAKE_CURRENT_SOURCE_DIR}/radon222.txt")
  include(GoogleTest)
  gtest_discover_tests(bateman_tests)

  add_test(NAME cli_auto COMMAND bateman --points 5)
  add_test(NAME cli_expm COMMAND bateman --points 5 --method expm)
  add_test(NAME cli_rk4 COMMAND bateman --points 5 --method rk4 --t-max 1e6)
  add_test(NAME cli_equal_chain COMMAND bateman ${CMAKE_CURRENT_SOURCE_DIR}/chains/equal.txt --points 5)
  add_test(NAME cli_equal_chain_closed_fails
    COMMAND bateman ${CMAKE_CURRENT_SOURCE_DIR}/chains/equal.txt --points 5 --method closed)
  add_test(NAME cli_bad_option COMMAND bateman --nope)
  add_test(NAME cli_bad_number COMMAND bateman --t-max 3x)
  set_tests_properties(cli_bad_option cli_bad_number cli_equal_chain_closed_fails
    PROPERTIES WILL_FAIL TRUE)
endif()
