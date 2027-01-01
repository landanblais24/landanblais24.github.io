# All the panels and buttons around the 3D view. Every button calls main.act("something").
extends CanvasLayer

const D = preload("res://scripts/data.gd")
const World = preload("res://scripts/world.gd")
const Prefs = preload("res://scripts/prefs.gd")
const INK := Color("#232c2f")
const INK2 := Color("#303b3f")
const INK3 := Color("#435156")
const TEXT := Color("#f3ecdd")
const DIM := Color("#b3bcb8")
const ORANGE := Color("#ee7434")
const YELLOW := Color("#f7c04a")
const GREEN := Color("#86d38f")
const RED := Color("#ff8d7a")
const BLUE := Color("#6cc7f5")
const TITLES = {"shop": "Shop", "inv": "Inventory", "up": "Upgrades", "bp": "Blueprints", "re": "Rebirth", "help": "How to play"}
# The shop's main screen: category in data.gd, name on the tile, picture, small text
const SHOP = [
	["Machines", "Machines", "assembler", "Smelters, assemblers and sellers"],
	["Transport", "Belts & Drops", "belt", "Belts, lifts, droppers and splitters"],
	["Miners", "Miners & Generators", "miner_iron", "Everything that makes ore"],
	["Building", "Building Blocks", "block", "Blocks, glass and lights"],
]

var w: World
var act: Callable
var prefs: Prefs
var page := "" # which menu is open: main, pause, settings, or none
var home := "main" # where Back goes from settings
var waiting := "" # the action that is waiting for its new key
var note := ""
var l_note: Label
var key_btn := {}
var menu_box := Control.new()
var ic := {}
var tab := ""
var shop_cat := "" # the shop category that is open, empty = the shop's main screen
var ins: World.Ent = null
var slot := -1
var arm := false
var hover_part := ""
var info := "" # the machine whose "what it makes" window is open
var info_box: Control
var root := Control.new()
var theme_ := Theme.new()
var l_money: Label
var l_rate: Label
var goal_box: Control
var l_goal: Label
var tab_btn := {}
var drawer: Control
var l_title: Label
var b_back: Button
var scroll: ScrollContainer
var inspector: Control
var l_status: Label
var hint: Label
var hint_box: Control
var sel_box: Control
var bar: HBoxContainer
var toasts: VBoxContainer
var floats := Control.new()
var cross: Control
var b_select: Button
var b_walk: Button
var loading: Control
var _sig := ""
var _isig := "?"
var _fsig := "?"
var _hsig := ""
var _ssig := ""
var _priced: Array = []

# ---- Small building pieces ----
func box(color: Color, radius := 10, px := 14, py := 10) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = color
	s.set_corner_radius_all(radius)
	s.content_margin_left = px
	s.content_margin_right = px
	s.content_margin_top = py
	s.content_margin_bottom = py
	return s

func panel(color: Color, radius := 10, px := 14, py := 10) -> PanelContainer:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", box(color, radius, px, py))
	return p

func label(text: String, size := 17, color := TEXT, wrap := false) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	if wrap:
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return l

func button(text: String, a: String, kind := "") -> Button:
	var b := Button.new()
	b.text = text
	b.focus_mode = Control.FOCUS_NONE
	b.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	if kind != "": b.theme_type_variation = kind
	b.pressed.connect(func(): act.call(a))
	return b

# A button that greys out while you cannot afford it
func price(text: String, a: String, cost: float) -> Button:
	var b := button(text, a, "Buy")
	if is_inf(cost):
		b.disabled = true
		b.theme_type_variation = "Poor"
	else: _priced.append([b, cost])
	return b

func pic(t: String, size: int) -> TextureRect:
	var r := TextureRect.new()
	r.texture = ic.get(t)
	r.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	r.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	r.custom_minimum_size = Vector2(size, size)
	r.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return r

func col(gap := 6) -> VBoxContainer:
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", gap)
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return v

func row(gap := 8) -> HBoxContainer:
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", gap)
	return h

func spacer() -> Control:
	var c := Control.new()
	c.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return c

func card(parent: Node, t: String, title: String, side := "") -> VBoxContainer:
	var p := panel(INK2, 9, 10, 9)
	var h := row(12)
	p.add_child(h)
	h.add_child(pic(t, 72))
	var v := col(4)
	h.add_child(v)
	var head := row()
	head.add_child(label(title, 18))
	head.add_child(spacer())
	if side != "": head.add_child(label(side, 16, DIM))
	v.add_child(head)
	parent.add_child(p)
	return v

func head(parent: Node, text: String) -> void:
	var m := MarginContainer.new()
	m.add_theme_constant_override("margin_top", 10)
	m.add_child(label(text, 18, YELLOW))
	parent.add_child(m)

func level_row(parent: Node, name_: String, table: Array, l: int, cost: float, a: String, plus: String) -> void:
	var h := row(10)
	parent.add_child(h)
	var v := col(3)
	h.add_child(v)
	var top := row(6)
	v.add_child(top)
	top.add_child(label("%s Lv %d: %s%s%%" % [name_, l, plus, D.commas(int(table[l - 1]))], 16))
	if l < D.MAX_LEVEL: top.add_child(label("→ %s%s%%" % [plus, D.commas(int(table[l]))], 16, GREEN))
	var pips := row(3)
	for i in D.MAX_LEVEL:
		var c := ColorRect.new()
		c.color = YELLOW if i < l else Color("#1a2123")
		c.custom_minimum_size = Vector2(0, 7)
		c.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		pips.add_child(c)
	v.add_child(pips)
	var b := price("Max" if l >= D.MAX_LEVEL else D.money(cost), a, cost)
	b.custom_minimum_size.x = 104
	h.add_child(b)

