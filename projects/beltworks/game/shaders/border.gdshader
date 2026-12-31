shader_type spatial;
render_mode unshaded, cull_disabled, blend_add, depth_draw_never, shadows_disabled;
varying vec3 wp;
void vertex() { wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }
void fragment() {
	float s = fract((wp.x + wp.z + wp.y) * 0.14 - TIME * 0.12);
	float band = smoothstep(0.42, 0.5, s) * (1.0 - smoothstep(0.92, 1.0, s));
	float h = clamp(1.0 - wp.y / 26.0, 0.0, 1.0);
	ALBEDO = mix(vec3(0.10, 0.35, 0.95), vec3(0.25, 0.85, 1.0), band);
	ALPHA = h * h * (0.07 + band * 0.16) + smoothstep(0.35, 0.0, wp.y) * 0.6;
}
