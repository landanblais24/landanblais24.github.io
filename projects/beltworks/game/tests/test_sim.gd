extends SceneTree
## Run: godot --headless --path game -s tests/test_sim.gd
var fails := 0

func ok(c: bool, what: String) -> void:
	print(("PASS  " if c else "FAIL  ") + what)
	if not c: fails += 1

func _initialize() -> void:
	await process_frame
	var D = root.get_node("Data")
	var T = load("res://tests/sim_cases.gd").new()
	T.run(self, D)
	print("FAILURES: ", fails)
	quit(fails)