func up_rows(v: Node, t: String) -> void:
	level_row(v, "Speed", D.SPEED, w.lvl(t, "s"), w.up_cost(t, "s"), "up:%s:s" % t, "+")
	level_row(v, "Bonus items", D.BONUS, w.lvl(t, "b"), w.up_cost(t, "b"), "up:%s:b" % t, "+")

func sell_row(v: Node) -> void:
	level_row(v, "Sell price", D.SELL, w.sell_level, w.sell_cost(), "upsell", "")

func belt_row(v: Node) -> void:
	level_row(v, "Speed", D.SPEED, w.lvl("belt", "s"), w.up_cost("belt", "s"), "up:belt:s", "+")
	v.add_child(label("Speeds up belts, lifts, droppers, splitters and sorters.", 15, DIM, true))

# ---- Setup ----
func setup(world: World, act_: Callable) -> void:
	w = world
	act = act_
	var font := SystemFont.new()
	font.font_names = PackedStringArray(["Bahnschrift", "DIN Alternate", "Roboto Condensed", "Arial"])
	font.font_weight = 500
	theme_.default_font = font
	theme_.default_font_size = 17
	for k in [["Button", INK3, Color("#566870"), TEXT], ["Buy", ORANGE, Color("#ff8a4c"), Color("#241208")], ["Poor", Color("#39464a"), Color("#39464a"), Color("#98a3a1")], ["Bare", Color(0, 0, 0, 0), INK3, TEXT], ["Tile", INK2, INK3, TEXT], ["On", TEXT, TEXT, INK], ["Mode", INK, INK3, TEXT], ["ModeOn", BLUE, BLUE, Color("#0c2431")]]:
		if k[0] != "Button": theme_.set_type_variation(k[0], "Button")
		var r := 11 if k[0].begins_with("Mode") else 6
		theme_.set_stylebox("normal", k[0], box(k[1], r, 12, 6))
		theme_.set_stylebox("hover", k[0], box(k[2], r, 12, 6))
		theme_.set_stylebox("pressed", k[0], box(k[2].darkened(0.12), r, 12, 6))
		theme_.set_stylebox("disabled", k[0], box(k[1], r, 12, 6))
		for c in ["font_color", "font_hover_color", "font_pressed_color", "font_disabled_color", "font_focus_color", "font_hover_pressed_color"]: theme_.set_color(c, k[0], k[3])
	theme_.set_stylebox("panel", "TooltipPanel", box(INK, 6, 10, 5))
	root.theme = theme_
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(root)
	floats.set_anchors_preset(Control.PRESET_FULL_RECT)
	floats.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(floats)
	# money and tips, top left
	var left := col(12)
	left.position = Vector2(18, 16)
	left.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(left)
	var bank := panel(INK, 10, 20, 9)
	bank.get_theme_stylebox("panel").border_width_left = 7
	bank.get_theme_stylebox("panel").border_color = YELLOW
	bank.custom_minimum_size.x = 230
	bank.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	bank.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var bv := col(0)
	bv.mouse_filter = Control.MOUSE_FILTER_IGNORE
	l_money = label("$0", 40, YELLOW)
	l_rate = label("", 17, DIM)
	bv.add_child(l_money)
	bv.add_child(l_rate)
	bank.add_child(bv)
	left.add_child(bank)
	goal_box = panel(TEXT, 10, 15, 11)
	goal_box.custom_minimum_size.x = 330
	goal_box.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	var gh := row()
	l_goal = label("", 17, INK, true)
	gh.add_child(l_goal)
	var sk := button("Skip", "goalskip", "Bare")
	sk.add_theme_color_override("font_color", Color("#5d6a6d"))
	sk.size_flags_vertical = Control.SIZE_SHRINK_END
	gh.add_child(sk)
	goal_box.add_child(gh)
	left.add_child(goal_box)
	# tabs and the drawer, top right
	var tabs := panel(INK, 10, 5, 5)
	var th := row(4)
	tabs.add_child(th)
	for t in ["shop", "inv", "up", "bp", "re", "help"]:
		tab_btn[t] = button("", "tab:" + t, "Bare")
		th.add_child(tab_btn[t])
	root.add_child(tabs)
	tabs.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT, Control.PRESET_MODE_MINSIZE, 16)
	tabs.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	drawer = panel(INK, 12, 16, 12)
	drawer.anchor_left = 1
	drawer.anchor_right = 1
	drawer.anchor_bottom = 1
	drawer.offset_left = -526
	drawer.offset_right = -16
	drawer.offset_top = 80
	drawer.offset_bottom = -172
	var dv := col(8)
	drawer.add_child(dv)
	var dh := row()
	b_back = button("← Back", "cat:")
	dh.add_child(b_back)
	l_title = label("", 26)
	dh.add_child(l_title)
	dh.add_child(spacer())
	dh.add_child(button("✕", "close"))
	dv.add_child(dh)
	scroll = ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	dv.add_child(scroll)
	root.add_child(drawer)
	# what a machine makes, just left of the shop
	info_box = panel(INK, 12, 16, 13)
	info_box.anchor_left = 1
	info_box.anchor_right = 1
	info_box.offset_left = -956
	info_box.offset_right = -536
	info_box.offset_top = 80
	info_box.offset_bottom = 80
	root.add_child(info_box)
	# machine panel, bottom left
	inspector = panel(INK, 12, 16, 13)
	inspector.anchor_top = 1
	inspector.anchor_bottom = 1
	inspector.offset_left = 18
	inspector.offset_right = 418
	inspector.offset_top = -172
	inspector.offset_bottom = -172
	inspector.grow_vertical = Control.GROW_DIRECTION_BEGIN
	root.add_child(inspector)
	# hotbar, bottom middle
	var dock := col(8)
	dock.alignment = BoxContainer.ALIGNMENT_END
	dock.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(dock)
	dock.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	dock.offset_top = -240
	dock.offset_bottom = -16
	sel_box = panel(INK, 10, 6, 6)
	hint_box = panel(Color(INK, 0.88), 7, 14, 4)
	hint_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hint = label("")
	hint_box.add_child(hint)
	var line := row()
	b_select = button("", "select", "Mode")
	b_walk = button("", "walk", "Mode")
	var hb := panel(INK, 11, 5, 5)
	bar = row(4)
	hb.add_child(bar)
	for b in [b_select, hb, b_walk]:
		if b is Button: b.custom_minimum_size.x = 88
		line.add_child(b)
	for q in [sel_box, hint_box, line]:
		q.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
		dock.add_child(q)
	toasts = col(6)
	toasts.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(toasts)
	toasts.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
	toasts.offset_top = 84
	cross = panel(Color.WHITE, 5, 0, 0)
	cross.get_theme_stylebox("panel").set_border_width_all(2)
	cross.get_theme_stylebox("panel").border_color = INK
	cross.mouse_filter = Control.MOUSE_FILTER_IGNORE
	cross.set_anchors_preset(Control.PRESET_CENTER)
	cross.offset_left = -6
	cross.offset_right = 6
	cross.offset_top = -6
	cross.offset_bottom = 6
	cross.visible = false
	root.add_child(cross)
	loading = panel(Color("#e9d5b0"), 0)
	loading.set_anchors_preset(Control.PRESET_FULL_RECT)
	var ll := label("Loading the factory…", 28, INK)
	ll.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	loading.add_child(ll)
	root.add_child(loading)
	menu_box.theme = theme_
	menu_box.set_anchors_preset(Control.PRESET_FULL_RECT)
	menu_box.visible = false
	add_child(menu_box)
	key_names()

