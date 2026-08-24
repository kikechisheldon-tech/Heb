# Nicole's World - City Life

This is the expanded multi-file version of the game.

## Structure

- `index.html` - page and UI
- `css/style.css` - all interface styling
- `js/game.js` - world generation, player, NPCs, cars, animals, birds, river, traffic, camera and controls
- `assets/` - reserved for future imported models/textures/audio

## Run

Because the game uses ES modules and a CDN version of Three.js, it is best served from a local web server rather than opening the HTML with `file://`.

Easy options:

### VS Code
Install Live Server and open `index.html`.

### Python
From this folder:

    python -m http.server 8000

Then open:

    http://localhost:8000

## Controls

Desktop:
- WASD / arrow keys = move
- Mouse drag = look around
- E = talk
- Space = jump

Mobile:
- Left joystick = move
- Swipe/drag the scene = look around
- Bottom-right button = jump
- 💬 = talk when close to an NPC

## World design

The city is procedural and chunked. New 70x70 city blocks are generated around the player, with dense colorful buildings, roads, sidewalks, trees, bushes, street lamps and signs. NPCs, traffic, birds, dogs and cats are simulated continuously.

The river and bridge form a permanent landmark near the center of the world.
