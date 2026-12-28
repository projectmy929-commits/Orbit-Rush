extends Node
class_name RunnerAudio

var stream_player: AudioStreamPlayer
var playback: AudioStreamGeneratorPlayback
var sample_rate := 22050.0
var phase := 0.0
var tone_phase := 0.0
var tone_frequency := 440.0
var tone_remaining := 0.0
var tone_duration := 0.12
var running := false
var muted := false
var master_gain := 0.32

func _ready() -> void:
	var generator := AudioStreamGenerator.new()
	generator.mix_rate = int(sample_rate)
	generator.buffer_length = 0.35
	stream_player = AudioStreamPlayer.new()
	stream_player.stream = generator
	add_child(stream_player)
	stream_player.play()
	playback = stream_player.get_stream_playback() as AudioStreamGeneratorPlayback
	set_process(true)

func start_run() -> void:
	running = true
	if stream_player and not stream_player.playing:
		stream_player.play()

func pause_run() -> void:
	running = false

func set_volume(value: float) -> void:
	master_gain = clampf(value, 0.0, 1.0)

func set_muted(value: bool) -> void:
	muted = value

func coin() -> void:
	_trigger_tone(880.0, 0.10)

func jump() -> void:
	_trigger_tone(520.0, 0.08)

func slide() -> void:
	_trigger_tone(310.0, 0.07)

func collision() -> void:
	_trigger_tone(125.0, 0.32)

func game_over() -> void:
	running = false
	_trigger_tone(165.0, 0.28)

func _trigger_tone(frequency: float, duration: float) -> void:
	tone_frequency = frequency
	tone_duration = duration
	tone_remaining = duration
	tone_phase = 0.0

func _process(_delta: float) -> void:
	if playback == null:
		return
	var frames := playback.get_frames_available()
	for index in range(frames):
		var sample := 0.0
		if running:
			var wind := sin(phase * TAU) * 0.012 + sin(phase * TAU * 0.37) * 0.006
			sample += wind
			phase = fposmod(phase + 110.0 / sample_rate, 1.0)
		if tone_remaining > 0.0:
			var envelope := clampf(tone_remaining / tone_duration, 0.0, 1.0)
			sample += sin(tone_phase * TAU) * 0.11 * envelope
			tone_phase = fposmod(tone_phase + tone_frequency / sample_rate, 1.0)
			tone_remaining = maxf(0.0, tone_remaining - 1.0 / sample_rate)
		sample *= master_gain if not muted else 0.0
		playback.push_frame(Vector2(sample, sample))