# Put the current keys on the buttons
func key_names() -> void:
	for t in tab_btn: tab_btn[t].text = "%s  %s" % ["Help" if t == "help" else TITLES[t], prefs.label(t)]
	b_select.text = "Select\n" + prefs.label("select")
	b_walk.text = "Walk\n" + prefs.label("walk")
	_ssig = ""
	_sig = ""
	_isig = "?"

# ---- Main menu, Esc menu and settings ----
func show_menu(p: String, keep_arm := false) -> void:
	note = ""
	waiting = ""
	key_btn = {}
	if p != "settings" and p != "": home = p
	if not keep_arm: arm = false
	page = p
	root.visible = p == "" or home == "pause"
	menu_box.visible = p != ""
	for c in menu_box.get_children():
		menu_box.remove_child(c)
		c.queue_free()
	key_names()
	if p == "":
		refresh()
		return
	var shade := ColorRect.new()
	shade.color = Color(INK, 0.62 if home == "pause" else 0.0)
	shade.set_anchors_preset(Control.PRESET_FULL_RECT)
	menu_box.add_child(shade)
	if p == "settings":
		_settings_page()
		return
	var v := col(10)
	if p == "main":
		var side := panel(Color(INK, 0.94), 0, 56, 40)
		side.set_anchors_preset(Control.PRESET_LEFT_WIDE)
		side.custom_minimum_size.x = 460
		menu_box.add_child(side)
		side.add_child(v)
		v.alignment = BoxContainer.ALIGNMENT_CENTER
		v.add_child(label("Mesa Works", 66, YELLOW))
		var begun := w.map.size() > 0 or w.run_total > 0 or w.rebirths > 0
		var sub := label("%s, %d rebirth%s" % [D.money(w.money), w.rebirths, "" if w.rebirths == 1 else "s"] if begun else "Build a factory on a floating island", 19, DIM)
		v.add_child(sub)
		var gap := Control.new()
		gap.custom_minimum_size.y = 18
		v.add_child(gap)
		v.add_child(_big("Continue" if begun else "Play", "menu:", "Buy"))
		if begun: v.add_child(_big("Click again to start over" if arm else "New game", "wipe"))
		if arm: v.add_child(label("This replaces your factory, money, rebirths and blueprints.", 16, RED, true))
		v.add_child(_big("Settings", "menu:settings"))
		v.add_child(_big("Quit", "quit"))
	else:
		var box_ := _middle(400)
		box_.add_child(v)
		var t := label("Paused", 38, YELLOW)
		v.add_child(t)
		v.add_child(_big("Resume", "menu:", "Buy"))
		v.add_child(_big("Settings", "menu:settings"))
		v.add_child(_big("Main menu", "menu:main"))
		v.add_child(_big("Save and quit", "quit"))

func _big(text: String, a: String, kind := "") -> Button:
	var b := button(text, a, kind)
	b.custom_minimum_size.y = 52
	b.add_theme_font_size_override("font_size", 22)
	return b

func _middle(wide: int) -> PanelContainer:
	var c := CenterContainer.new()
	c.set_anchors_preset(Control.PRESET_FULL_RECT)
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	menu_box.add_child(c)
	var p := panel(INK, 14, 28, 24)
	p.custom_minimum_size.x = wide
	c.add_child(p)
	return p

