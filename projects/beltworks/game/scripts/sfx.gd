class_name Sfx extends Node
## Small synthesised sounds, so there are no audio files to license.

var streams := {}
var players: Array[AudioStreamPlayer] = []
var volume := 0.6
var next := 0


func _ready() -> void:
	streams.place = _make([[320, 0.05, 0.5], [520, 0.07, 0.5]], 0.0)
	streams.remove = _make([[420, 0.05, 0.5], [240, 0.08, 0.5]], 0.0)
	streams.error = _make([[170, 0.09, 0.45], [130, 0.13, 0.45]], 0.15)
	streams.upgrade = _make([[523, 0.07, 0.4], [659, 0.07, 0.4], [784, 0.07, 0.4], [1047, 0.2, 0.4]], 0.0)
	streams.click = _make([[700, 0.03, 0.3]], 0.0)
	streams.chat = _make([[880, 0.05, 0.3], [1175, 0.09, 0.3]], 0.0)
	for i in 6:
		var p := AudioStreamPlayer.new()
		add_child(p)
		players.append(p)


func play(n: String) -> void:
	if volume <= 0.01:
		return
	var p := players[next]
	next = (next + 1) % players.size()
	p.stream = streams[n]
	p.volume_db = linear_to_db(volume * 0.5)
	p.pitch_scale = randf_range(0.96, 1.04)
	p.play()


func _make(notes: Array, noise: float) -> AudioStreamWAV:
	var rate := 22050
	var data := PackedByteArray()
	for nt in notes:
		var count := int(rate * float(nt[1]))
		for i in count:
			var t := float(i) / rate
			var e := minf(1.0, i / 60.0) * pow(1.0 - float(i) / count, 1.6)
			var w := sin(TAU * nt[0] * t) + 0.35 * sin(TAU * nt[0] * 2.0 * t) + 0.12 * signf(sin(TAU * nt[0] * t))
			w += randf_range(-1, 1) * noise
			var v := int(clampf(w * e * float(nt[2]) * 0.6, -1, 1) * 32000)
			data.append(v & 0xff)
			data.append((v >> 8) & 0xff)
	var s := AudioStreamWAV.new()
	s.format = AudioStreamWAV.FORMAT_16_BITS
	s.mix_rate = rate
	s.data = data
	return s
