// See-through preview of a part: green when it fits, red when it does not.
// The answer arrives in the alpha of the instance color (1 = fits, 0.5 = does not).
shader_type spatial;
void fragment() {
	vec3 tint = COLOR.a > 0.75 ? vec3(0.12, 0.8, 0.28) : vec3(1.0, 0.09, 0.05);
	float light = dot(COLOR.rgb, vec3(0.3, 0.6, 0.1));
	ALBEDO = mix(tint * (0.55 + light), COLOR.rgb, 0.2);
	EMISSION = tint * 0.18;
	ALPHA = 0.68;
}