func _slider(v: Node, name_: String, a: String, value: float, lo: float, hi: float, done := "") -> void:
	var h := row(14)
	var n := label(name_, 19)
	n.custom_minimum_size.x = 190
	h.add_child(n)
	var s := HSlider.new()
	s.name = a
	s.min_value = lo
	s.max_value = hi
	s.step = 0.05
	s.value = value
	s.scrollable = false
	s.focus_mode = Control.FOCUS_NONE
	s.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	s.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	s.custom_minimum_size.y = 30
	s.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	s.add_theme_stylebox_override("slider", box(INK3, 4, 0, 4))
	for q in ["grabber_area", "grabber_area_highlight"]: s.add_theme_stylebox_override(q, box(ORANGE, 4, 0, 4))
	h.add_child(s)
	var num := label("%d%%" % roundi(value * 100), 19, YELLOW)
	num.custom_minimum_size.x = 62
	num.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	h.add_child(num)
	s.value_changed.connect(func(x):
		num.text = "%d%%" % roundi(x * 100)
		act.call("%s:%s" % [a, x]))
	if done != "": s.drag_ended.connect(func(_c): act.call(done))
	v.add_child(h)

func _settings_page() -> void:
	var v := col(12)
	_middle(720).add_child(v)
	v.add_child(label("Settings", 38, YELLOW))
	_slider(v, "Mouse sensitivity", "sens", prefs.sens, 0.1, 3.0)
	_slider(v, "Volume", "volume", prefs.volume, 0.0, 1.0, "volumedone")
	var h := row()
	h.add_child(label("Keys", 22, YELLOW))
	h.add_child(spacer())
	h.add_child(button("Reset keys", "resetkeys"))
	v.add_child(h)
	l_note = label("", 16, DIM, true)
	v.add_child(l_note)
	var sc := ScrollContainer.new()
	sc.name = "keys"
	sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	sc.custom_minimum_size.y = 400
	v.add_child(sc)
	var rows := col(5)
	sc.add_child(rows)
	for g in Prefs.KEYS:
		head(rows, g[0])
		for k in g[1]:
			var r := row()
			r.add_child(label(k[1], 18))
			r.add_child(spacer())
			var b := button("", "rebind:" + k[0])
			key_btn[k[0]] = b
			b.set_meta("key", k[0])
			b.custom_minimum_size.x = 170
			r.add_child(b)
			var edge := Control.new()
			edge.custom_minimum_size.x = 6
			r.add_child(edge)
			rows.add_child(r)
	v.add_child(_big("Back", "back", "Buy"))
	show_keys()

# Update the key list in place, so it does not jump while you change keys
func show_keys() -> void:
	key_names()
	l_note.text = note if note != "" else "Press the new key now, or Esc to cancel." if waiting != "" else "Click a key to change it. Hotbar 1 to 9, Esc and the Ctrl shortcuts stay the same."
	l_note.add_theme_color_override("font_color", ORANGE if waiting != "" or note != "" else DIM)
	for id in key_btn:
		key_btn[id].text = "Press a key" if waiting == id else prefs.label(id)
		key_btn[id].theme_type_variation = "On" if waiting == id else ""

# ---- Drawer pages ----
func _shop(v: Node) -> void:
	if shop_cat == "":
		_shop_home(v)
		return
	if shop_cat in ["Miners", "Machines"]: v.add_child(label("Click one to see what it makes and what it sells for.", 16, DIM, true))
	for t in D.PARTS:
		var p: Dictionary = D.PARTS[t]
		if p.cat != shop_cat: continue
		if not w.unlocked(t):
			if p.tier <= w.rebirths + 1:
				var k := card(v, t, p.name, D.money(p.cost))
				k.add_child(label("Unlocks at rebirth %d" % p.tier, 16, DIM))
				k.get_parent().get_parent().modulate = Color(1, 1, 1, 0.5)
				_clickable(k, t)
			continue
		var c := card(v, t, p.name, "have %s" % D.fmt(w.count(t)))
		_clickable(c, t)
		c.add_child(label(p.desc, 16, DIM, true))
		var h := row(6)
		for n in [1, 10, 50]: h.add_child(price("%d for %s" % [n, D.money(float(p.cost) * n)], "buy:%s:%d" % [t, n], float(p.cost) * n))
		c.add_child(h)

func _shop_home(v: Node) -> void:
	v.add_child(label("What are you looking for?", 18, DIM))
	var g := GridContainer.new()
	g.columns = 2
	g.add_theme_constant_override("h_separation", 10)
	g.add_theme_constant_override("v_separation", 10)
	v.add_child(g)
	for s in SHOP:
		var b := button("", "cat:" + s[0], "Tile")
		b.set_meta("cat", s[0])
		b.custom_minimum_size.y = 226
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var inside := col(2)
		inside.mouse_filter = Control.MOUSE_FILTER_IGNORE
		inside.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT, Control.PRESET_MODE_MINSIZE, 10)
		var p := pic(s[2], 120)
		p.size_flags_vertical = Control.SIZE_EXPAND_FILL
		inside.add_child(p)
		for l in [label(s[1], 21, YELLOW, true), label(s[3], 15, DIM, true)]:
			l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			inside.add_child(l)
		b.add_child(inside)
		g.add_child(b)
	v.add_child(_check("Buy one automatically when I place my last", w.settings.autobuy, "autobuy"))

# Opens one shop category, or the shop's main screen when it is empty
func open_cat(c: String) -> void:
	shop_cat = c
	info = ""
	_sig = ""
	scroll.scroll_vertical = 0
	refresh()

