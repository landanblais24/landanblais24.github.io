class_name MB extends RefCounted
## Little low-poly mesh builder. Everything you see in the game is made with this.

var st := SurfaceTool.new()
var col := Color.WHITE
var glow := 0.0
var anim := 0
var pivot := Vector2.ZERO
var xf := Transform3D.IDENTITY


func _init() -> void:
	st.begin(Mesh.PRIMITIVE_TRIANGLES)


func paint(c: Color, g := 0.0) -> MB:
	col = c
	glow = g
	return self


func move(a := 0, p := Vector2.ZERO) -> MB:
	anim = a
	pivot = p
	return self


func at(o := Vector3.ZERO, rot := Vector3.ZERO, s := 1.0) -> MB:
	xf = Transform3D(Basis.from_euler(rot * PI / 180.0).scaled(Vector3.ONE * s), o)
	return self


func done() -> ArrayMesh:
	return st.commit()


func _tri(a: Vector3, b: Vector3, c: Vector3, mid: Vector3) -> void:
	a = xf * a
	b = xf * b
	c = xf * c
	mid = xf * mid
	var n := (b - a).cross(c - a)
	if n.length_squared() < 1e-12:
		return
	if n.dot((a + b + c) / 3.0 - mid) < 0.0:
		var t := b
		b = c
		c = t
		n = -n
	n = n.normalized()
	for v in [a, c, b]:
		st.set_normal(n)
		st.set_color(col)
		st.set_uv(Vector2(glow, anim))
		st.set_uv2(pivot)
		st.add_vertex(v)


func _quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, mid: Vector3) -> void:
	_tri(a, b, c, mid)
	_tri(a, c, d, mid)


func box(c: Vector3, s: Vector3, top := 1.0, bev := -1.0) -> MB:
	## Box with softened edges. top < 1 makes it narrower at the top.
	var h := s / 2.0
	if bev < 0.0:
		bev = minf(0.035, minf(h.x, minf(h.y, h.z)) * 0.45)
	var p := {}
	for sx in [-1, 1]:
		for sy in [-1, 1]:
			for sz in [-1, 1]:
				var k := top if sy > 0 else 1.0
				var hx := h.x * k
				var hz := h.z * k
				p[[sx, sy, sz, 0]] = c + Vector3(sx * hx, sy * (h.y - bev), sz * (hz - bev))
				p[[sx, sy, sz, 1]] = c + Vector3(sx * (hx - bev), sy * h.y, sz * (hz - bev))
				p[[sx, sy, sz, 2]] = c + Vector3(sx * (hx - bev), sy * (h.y - bev), sz * hz)
	for a in [-1, 1]:
		_quad(p[[a, -1, -1, 0]], p[[a, 1, -1, 0]], p[[a, 1, 1, 0]], p[[a, -1, 1, 0]], c)
		_quad(p[[-1, a, -1, 1]], p[[1, a, -1, 1]], p[[1, a, 1, 1]], p[[-1, a, 1, 1]], c)
		_quad(p[[-1, -1, a, 2]], p[[1, -1, a, 2]], p[[1, 1, a, 2]], p[[-1, 1, a, 2]], c)
		for b in [-1, 1]:
			_quad(p[[a, b, -1, 0]], p[[a, b, 1, 0]], p[[a, b, 1, 1]], p[[a, b, -1, 1]], c)
			_quad(p[[a, -1, b, 0]], p[[a, 1, b, 0]], p[[a, 1, b, 2]], p[[a, -1, b, 2]], c)
			_quad(p[[-1, a, b, 1]], p[[1, a, b, 1]], p[[1, a, b, 2]], p[[-1, a, b, 2]], c)
			for d in [-1, 1]:
				_tri(p[[a, b, d, 0]], p[[a, b, d, 1]], p[[a, b, d, 2]], c)
	return self


