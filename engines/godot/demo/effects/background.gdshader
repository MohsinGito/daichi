shader_type canvas_item;
// Flat hills that drift, like a map. They turn from sea to plum as a round gets harder.

uniform vec4 calm : source_color = vec4(0.247, 0.553, 0.541, 1.0);
uniform vec4 hot : source_color = vec4(0.592, 0.318, 0.396, 1.0);
uniform float heat : hint_range(0.0, 1.0) = 0.0;
/** How much darker the lowest hill is than the highest. */
uniform float depth : hint_range(0.0, 0.5) = 0.2;

varying vec2 at;

void vertex() {
	at = VERTEX / 210.0;
}

void fragment() {
	float slow = TIME * 0.12;
	float height = sin(at.x * 1.1 + slow + 1.3 * sin(at.y * 0.9 - slow * 0.7));
	height += 0.7 * sin(at.y * 1.4 - slow * 1.1 + 1.1 * sin(at.x * 0.8 + slow * 0.5));
	float hill = floor(smoothstep(-1.7, 1.7, height) * 5.0) / 4.0;
	vec3 color = mix(calm.rgb, hot.rgb, heat);
	COLOR = vec4(color * (1.0 - depth * (1.0 - hill)), 1.0);
}
