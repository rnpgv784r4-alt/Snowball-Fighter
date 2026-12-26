# Snowball Fighter

A motion-tracked snowball fight. An iPhone's front camera follows your head and hands, the screen
becomes a window onto a snowy street, and you mirror it to a TV with AirPlay.

- `scene.js`: the street, the snowman and the window perspective
- `tracker.js`: head and hand tracking, all on the phone; no video is recorded or sent
- `snowmen.js`: where the snowmen hide, how they fight, crumble and come back
- `game.js`: throwing, dodging, swatting and scoring
- `vendor/`: three.js 0.187.0 and MediaPipe Tasks Vision 1.3.0 with its lite pose model

There is no build step. Serve the folder over HTTPS, because browsers need that for the camera.
