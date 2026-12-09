# S-Class MOAP screens

Touch screens for a Second Life car, shown with Media on a Prim (MOAP). This is a static site with plain HTML, CSS and JavaScript and no build step. It is hosted on GitHub Pages.

**Site:** https://zoedollyanna-arch.github.io/sclass-moap/

| Section | What it does |
|---|---|
| Home | Clock and date, a "Good evening, &lt;name&gt;" greeting, the now-playing card, quick controls and featured stations |
| Radio | Live stations from the Radio Browser directory (with mirror fallback), 13 genres plus a holiday list, search, top and trending lists, favourites, volume, and a checked fallback list for when the directory is down |
| YouTube | Paste a link, video ID or playlist (youtube-nocookie player). Also has recent history and quick picks |
| Browser | Search the web (Google), Maps or Wikipedia, or type an address, plus quick links, bookmarks, recent pages and 100/125/150 % zoom |
| Lights | Front and rear reading lights, all on/off, ambient light on/off, 16 Mercedes-style colours, a colour picker and brightness |
| Vehicle | Doors (FL, FR, RL, RR, all), sunroof (open, tilt, close), sun visors (left, right) |
| Settings | Name, language (en/es/fr/de), theme (Dark, Light, Midnight Blue, Graphite) and accent colour. First run asks "What should we name you?" |

The layout scales to the screen. Main is 1920×1080, rear is 1280×720 and passenger is 1920×720 (a wide layout is used from 2:1). Everything works by tap or click; nothing depends on hover. Native pop-ups such as colour inputs and selects are avoided because they don't open on a prim.

## In the car

1. Name the screen prims `MOAP_Main`, `MOAP_Passenger`, `MOAP_Rear_L` and `MOAP_Rear_R`. Leave out any the car doesn't have. Matching ignores case, spaces and `_`.
2. Put `lsl/SClass MOAP Media.lsl` in the **root prim** and compile it as Mono.
3. The script loads the site on face `MEDIA_FACE` of each screen and fetches an http-in URL for the car. It reloads the screens when it changes region or the region restarts.

### Script settings (top of the script)

| Setting | Default | Meaning |
|---|---|---|
| `SITE_URL` | this site | Where the screens load from (keep the trailing `/`) |
| `MEDIA_FACE` | `0` | Face that shows the screen |
| `INTERACT` | `PRIM_MEDIA_PERM_ANYONE` | Who can tap the screens |
| `NAV_BAR` | `FALSE` | Show Second Life's media URL bar to the owner |
| `WHITELIST` | `TRUE` | Screens only load pages from the site's host. YouTube and Browser pages run in frames inside the site, which the whitelist does not check |
| `LANG` | `""` | `""` uses each viewer's language; otherwise `en`, `es`, `fr` or `de` |
| `DEFAULT_THEME` / `DEFAULT_ACCENT` | `dark` / `#2f6bff` | Used until someone picks their own |
| `LINK_NUM` | `7027` | Link message number the car's scripts listen on |
| `CHAT_CHANNEL` | `7` | Owner chat commands (`0` turns them off) |
| `SCREENS` | | Prim name, screen id and pixel size for each screen |

### Owner chat commands

`/7 screens status` · `/7 screens reload` · `/7 screens url` · `/7 screens reset`

Other scripts can reload the screens with `llMessageLinked(LINK_SET, 7028, "MOAP|reload", NULL_KEY)`.

### Linkset data used

`moap_name`, `moap_theme`, `moap_accent` (saved by the Settings screen) and `moap_token` (the shared secret for the http path).

## Contract with the car's scripts (link message 7027)

The screen script sends every car command to the whole linkset in this form:

```
llMessageLinked(LINK_SET, 7027, "<CMD>|<target>|<value>", NULL_KEY)
```

| Message | Values |
|---|---|
| `LIGHT|<seat>|<0/1>` | seat: `front_left`, `front_right`, `rear_left`, `rear_right`, `all` |
| `AMBIENT|on|<0/1>` | ambient light off/on |
| `AMBIENT|color|r,g,b` | floats 0–1, e.g. `AMBIENT|color|0.184,0.420,1.000` |
| `AMBIENT|level|<0–1>` | brightness, e.g. `AMBIENT|level|0.8` |
| `DOOR|<door>|toggle` | door: `fl`, `fr`, `rl`, `rr`, `all` |
| `SUNROOF|<action>|` | action: `open`, `close`, `tilt`, `toggle` (empty value) |
| `VISOR|<side>|toggle` | side: `left`, `right` |

The screens don't know the car's real state (nothing reports back). Door, sunroof and visor buttons send `toggle`. The lights page shows the state it last sent.

Two commands are handled inside the screen script and never reach 7027:

- `set` (`name`, `theme`, `accent`) is saved to linkset data, then every screen reloads with it.
- `web` (`open:<url>`) comes from the Browser. For sites that refuse to show inside the screen, the link is posted in local chat to everyone seated in the car, or to the owner if nobody is seated, so it can be opened in the viewer.

## How the page talks to the script

Every tap gets an increasing sequence number `s` and goes out two ways at once. The script runs each command once, de-duplicated by page instance `i` + `s`.

1. **HTTP:** `GET <cb>?s=<seq>&i=<instance>&sc=<screen>&k=<token>&c=<cmd>&a=<arg>`, sent with `fetch` (no-cors) and an image fallback. This path is used only when the callback is https; a page on https can't call an http URL.
2. **URL hash:** `#s=<seq>&i=<instance>&c=<cmd>&a=<arg>&h=<last 3 commands>`. A hash change is a same-page navigation, so audio keeps playing. The viewer reports it to the region and the script reads it from `PRIM_MEDIA_CURRENT_URL`. The `h` history covers navigations that the viewer merged.

| Command `c` | Argument `a` |
|---|---|
| `light` | `front_left:1`, `all:0`, … |
| `ambient` | `on:1`, `color:#rrggbb`, `level:0.80` |
| `door` | `fl:toggle` … `all:toggle` |
| `sunroof` | `open`, `close`, `tilt`, `toggle` |
| `visor` | `left:toggle`, `right:toggle` |
| `set` | `name:<urlencoded>`, `theme:<id>`, `accent:#rrggbb` |
| `web` | `open:<urlencoded url>` |

### Page query parameters

| Parameter | Meaning |
|---|---|
| `screen` | `main`, `passenger`, `rear_l` or `rear_r` |
| `cb` | The car's http-in URL |
| `k` | Token the script checks on the http path |
| `name`, `theme`, `accent`, `lang` | Values saved in the car (they take priority over the viewer's own copy) |
| `owner` | Owner's display name, offered on the first-run screen |

Opened without parameters, the page runs as a preview: everything works, but no car receives the commands.

## Browser notes

Only the page's own address may change on a prim, so sites open in a sandboxed frame inside it. Many big sites refuse to be framed. For example: Second Life's own sites, YouTube's main site (YouTube links open in the YouTube tab instead), DuckDuckGo, Reddit, Facebook, Instagram and X. Known ones show a "can't be shown on the screen" card with **Send link to my chat**. For other sites, a tip appears when a page might be blank. Back and Forward step through the pages opened from the address bar or the lists. Links followed inside a page can't be tracked, so Back first returns to the page you opened. The quick links were all checked to allow framing.

## Radio notes

Streams must be https and play directly in the browser. SomaFM refuses requests that carry a `Referer`, so the page turns referrers off before it starts a stream and turns them back on for YouTube (which refuses embeds without one).
