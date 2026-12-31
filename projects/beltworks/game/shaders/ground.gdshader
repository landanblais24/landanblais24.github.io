shader_type spatial;
uniform float half_size = 17.0;
varying vec3 wp;
void vertex() { wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }
void fragment() {
	bool inside = max(abs(wp.x), abs(wp.z)) < half_size;
	vec2 g = wp.xz / 2.0 + 0.5;
	vec2 f = abs(fract(g) - 0.5);
	vec2 w = fwidth(g);
	float line = max(smoothstep(0.485 - w.x, 0.485 + w.x, f.x), smoothstep(0.485 - w.y, 0.485 + w.y, f.y));
	vec2 big = abs(fract(g / 4.0) - 0.5);
	float checker = mod(floor(g.x / 4.0) + floor(g.y / 4.0), 2.0);
	vec3 base = mix(vec3(0.105, 0.122, 0.165), vec3(0.122, 0.141, 0.190), checker);
	float fade = clamp(1.0 - length(w) * 1.5, 0.0, 1.0);
	base = mix(base, vec3(0.055, 0.066, 0.095), line * fade * 0.8);
	if (!inside) base = mix(vec3(0.05, 0.06, 0.085), vec3(0.07, 0.08, 0.11), checker * 0.5);
	ALBEDO = base;
	ROUGHNESS = 0.75;
}