# Lets you click anywhere on a shop card to open its window
func _clickable(inside: Control, t: String) -> void:
	if not D.PARTS[t].k in ["miner", "machine", "seller"]: return
	var p: PanelContainer = inside.get_parent().get_parent()
	var s: StyleBoxFlat = p.get_theme_stylebox("panel")
	p.set_meta("part", t)
	p.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	if info == t:
		s.set_border_width_all(2)
		s.border_color = ORANGE
	p.mouse_entered.connect(func(): s.bg_color = Color("#3a474c"))
	p.mouse_exited.connect(func(): s.bg_color = INK2)
	p.gui_input.connect(func(ev):
		if ev is InputEventMouseButton and ev.pressed and ev.button_index == MOUSE_BUTTON_LEFT: act.call("info:" + t))

# What one item sells for right now, with your seller level and rebirths counted
func sells_for(i: String) -> String:
	return D.money(D.ITEMS[i].v * w.sell_mult())

func _info_window(t: String) -> Control:
	var p: Dictionary = D.PARTS[t]
	var v := col(8)
	var h := row(10)
	h.add_child(pic(t, 58))
	var tv := col(0)
	tv.add_child(label(p.name, 21))
	tv.add_child(label(p.desc, 16, DIM, true))
	h.add_child(tv)
	var x := button("✕", "closeinfo")
	x.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
	h.add_child(x)
	v.add_child(h)
	# each line: item, small text, rebirths needed
	var lines := []
	if p.k == "miner": lines.append([p.ore, "Dug up every %s seconds" % D.fmt(p.time / w.speed(t)), p.tier])
	elif p.k == "seller": for i in known_items(): lines.append([i, "", 0])
	else:
		for r in D.RECIPES:
			var q: Dictionary = D.RECIPES[r]
			if q.m != t: continue
			var made: int = q.out[r]
			var need := " + ".join(q["in"].keys().map(func(i): return "%d %s" % [q["in"][i], D.ITEMS[i].name.to_lower()]))
			lines.append([r, "From " + need + (", makes %d" % made if made > 1 else ""), q.tier])
	head(v, "What you can sell" if p.k == "seller" else "What it makes")
	var sc := ScrollContainer.new()
	sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	sc.custom_minimum_size.y = mini(lines.size() * 66, 430)
	var rows := col(6)
	sc.add_child(rows)
	for l in lines:
		var c := panel(INK2, 8, 10, 6)
		var ch := row(10)
		c.add_child(ch)
		ch.add_child(pic(l[0], 46))
		var cv := col(0)
		cv.alignment = BoxContainer.ALIGNMENT_CENTER
		cv.add_child(label(D.ITEMS[l[0]].name, 18))
		var locked: bool = l[2] > w.rebirths
		if locked: cv.add_child(label("Unlocks at rebirth %d" % l[2], 15, RED))
		elif l[1] != "": cv.add_child(label(l[1], 15, DIM, true))
		ch.add_child(cv)
		var cost := label(sells_for(l[0]) + (" each" if p.k == "machine" and D.RECIPES[l[0]].out[l[0]] > 1 else ""), 20, YELLOW)
		cost.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		ch.add_child(cost)
		if locked: c.modulate = Color(1, 1, 1, 0.55)
		rows.add_child(c)
	v.add_child(sc)
	if w.sell_mult() != 1.0: v.add_child(label("Prices include your ×%s sell boost." % D.fmt(w.sell_mult()), 15, DIM, true))
	return v

func _check(text: String, on: bool, a: String) -> CheckBox:
	var c := CheckBox.new()
	c.text = text
	c.button_pressed = on
	c.focus_mode = Control.FOCUS_NONE
	c.pressed.connect(func(): act.call(a))
	return c

func _inv(v: Node) -> void:
	var own := D.PARTS.keys().filter(func(t): return w.count(t) > 0)
	if own.is_empty():
		v.add_child(label("Your inventory is empty. Everything you buy or pick up lands here.", 17, DIM, true))
		return
	v.add_child(label("Click something to hold it. Drag it onto the hotbar, or point at it and press 1 to 9, to keep it there.", 17, DIM, true))
	var g := GridContainer.new()
	g.columns = 4
	v.add_child(g)
	for t in own:
		var b := button("", "hold:" + t)
		b.custom_minimum_size = Vector2(114, 116)
		_fill(b, t, D.fmt(w.count(t)), D.PARTS[t].name)
		b.mouse_entered.connect(func(): hover_part = t)
		b.mouse_exited.connect(func(): if hover_part == t: hover_part = "")
		b.set_drag_forwarding(func(_p): return _start_drag(b, {"part": t}, t), Callable(), Callable())
		g.add_child(b)
	head(v, "Sell spares for half price")
	var f := HFlowContainer.new()
	v.add_child(f)
	for t in own: f.add_child(button("%s  %s" % [D.PARTS[t].name, D.money(float(D.PARTS[t].cost) * w.count(t) / 2.0)], "sellback:" + t))

func _start_drag(from: Control, data: Dictionary, t: String) -> Dictionary:
	from.set_drag_preview(pic(t, 72))
	return data

# Puts a picture, a count and maybe a name inside a button
func _fill(b: Button, t: String, num: String, name_ := "") -> void:
	var p := pic(t, 0)
	p.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT, Control.PRESET_MODE_MINSIZE, 4)
	if name_ != "": p.offset_bottom = -26
	b.add_child(p)
	var n := label(num, 16, RED if num == "0" else YELLOW)
	n.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT)
	n.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	n.offset_right = -6
	n.offset_top = 2
	b.add_child(n)
	if name_ != "":
		var l := label(name_, 14)
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		l.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
		l.offset_top = -26
		l.clip_text = true
		b.add_child(l)

