cmake_minimum_required(VERSION 3.5.0)
project(securevault_napi)

set(NATIVERENDER_ROOT_PATH ${CMAKE_CURRENT_SOURCE_DIR})
include_directories(
    ${NATIVERENDER_ROOT_PATH}
    ${CMAKE_CURRENT_SOURCE_DIR}/../../../../../src-core/include
)

link_directories(${CMAKE_CURRENT_SOURCE_DIR}/../../../libs/${OHOS_ARCH})

add_library(securevault_napi SHARED napi_init.cpp)
target_link_libraries(securevault_napi PUBLIC libace_napi.z.so securevault_core)
