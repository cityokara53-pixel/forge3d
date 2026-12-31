CXXFLAGS = -std=c++17 -O3 -fopenmp -Wall -Wextra
render: render.cpp
	$(CXX) $(CXXFLAGS) $< -o $@
test: render
	python3 -m unittest -v
.PHONY: test

bench/fast: bench/fast.cpp
	$(CXX) $(CXXFLAGS) -march=native -fno-math-errno $< -o $@
studio:
	python3 bench/build.py
.PHONY: studio

check-all: test bench/fast studio
	node bench/test.cjs
.PHONY: check-all