func _up(v: Node) -> void:
	v.add_child(label("An upgrade counts for every machine of that kind, including ones you buy later.", 17, DIM, true))
	sell_row(card(v, "seller", "Seller"))
	belt_row(card(v, "belt", "Belts"))
	var s := int(D.PLATES[w.plate].size)
	var c := card(v, "block", "Base plate", "%d × %d" % [s, s])
	var more := w.plate + 1 < D.PLATES.size()
	var big := int(D.PLATES[w.plate + 1].size) if more else s
	c.add_child(price("Grow to %d × %d for %s" % [big, big, D.money(w.plate_cost())] if more else "Biggest size", "plate", w.plate_cost()))
	head(v, "Machines")
	for t in D.PARTS:
		if D.PARTS[t].has("time") and w.unlocked(t): up_rows(card(v, t, D.PARTS[t].name), t)

func _bp(v: Node) -> void:
	v.add_child(label("Press %s, drag over part of your factory, then choose Save blueprint. Blueprints survive a rebirth, so you can rebuild in one click." % prefs.label("select"), 17, DIM, true))
	if w.bps.is_empty(): v.add_child(label("No blueprints saved yet.", 17, DIM))
	for i in w.bps.size():
		var b: Dictionary = w.bps[i]
		var q := w.quote_bp(b.parts)
		var c := card(v, b.parts[0].t, b.name, "%d parts" % b.parts.size())
		c.add_child(label("Has parts you have not unlocked yet" if q.locked else "Missing parts cost " + D.money(q.cost) if q.cost > 0 else "You have all the parts", 16, DIM))
		var h := row(6)
		var use := button("Place it", "usebp:%d" % i)
		use.disabled = q.locked
		h.add_child(use)
		h.add_child(button("Delete", "delbp:%d" % i))
		c.add_child(h)

func _stat(v: Node, a: String, b: String) -> void:
	var h := row()
	h.add_child(label(a))
	h.add_child(spacer())
	h.add_child(label(b, 18, YELLOW))
	v.add_child(h)

func _chips(v: Node, names: Array, texts: Array) -> void:
	var f := HFlowContainer.new()
	v.add_child(f)
	for i in names.size():
		var p := panel(INK2, 7, 6, 2)
		var h := row(5)
		h.add_child(pic(names[i], 36))
		h.add_child(label(texts[i], 16))
		p.add_child(h)
		f.add_child(p)

func _re(v: Node) -> void:
	var n := w.rebirths
	var c := D.rebirth_cost(n)
	v.add_child(label("Start again from an empty plate, but everything you sell is worth twice as much, forever.", 17, DIM, true))
	_stat(v, "Rebirths so far", str(n))
	_stat(v, "Your boost now", "×" + D.fmt(D.rebirth_mult(n)))
	_stat(v, "Boost after this rebirth", "×" + D.fmt(D.rebirth_mult(n + 1)))
	_stat(v, "Starting cash next time", D.money(D.start_cash(n + 1)))
	var got := D.PARTS.keys().filter(func(t): return D.PARTS[t].tier == n + 1) + D.RECIPES.keys().filter(func(r): return D.RECIPES[r].tier == n + 1)
	if got.size() > 0:
		head(v, "Unlocks")
		_chips(v, got, got.map(func(t): return D.PARTS[t].name if D.PARTS.has(t) else D.ITEMS[t].name))
	head(v, "You lose")
	v.add_child(label("Money, machines, inventory and upgrade levels.", 17, DIM, true))
	head(v, "You keep")
	v.add_child(label("Base plate size, blueprints and everything you have unlocked.", 17, DIM, true))
	var b := price("Click again to reset and rebirth" if arm else "Rebirth for " + D.money(c), "rebirth", c)
	b.add_theme_font_size_override("font_size", 21)
	b.custom_minimum_size.y = 54
	v.add_child(b)

func _keys(v: Node, rows: Array) -> void:
	var g := GridContainer.new()
	g.columns = 2
	g.add_theme_constant_override("h_separation", 14)
	for r in rows:
		g.add_child(label(r[0], 17, YELLOW))
		g.add_child(label(r[1], 17, DIM, true))
	v.add_child(g)

func known_items() -> Array:
	return D.ITEMS.keys().filter(func(i): return D.RECIPES[i].tier <= w.rebirths if D.RECIPES.has(i) else D.PARTS.values().any(func(p): return p.get("ore", "") == i and p.tier <= w.rebirths))

func _help(v: Node) -> void:
	v.add_child(label("Miners dig up ore. Belts carry it. Machines turn it into something worth more. Sellers turn it into money. Items leave a machine from its yellow spout and can go in from any other side.", 17, DIM, true))
	head(v, "Building")
	_keys(v, [["1 – 9", "Hold a hotbar item"], ["Left click", "Place. Drag to lay belts and blocks"], [prefs.label("turn"), "Turn it, or turn the machine you point at"], ["Right click", "Pick up a machine"], [prefs.label("higher") + " / " + prefs.label("lower"), "Build higher / lower"], ["Ctrl Z", "Undo"], ["Esc", "Put it away. Press it again for the menu"]])
	head(v, "Select mode")
	_keys(v, [[prefs.label("select"), "Turn select mode on or off"], ["Drag", "Select an area. Shift adds, Alt removes"], [prefs.label("copy"), "Copy, then click to paste"], [prefs.label("move"), "Move"], [prefs.label("delete"), "Pick up everything selected"], [prefs.label("onelevel"), "Select all heights, or just one level"]])
	head(v, "Camera")
	_keys(v, [[" ".join(["forward", "left", "back", "right"].map(prefs.label)), "Move"], ["Right drag", "Look around"], ["Wheel", "Zoom"], [prefs.label("walk"), "Walk around your factory. %s jumps" % prefs.label("jump")], [prefs.label("full"), "Full screen on or off"]])
	head(v, "Going up and down")
	v.add_child(label("Stack two or more lifts. Items ride up and leave the front of the top lift. A dropper lets items fall straight down onto the belt or machine below it.", 17, DIM, true))
	head(v, "What things are worth")
	var k := known_items()
	_chips(v, k, k.map(func(i): return "%s %s" % [D.ITEMS[i].name, D.money(D.ITEMS[i].v)]))
	head(v, "Settings and saving")
	v.add_child(label("The game saves by itself. Volume, sensitivity and keys are in the settings.", 17, DIM, true))
	v.add_child(button("Open the menu", "menu:pause"))

