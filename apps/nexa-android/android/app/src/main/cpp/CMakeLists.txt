# La segunda revisión del nombre (OidoTexto.java): whisper.cpp (MIT) se trae en la compilación (no va en el repo) y se compila con el
# NDK antes de que exista la llave de firma; Gradle solo empaqueta las bibliotecas ya hechas (jniLibs). Lo llama herramientas/oido-texto.sh
cmake_minimum_required(VERSION 3.14)
project(oido_texto C CXX)
set(CMAKE_CXX_STANDARD 17)
if (NOT NOMBRE)
  set(NOMBRE oido_texto)
endif()
set(W ${WHISPER_DIR})
set(BUILD_SHARED_LIBS OFF CACHE BOOL "" FORCE)   # whisper y ggml van dentro de la biblioteca
set(CMAKE_POSITION_INDEPENDENT_CODE ON)
set(GGML_NATIVE OFF CACHE BOOL "" FORCE)
set(GGML_OPENMP OFF CACHE BOOL "" FORCE)    # sin libomp.so aparte: ggml usa sus propios hilos
set(WHISPER_BUILD_TESTS OFF CACHE BOOL "" FORCE)
set(WHISPER_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
set(WHISPER_BUILD_SERVER OFF CACHE BOOL "" FORCE)
add_subdirectory(${W} whisper)
add_library(${NOMBRE} SHARED oido_texto.c)
target_include_directories(${NOMBRE} PRIVATE ${W}/include ${W}/ggml/include)
find_library(LOG_LIB log)
# Solo se ven desde fuera las funciones que llama Java; lo demás queda dentro y lo que no se usa se quita. Alineada para páginas de 16 KB
target_link_options(${NOMBRE} PRIVATE -Wl,--gc-sections -Wl,--exclude-libs,ALL -Wl,-z,max-page-size=16384)
target_link_libraries(${NOMBRE} whisper ${LOG_LIB})
