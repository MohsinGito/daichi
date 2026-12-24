extends Object

## The game while a round goes on; else the Action says what to do first.
static func main(daichi) -> Main:
	var game := daichi.tree.current_scene as Main
	if game == null or game.phase != Main.Phase.PLAYING:
		await daichi.fail("Nobody is playing: press Start first.")
	return game