# ---- Keeping it all up to date ----
func show_tab(t: String) -> void:
	tab = "" if tab == t else t
	shop_cat = ""
	arm = false
	_sig = ""
	scroll.scroll_vertical = 0
	refresh()

func inspect(e: World.Ent) -> void:
	ins = e
	_isig = "?"
	refresh()

func _swap(parent: Node, fresh: Node) -> void:
	for c in parent.get_children():
		if c is ScrollBar: continue
		parent.remove_child(c)
		c.queue_free()
	parent.add_child(fresh)

# Panels are only rebuilt when something in them really changed
func refresh() -> void:
	var core := str([w.rebirths, w.up, w.sell_level, w.plate])
	var s := str([tab, shop_cat, info, arm, core, w.inv, w.bps.size(), w.settings])
	if s != _sig:
		_sig = s
		drawer.visible = tab != ""
		hover_part = ""
		for t in tab_btn: tab_btn[t].theme_type_variation = "On" if t == tab else "Bare"
		if tab != "":
			l_title.text = TITLES[tab]
			for c in SHOP: if c[0] == shop_cat: l_title.text = c[1]
			b_back.visible = shop_cat != ""
			var v := col(7)
			call("_" + tab, v)
			var y := scroll.scroll_vertical
			_swap(scroll, v)
			await get_tree().process_frame
			scroll.scroll_vertical = y
	if tab != "shop": info = ""
	var fsig := "" if info == "" else str([info, core])
	if fsig != _fsig:
		_fsig = fsig
		info_box.visible = info != ""
		toasts.offset_top = 84 if info == "" else 676 # messages move below the window
		if info != "":
			_swap(info_box, _info_window(info))
			info_box.offset_bottom = info_box.offset_top
	if ins and w.at(ins.pos) != ins: ins = null
	var isig := "" if ins == null else str([ins.get_instance_id(), ins.r, core])
	if isig != _isig:
		_isig = isig
		inspector.visible = ins != null
		if ins:
			_swap(inspector, _inspector(ins))
			inspector.offset_top = inspector.offset_bottom
	if ins: l_status.text = status(ins)
	_priced = _priced.filter(func(q): return is_instance_valid(q[0]) and not q[0].is_queued_for_deletion())
	for q in _priced: q[0].theme_type_variation = "Poor" if q[1] > w.money else "Buy"
	hotbar()

func _inspector(e: World.Ent) -> Control:
	var p: Dictionary = D.PARTS[e.t]
	var v := col(8)
	var h := row()
	h.add_child(pic(e.t, 58))
	var tv := col(0)
	tv.add_child(label(p.name, 21))
	l_status = label("", 16, DIM, true)
	tv.add_child(l_status)
	h.add_child(tv)
	var x := button("✕", "closeins")
	x.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
	h.add_child(x)
	v.add_child(h)
	if e.t == "assembler":
		var known := D.RECIPES.keys().filter(func(r): return D.RECIPES[r].m == e.t and D.RECIPES[r].tier <= w.rebirths)
		var sc := ScrollContainer.new()
		sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
		sc.custom_minimum_size.y = mini(known.size() * 52, 270)
		var rv := col(4)
		sc.add_child(rv)
		for r in known:
			var need := ", ".join(D.RECIPES[r]["in"].keys().map(func(i): return "%d %s" % [D.RECIPES[r]["in"][i], D.ITEMS[i].name.to_lower()]))
			var b := button("%s  %s\n%s" % [D.ITEMS[r].name, D.money(D.ITEMS[r].v), need], "recipe:" + r, "On" if e.r == r else "")
			_iconize(b, r, 38)
			rv.add_child(b)
		v.add_child(sc)
	if e.t == "sorter":
		v.add_child(label("Send this one forward:", 17, DIM))
		var sc := ScrollContainer.new()
		sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
		sc.custom_minimum_size.y = 270
		var g := GridContainer.new()
		g.columns = 2
		g.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		sc.add_child(g)
		for i in known_items():
			var b := button(D.ITEMS[i].name, "recipe:" + i, "On" if e.r == i else "")
			b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			_iconize(b, i, 30)
			g.add_child(b)
		v.add_child(sc)
	if p.has("paint"):
		var f := HFlowContainer.new()
		for c in D.COLORS:
			var b := button("", "recipe:" + c)
			b.custom_minimum_size = Vector2(40, 40)
			var sb := box(Color(c), 6)
			if e.r == c:
				sb.set_border_width_all(4)
				sb.border_color = BLUE
			for q in ["normal", "hover", "pressed"]: b.add_theme_stylebox_override(q, sb)
			f.add_child(b)
		v.add_child(f)
		v.add_child(label("New %ss use this color too." % p.name.to_lower(), 16, DIM, true))
	if p.has("time"): up_rows(v, e.t)
	if e.t == "seller": sell_row(v)
	if e.conveyor: belt_row(v)
	if e.t in ["lift", "dropper", "splitter"]: v.add_child(label(p.desc, 16, DIM, true))
	var bh := row(6)
	if not p.has("paint"): bh.add_child(button("Turn  " + prefs.label("turn"), "turn"))
	bh.add_child(button("Pick up", "pickup"))
	v.add_child(bh)
	return v

