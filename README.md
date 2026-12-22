# WORLDS

A 2D sandbox game for phones, played sideways in the browser. Type a name, get a world, dig it up and build in it.

## Run it

```
npm install
npm start        # http://localhost:5173
npm test         # game rule tests
```

**Vercel:** import this repo and deploy. `vercel.json` already has the settings, and every push to `main` redeploys.

## Controls

| | Phone | Keyboard and mouse |
|---|---|---|
| Move, jump | Buttons | A / D, Space |
| Drop through a platform | Down button | S |
| Dig, chop, build | Hold or drag on the world | Mouse |
| Dig back walls | Front / Back button | Q |
| Bag, outfit, menu | Top right | E, O, Esc |

The right tool is picked automatically. With a block selected, touching empty space builds and touching a block digs.

## How the code is laid out

- `src/sim` has the rules: world generation, physics, items, crafting, calendar. It never touches the screen, so a server can run the same code once the game goes online.
- `src/client` has everything you see and touch: drawing, lighting, controls, menus, sound, saving.
- All art is drawn by code. There are no image files apart from the app icons.

### Adding clothes

Clothes are lists at the top of `src/client/character.ts`. Each garment is drawn from the same bones as the body, slightly thicker (skin < trousers < boots, skin < sleeve, head < hair < hat), so a new one works in every animation without clipping.

### Things to be careful with

- Never renumber tiles in `src/sim/tiles.ts`. Saved worlds store those numbers.
- Changing `src/sim/gen.ts` changes what a name generates for worlds nobody has visited yet. Visited worlds are saved whole and stay as they are.
- Saves live in the player's browser for now. Clearing browser data erases them.

## Plan

1. **Core:** movement, caves, mining, building, crafting, outfits, saving (done)
2. **Farming:** seasonal crops, fishing, animals, food, water and rest
3. **Dwellers:** room detection, needs, jobs
4. **Economy:** shops with seasonal prices, earning outfits
5. **Online:** accounts, live players, chat, trading
6. **Launch:** app stores, premium currency
