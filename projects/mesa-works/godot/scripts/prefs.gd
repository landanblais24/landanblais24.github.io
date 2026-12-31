# Your settings: sensitivity, volume and keys. Kept apart from the factory save, so a new game keeps them.
extends RefCounted

# [group, [[id, what it does, default key], ...]]
const KEYS = [
	["Moving", [["forward", "Move forward", KEY_W], ["back", "Move back", KEY_S], ["left", "Move left", KEY_A], ["right", "Move right", KEY_D], ["fast", "Move faster", KEY_SHIFT], ["jump", "Jump", KEY_SPACE], ["walk", "Walk mode", KEY_F]]],
	["Building", [["turn", "Turn", KEY_R], ["higher", "Build higher", KEY_E], ["lower", "Build lower", KEY_Q], ["select", "Select mode", KEY_X], ["copy", "Copy", KEY_C], ["paste", "Paste", KEY_V], ["move", "Move selected", KEY_M], ["delete", "Delete", KEY_DELETE], ["onelevel", "One level or all heights", KEY_L]]],
	["Menus", [["shop", "Shop", KEY_B], ["inv", "Inventory", KEY_I], ["up", "Upgrades", KEY_U], ["bp", "Blueprints", KEY_P], ["re", "Rebirth", KEY_N], ["help", "Help", KEY_H], ["full", "Full screen", KEY_F11]]],
]
const TAKEN = [KEY_1, KEY_2, KEY_3, KEY_4, KEY_5, KEY_6, KEY_7, KEY_8, KEY_9, KEY_ESCAPE, KEY_CTRL, KEY_ALT, KEY_META, KEY_NONE]

static var path := "user://settings.json"
var sens := 1.0
var volume := 0.5
var keys := {}
var is_new := true # no settings file yet

func _init() -> void:
	reset_keys()
	if not FileAccess.file_exists(path): return
	var s = JSON.parse_string(FileAccess.get_file_as_string(path))
	if not s is Dictionary: return
	is_new = false
	sens = clampf(_num(s.get("sens"), 1.0), 0.1, 3.0)
	volume = clampf(_num(s.get("volume"), 0.5), 0.0, 1.0)
	var saved = s.get("keys")
	if saved is Dictionary: for id in keys: if saved.has(id): bind(id, int(_num(saved[id], keys[id])))

func _num(v, other: float) -> float:
	return float(v) if v is float or v is int else other

func save() -> void:
	var f := FileAccess.open(path, FileAccess.WRITE)
	if f: f.store_string(JSON.stringify({"sens": sens, "volume": volume, "keys": keys}, "\t"))

func reset_keys() -> void:
	for g in KEYS: for k in g[1]: keys[k[0]] = k[2]

func id_of(c: int) -> String:
	for id in keys: if keys[id] == c: return id
	# spare keys that work until you give them another job
	return {KEY_TAB: "inv", KEY_BACKSPACE: "delete"}.get(c, "")

# If another action already has this key, the two trade keys. Returns that action's id.
func bind(id: String, c: int) -> String:
	if c in TAKEN: return ""
	var other := ""
	for o in keys: if o != id and keys[o] == c: other = o
	if other != "": keys[other] = keys[id]
	keys[id] = c
	return other

func title(id: String) -> String:
	for g in KEYS: for k in g[1]: if k[0] == id: return k[1]
	return id

# The key's name as printed on this keyboard
func label(id: String) -> String:
	var c: int = keys[id]
	if c < KEY_SPECIAL and DisplayServer.get_name() != "headless":
		var here := DisplayServer.keyboard_get_keycode_from_physical(c)
		if here: c = here
	return OS.get_keycode_string(c)
