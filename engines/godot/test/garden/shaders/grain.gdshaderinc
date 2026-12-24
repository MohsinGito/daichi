float grain(vec2 at) {
	return fract(sin(dot(floor(at), vec2(12.99, 78.23))) * 43758.55);
}
