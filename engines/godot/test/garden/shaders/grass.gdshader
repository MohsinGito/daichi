shader_type spatial;

#include "grain.gdshaderinc"

uniform vec4 low : source_color = vec4(0.07, 0.16, 0.14, 1.0);
uniform vec4 high : source_color = vec4(0.12, 0.27, 0.2, 1.0);
uniform float size = 40.0;

void fragment() {
	ALBEDO = mix(low.rgb, high.rgb, grain(UV * size));
	ROUGHNESS = 1.0;
}
