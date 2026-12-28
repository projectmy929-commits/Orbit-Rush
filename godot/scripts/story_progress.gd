extends RefCounted
class_name RunnerStoryProgress

const SAVE_PATH := "user://orbit_rush_save.cfg"
const SECTION := "story"

static func load_completed_chapter() -> int:
	var config := ConfigFile.new()
	if config.load(SAVE_PATH) != OK:
		return -1
	return clampi(int(config.get_value(SECTION, "completed_chapter", -1)), -1, 2)

static func save_completed_chapter(chapter: int) -> bool:
	var config := ConfigFile.new()
	config.load(SAVE_PATH)
	config.set_value(SECTION, "completed_chapter", clampi(chapter, -1, 2))
	return config.save(SAVE_PATH) == OK

static func is_chapter_unlocked(chapter: int, completed_chapter: int) -> bool:
	return chapter >= 0 and chapter <= completed_chapter + 1 and chapter < 3