func _iconize(b: Button, t: String, size: int) -> void:
	b.icon = ic.get(t)
	b.expand_icon = true
	b.add_theme_constant_override("icon_max_width", size)
	b.alignment = HORIZONTAL_ALIGNMENT_LEFT
	b.add_theme_font_size_override("font_size", 15)
	b.custom_minimum_size.y = size + 10

func status(e: World.Ent) -> String:
	var p: Dictionary = D.PARTS[e.t]
	if e.t == "seller": return "Selling at %s%% of normal price" % D.fmt(w.sell_mult() * 100)
	if e.k == World.K.DECO: return "Building part"
	if e.conveyor:
		if e.k == World.K.DROP and e.target == null: return "Nothing below it to drop onto"
		if e.k == World.K.LIFT and e.top:
			var under := w.at(e.pos + Vector3i.DOWN)
			if under == null or under.k != World.K.LIFT: return "Put another lift on top to go up"
		return "Empty" if e.items.is_empty() else "Carrying %s %s" % [D.fmt(e.items[0].n), D.ITEMS[e.items[0].t].name.to_lower()]
	match e.why:
		"full": return "Stopped: nowhere to send its items"
		"recipe": return "Pick a recipe"
		"wait":
			var rs := w.recipes(e)
			if rs.size() != 1: return "Waiting for items"
			var miss: Array = rs[0]["in"].keys().filter(func(t): return e.inp.get(t, 0) < rs[0]["in"][t])
			return "Waiting for " + " and ".join(miss.map(func(t): return D.ITEMS[t].name.to_lower()))
	return "Working, %s jobs a second" % D.fmt(w.speed(e.t) / float(p.time))

func hotbar() -> void:
	var s := str([w.hotbar, w.hotbar.map(func(t): return w.count(t)), slot])
	if s == _hsig: return
	_hsig = s
	for c in bar.get_children():
		bar.remove_child(c)
		c.queue_free()
	for i in w.hotbar.size():
		var t: String = w.hotbar[i]
		var b := button("", "slot:%d" % i)
		b.custom_minimum_size = Vector2(78, 78)
		b.tooltip_text = D.PARTS[t].name if t != "" else "Empty slot"
		var sb := box(INK3 if i == slot else INK2, 7)
		sb.set_border_width_all(3)
		sb.border_color = ORANGE if i == slot else INK2
		for q in ["normal", "pressed"]: b.add_theme_stylebox_override(q, sb)
		if t != "":
			_fill(b, t, D.fmt(w.count(t)))
			if w.count(t) == 0: b.get_child(0).modulate.a = 0.4
		var num := label(str(i + 1), 14, DIM)
		num.position = Vector2(7, 2)
		b.add_child(num)
		b.set_drag_forwarding(func(_p): return _start_drag(b, {"slot": i}, t) if t != "" else null, func(_p, d): return d is Dictionary, func(_p, d): _drop(i, d))
		bar.add_child(b)

func _drop(i: int, d: Dictionary) -> void:
	if d.has("part"): w.set_slot(i, d.part)
	else:
		var t: String = w.hotbar[i]
		w.hotbar[i] = w.hotbar[d.slot]
		w.hotbar[d.slot] = t
	slot = -1
	act.call("dropped")

func select_bar(on: bool, n: int, one_level: bool) -> void:
	sel_box.visible = on
	var s := str([n, one_level])
	if s == _ssig: return
	_ssig = s
	var h := row(5)
	h.add_child(label("  %s  " % ("%d selected" % n if n else "Drag to select"), 18))
	if n:
		for b in [["Copy  " + prefs.label("copy"), "copy"], ["Move  " + prefs.label("move"), "move"], ["Delete  " + prefs.label("delete"), "del"], ["Save blueprint", "savebp"]]: h.add_child(button(b[0], b[1]))
	h.add_child(button(("One level only  " if one_level else "All heights  ") + prefs.label("onelevel"), "onelevel"))
	_swap(sel_box, h)

func toast(msg: String, color := INK) -> void:
	for c in toasts.get_children():
		if c.get_meta("msg") == msg or toasts.get_child_count() > 2:
			toasts.remove_child(c)
			c.queue_free()
			break
	var p := panel(color, 8, 18, 8)
	p.set_meta("msg", msg)
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	p.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	p.add_child(label(msg, 18))
	toasts.add_child(p)
	var tw := p.create_tween()
	tw.tween_interval(2.4)
	tw.tween_property(p, "modulate:a", 0.0, 0.3)
	tw.tween_callback(p.queue_free)

func float_text(at: Vector2, text: String) -> void:
	if floats.get_child_count() > 14: return
	var l := label(text, 21, Color("#fff3c4"))
	l.add_theme_constant_override("outline_size", 6)
	l.add_theme_color_override("font_outline_color", INK)
	l.position = at
	floats.add_child(l)
	var tw := l.create_tween()
	tw.tween_property(l, "position:y", at.y - 56, 1.1)
	tw.parallel().tween_property(l, "modulate:a", 0.0, 1.1).set_ease(Tween.EASE_IN).set_trans(Tween.TRANS_QUAD)
	tw.tween_callback(l.queue_free)
