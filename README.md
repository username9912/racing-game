# SLIPSTREAM GP

![make.fun bounty](https://make.fun/badge/best-racing-game-20261202-2000.svg)
![rank](https://make.fun/badge/best-racing-game-20261202-2000/username9912/racing-game/rank.svg)
![reward](https://make.fun/badge/best-racing-game-20261202-2000/username9912/racing-game/reward.svg)

An entry in the make.fun bounty [Make the best racing game](https://make.fun/bounty/best-racing-game-20261202-2000).

Top-down circuit racing in the browser: 8 racers, 5 laps, slipstream x3, live gaps,
tire and fuel management, minimap, best lap timing. Original game built for the
make.fun best racing game bounty (best-racing-game-20261202-2000).

## Play

Serve the game folder and open it in desktop Chrome:

```
node serve.ts
```

Then open http://localhost:8080. No build step, no network requests: every file the
game loads lives under `game/`.

## Controls

- W A S D or arrow keys: drive
- Space: handbrake drift
- Mouse hold + move: steer
- P: pause, R: restart, M: mute, F: fullscreen

Tuck in behind a rival to charge the slipstream multiplier up to x3, then slingshot
past for overtake points. Brake early for the hairpin, keep an eye on tire wear and
fuel, and chase the best lap over 5 laps against 7 AI drivers.

## Hand in

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This copies `game/` and `screenshots/` to `out/` and writes `out/dossier.json`.

## License

MIT, see LICENSE.