func cyl(c: Vector3, r: float, h: float, r2 := -1.0, seg := 10) -> MB:
	## Upright cylinder or cone, centred on c.
	if r2 < 0.0:
		r2 = r
	for i in seg:
		var a := TAU * i / seg
		var b := TAU * (i + 1) / seg
		var da := Vector3(cos(a), 0, sin(a))
		var db := Vector3(cos(b), 0, sin(b))
		var lo := c - Vector3(0, h / 2, 0)
		var hi := c + Vector3(0, h / 2, 0)
		_quad(lo + da * r, lo + db * r, hi + db * r2, hi + da * r2, c)
		_tri(lo, lo + da * r, lo + db * r, c)
		_tri(hi, hi + da * r2, hi + db * r2, c)
	return self


func ball(c: Vector3, r: float, seg := 8, sq := 1.0) -> MB:
	var rings := maxi(3, seg / 2 + 1)
	for j in rings:
		var u := PI * j / rings
		var v := PI * (j + 1) / rings
		for i in seg:
			var a := TAU * i / seg
			var b := TAU * (i + 1) / seg
			var p := func(th: float, ph: float) -> Vector3: return c + Vector3(sin(th) * cos(ph), cos(th) * sq, sin(th) * sin(ph)) * r
			_quad(p.call(u, a), p.call(u, b), p.call(v, b), p.call(v, a), c)
	return self


func ring(c: Vector3, r: float, thick: float, seg := 14) -> MB:
	## Flat hoop lying in XZ.
	for i in seg:
		var a := TAU * i / seg
		var b := TAU * (i + 1) / seg
		var da := Vector3(cos(a), 0, sin(a))
		var db := Vector3(cos(b), 0, sin(b))
		var mid := c + (da + db) * 0.5 * r
		var up := Vector3(0, thick, 0)
		_quad(c + da * r + up, c + db * r + up, c + db * (r + thick), c + da * (r + thick), mid)
		_quad(c + da * r - up, c + db * r - up, c + db * (r + thick), c + da * (r + thick), mid)
		_quad(c + da * r + up, c + db * r + up, c + db * (r - thick), c + da * (r - thick), mid)
		_quad(c + da * r - up, c + db * r - up, c + db * (r - thick), c + da * (r - thick), mid)
	return self


func star(c: Vector3, r: float, th := 0.05) -> MB:
	## Five-pointed star standing up, facing Z.
	var pts: Array[Vector3] = []
	for i in 10:
		var a := PI / 2 + TAU * i / 10
		var q := r if i % 2 == 0 else r * 0.48
		pts.append(c + Vector3(cos(a) * q, sin(a) * q, 0))
	var f := Vector3(0, 0, th)
	for i in 10:
		var j := (i + 1) % 10
		_tri(c + f * 1.6, pts[i], pts[j], c)
		_tri(c - f * 1.6, pts[i], pts[j], c)
	return self


func gem(c: Vector3, r: float, h: float, seg := 6) -> MB:
	var lo := c - Vector3(0, h * 0.5, 0)
	for i in seg:
		var a := TAU * i / seg
		var b := TAU * (i + 1) / seg
		var da := Vector3(cos(a), 0, sin(a)) * r
		var db := Vector3(cos(b), 0, sin(b)) * r
		var y := Vector3(0, h * 0.18, 0)
		var t := Vector3(0, h * 0.5, 0)
		_tri(lo, c + da + y, c + db + y, c)
		_quad(c + da + y, c + db + y, c + db * 0.55 + t, c + da * 0.55 + t, c)
		_tri(c + t, c + da * 0.55 + t, c + db * 0.55 + t, c)
	return self


func chevron(c: Vector3, w: float) -> MB:
	## Flat arrow on a surface, pointing to -Z.
	for s in [-1.0, 1.0]:
		var a := c + Vector3(0, 0, -w * 0.45)
		var b := c + Vector3(s * w, 0, w * 0.35)
		var t := Vector3(0, 0, w * 0.42)
		_quad(a, b, b + t, a + t, c - Vector3(0, 1, 0))
	return self
