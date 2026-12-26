# Snowball Fighter

A motion-tracked snowball fight. An iPhone's front camera follows your head and hands, the screen
becomes your view of a snowy neighborhood, and you mirror it to a TV with AirPlay.

- `scene.js`: the neighborhood, what blocks the way, and the view from the player's eyes
- `tracker.js`: head, hands, running in place and shoulder turns, all on the phone; no video is recorded or sent
- `snowmen.js`: where the snowmen hide, how they fight, crumble and come back
- `game.js`: moving, throwing, dodging, presents, the map and scoring
- `vendor/`: three.js 0.187.0 and MediaPipe Tasks Vision 1.3.0 with its lite pose model

There is no build step. Serve the folder over HTTPS, because browsers need that for the camera.
