shader_type spatial;
// Vertex colour carries the paint. UV.x = glow, UV.y = animation, UV2 = pivot.
render_mode cull_back, diffuse_burley, specular_schlick_ggx;
instance uniform float active = 1.0;
instance uniform float phase = 0.0;
uniform float item_mode = 0.0;   // 1 = belt items, slides between simulation steps
uniform float alpha_step = 1.0;
uniform float glow_power = 2.2;

varying float glow;

mat2 rot(float a) { return mat2(vec2(cos(a), sin(a)), vec2(-sin(a), cos(a))); }

void vertex() {
	float t = TIME * active + phase * active;
	int k = int(UV.y + 0.5);
	vec2 pv = UV2;
	glow = UV.x;
	if (k == 1) {            // spin around Y
		mat2 m = rot(t * 4.0);
		VERTEX.xz = m * (VERTEX.xz - pv) + pv;
		NORMAL.xz = m * NORMAL.xz;
	} else if (k == 2) {     // piston, pivot.x = travel
		float s = fract(t * 0.9);
		VERTEX.y -= pv.x * smoothstep(0.35, 0.5, s) * (1.0 - smoothstep(0.55, 0.95, s));
	} else if (k == 3) {     // spin around X
		mat2 m = rot(t * 5.0);
		VERTEX.yz = m * (VERTEX.yz - pv) + pv;
		NORMAL.yz = m * NORMAL.yz;
	} else if (k == 4) {     // arm swing around Z
		mat2 m = rot(sin(t * 3.0) * 0.45);
		VERTEX.xy = m * (VERTEX.xy - pv) + pv;
		NORMAL.xy = m * NORMAL.xy;
	} else if (k == 5) {     // hover and turn around the middle
		mat2 m = rot(TIME * 1.2 + phase);
		VERTEX.xz = m * VERTEX.xz;
		NORMAL.xz = m * NORMAL.xz;
		VERTEX.y += sin(TIME * 2.0 + phase) * 0.06;
	} else if (k == 6) {     // belt chevrons, pivot = (z centre, cells per second)
		VERTEX.z += (0.5 - fract(TIME * pv.y + 0.5 - pv.x * 0.5)) * 2.0 - pv.x;
	} else if (k == 7) {     // rises, pivot = (y centre, height)
		VERTEX.y += fract(TIME * 0.6 + pv.x / pv.y) * pv.y - pv.x;
	} else if (k == 8) {     // spin around Y, fast, around the pivot
		mat2 m = rot(t * 14.0);
		VERTEX.xz = m * (VERTEX.xz - pv) + pv;
		NORMAL.xz = m * NORMAL.xz;
	}
	if (glow > 0.0 && active < 0.5 && k == 0 && item_mode < 0.5) glow *= 0.45;
	if (item_mode > 1.5) {
		mat2 m = rot(TIME * 1.5 + phase);
		VERTEX.xz = m * VERTEX.xz;
		NORMAL.xz = m * NORMAL.xz;
		VERTEX.y += sin(TIME * 2.0 + phase) * 0.05;
	} else if (item_mode > 0.5) VERTEX += INSTANCE_CUSTOM.xyz * (1.0 - alpha_step);
}

void fragment() {
	vec3 c = pow(max(COLOR.rgb, vec3(0.0)), vec3(2.2));   // smoothed edges can dip below zero
	ALBEDO = c;
	ROUGHNESS = 0.55;
	METALLIC = 0.05;
	float rim = pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 4.0);
	EMISSION = c * max(glow, 0.0) * glow_power + (c + 0.04) * rim * 0.22;
}
