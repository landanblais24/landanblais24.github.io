extends SceneTree
## Runs a test once the game data is loaded. godot --headless --path game -s tests/run.gd -- play
func _initialize() -> void:
	await process_frame
	root.add_child(load("res://tests/%s.gd" % OS.get_cmdline_user_args()[0]).new())
