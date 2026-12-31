// Pond and waterfall: streaks slide down, the end of the fall fades into mist
shader_type spatial;
render_mode cull_disabled, specular_schlick_ggx;
uniform float bottom = -14.0;
varying vec3 at;
varying float flat_part;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void vertex() {
	at = VERTEX;
	flat_part = smoothstep(0.55, 0.9, abs(NORMAL.y));
}
void fragment() {
	float across = (at.x - at.z) * 2.6;
	float fall = noise(vec2(across, at.y * 0.45 + TIME * 3.2)) * 0.6 + noise(vec2(across * 2.7, at.y * 0.9 + TIME * 5.0)) * 0.4;
	float pond = noise(at.xz * 1.6 + vec2(TIME * 0.35, -TIME * 0.25)) * noise(at.xz * 2.7 - TIME * 0.3);
	float foam = mix(smoothstep(0.45, 0.8, fall), smoothstep(0.42, 0.55, pond) * 0.7, flat_part);
	ALBEDO = mix(vec3(0.1, 0.5, 0.72), vec3(0.86, 0.96, 1.0), foam);
	ROUGHNESS = 0.25;
	EMISSION = vec3(0.02, 0.07, 0.1);
	ALPHA = mix(0.82, 1.0, foam) * smoothstep(bottom, bottom * 0.45, at.y);
}
