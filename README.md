# Snowball Fighter

A motion-tracked snowball fight. An iPhone's front camera follows your head and hands, the screen
becomes your view from a runaway sled, and you mirror it to a TV with AirPlay.

- `scene.js`: the houses, trees, sled and snowmen, and the view from the player's eyes
- `course.js`: lays out a new downhill run each game, with forks, ramps, beams, presents and things to dodge
- `tracker.js`: head, chest and hands, all on the phone; no video is recorded or sent
- `snowmen.js`: how the snowmen race ahead, throw, crumble and come back
- `game.js`: steering the sled, throwing, crashes and scoring
- `vendor/`: three.js 0.187.0 and MediaPipe Tasks Vision 1.3.0 with its lite pose model

There is no build step. Serve the folder over HTTPS, because browsers need that for the camera.
