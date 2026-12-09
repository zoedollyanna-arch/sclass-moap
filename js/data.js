/* S-Class MOAP screens: static data (radio categories, curated stations, colours, YouTube picks).
   Every curated stream URL below was checked with a real request on 2026-12-09 (HTTPS, audio/* reply). */
'use strict';
(function () {
  var SOMA = function (ch, logo) {
    return { url: 'https://ice4.somafm.com/' + ch + '-128-mp3', logo: logo === false ? '' : 'https://somafm.com/logos/256/' + ch + '256.png' };
  };
  var RP = function (path, chan) {
    return { url: 'https://stream.radioparadise.com/' + path, logo: 'https://img.radioparadise.com/source/27/channel_logo/chan_' + chan + '.png' };
  };
  function st(id, name, src, meta) {
    if (typeof src === 'string') src = { url: src, logo: '' };
    return { id: 'c:' + id, name: name, url: src.url, logo: src.logo || '', meta: meta || '' };
  }

  // Radio categories. `tags` are Radio Browser tags (exact match), merged and ranked by the app.
  var CATEGORIES = [
    { id: 'hiphop',     tags: ['hip hop', 'hiphop', 'rap'] },
    { id: 'rnb',        tags: ['rnb', 'r&b', 'soul'] },
    { id: 'pop',        tags: ['pop', 'top 40'] },
    { id: 'rock',       tags: ['rock', 'classic rock', 'alternative'] },
    { id: 'jazz',       tags: ['jazz', 'smooth jazz'] },
    { id: 'classical',  tags: ['classical'] },
    { id: 'country',    tags: ['country'] },
    { id: 'electronic', tags: ['electronic', 'dance', 'house'] },
    { id: 'latin',      tags: ['latin', 'reggaeton', 'salsa'] },
    { id: 'reggae',     tags: ['reggae'] },
    { id: 'gospel',     tags: ['gospel', 'christian'] },
    { id: 'lofi',       tags: ['lofi', 'chillout', 'chill'] },
    { id: 'news',       tags: ['news', 'talk'] },
    { id: 'holiday',    tags: ['christmas'] }
  ];

  // Curated fallback list: shown first in every category and used when the directory is offline.
  var CURATED = {
    featured: [
      st('rp_main', 'Radio Paradise · Main Mix', RP('mp3-192', 0), 'Eclectic · US'),
      st('kexp', 'KEXP 90.3 Seattle', 'https://kexp-mp3-128.streamguys1.com/kexp128.mp3', 'Indie & alternative · US'),
      st('soma_groovesalad', 'SomaFM Groove Salad', SOMA('groovesalad'), 'Ambient & downtempo · US'),
      st('bbc_ws', 'BBC World Service', 'https://stream.live.vc.bbcmedia.co.uk/bbc_world_service', 'News · UK')
    ],
    hiphop: [
      st('hot97', 'HOT 97 New York', 'https://playerservices.streamtheworld.com/api/livestream-redirect/WQHTFMAAC.aac', 'Hip-hop & R&B · US'),
      st('power106', 'Power 106 Los Angeles', 'https://playerservices.streamtheworld.com/api/livestream-redirect/KPWRAAC.aac', 'Hip-hop · US'),
      st('hot108', 'Hot 108 JAMZ', 'https://live.powerhitz.com/hot108', 'Hip-hop & R&B · US'),
      st('soma_fluid', 'SomaFM Fluid', SOMA('fluid', false), 'Instrumental hip-hop · US')
    ],
    rnb: [
      st('soma_7soul', 'SomaFM Seven Inch Soul', SOMA('7soul'), 'Vintage soul · US'),
      st('kprs', 'Hot 103 Jamz', 'https://playerservices.streamtheworld.com/api/livestream-redirect/KPRSFMAAC.aac', 'R&B & hip-hop · US'),
      st('funx_slowjamz', 'FunX Slow Jamz', 'https://icecast.omroep.nl/funx-slowjamz-bb-mp3', 'Slow jams · NL'),
      st('classic_rnb_jamz', 'Classic R&B Jamz', 'https://cast2.asurahosting.com/proxy/crbjradi/stream', 'Classic R&B · US')
    ],
    pop: [
      st('capital_london', 'Capital FM London', 'https://media-ssl.musicradio.com/CapitalMP3', 'Hit music · UK'),
      st('heart_uk', 'Heart UK', 'https://media-ssl.musicradio.com/HeartUKMP3', 'Pop · UK'),
      st('heart_80s', 'Heart 80s', 'https://media-ssl.musicradio.com/Heart80sMP3', '80s pop · UK'),
      st('swr3', 'SWR3', 'https://liveradio.swr.de/sw282p3/swr3/play.mp3', 'Pop & rock · DE'),
      st('soma_u80s', 'SomaFM Underground 80s', SOMA('u80s'), 'New wave · US')
    ],
    rock: [
      st('rp_rock', 'Radio Paradise · Rock Mix', RP('rock-192', 2), 'Rock · US'),
      st('soma_indiepop', 'SomaFM Indie Pop Rocks!', SOMA('indiepop'), 'Indie · US'),
      st('one_live', '1LIVE', 'https://wdr-1live-live.icecastssl.wdr.de/wdr/1live/live/mp3/128/stream.mp3', 'Pop & rock · DE'),
      st('rdmix_classic_rock', 'RdMix Classic Rock', 'https://cast1.torontocast.com:4610/stream', '70s 80s 90s rock · CA')
    ],
    jazz: [
      st('wbgo', 'WBGO Jazz 88.3', 'https://ais-sa8.cdnstream1.com/3629_128.mp3', 'Jazz · US'),
      st('soma_sonicuniverse', 'SomaFM Sonic Universe', SOMA('sonicuniverse'), 'Modern jazz · US'),
      st('soma_secretagent', 'SomaFM Secret Agent', SOMA('secretagent'), 'Lounge · US'),
      st('smooth_jazz_lounge', 'Smooth Jazz Lounge', 'https://radio4.vip-radios.fm:18060/stream-128kmp3-SmoothJazzLounge', 'Smooth jazz')
    ],
    classical: [
      st('wqxr', 'WQXR 105.9 New York', 'https://stream.wqxr.org/wqxr', 'Classical · US'),
      st('classic_fm', 'Classic FM', 'https://media-ssl.musicradio.com/ClassicFMMP3', 'Classical · UK'),
      st('wsmr', 'WSMR Classical 89.1', 'https://wusf.streamguys1.com/wsmr-web', 'Classical · US')
    ],
    country: [
      st('wsm', 'WSM 650 AM Nashville', 'https://ais-sa8.cdnstream1.com/3666_96.aac', 'Country · US'),
      st('soma_bootliquor', 'SomaFM Boot Liquor', SOMA('bootliquor'), 'Americana · US')
    ],
    electronic: [
      st('soma_beatblender', 'SomaFM Beat Blender', SOMA('beatblender'), 'Deep house · US'),
      st('soma_thetrip', 'SomaFM The Trip', SOMA('thetrip', false), 'Progressive house · US'),
      st('soma_defcon', 'SomaFM DEF CON Radio', SOMA('defcon'), 'Electronic · US'),
      st('los40_dance', 'LOS40 Dance', 'https://playerservices.streamtheworld.com/api/livestream-redirect/LOS40_DANCE.mp3', 'Dance · ES'),
      st('intense', 'Intense Radio', 'https://secure.live-streams.nl/main', 'Dance · NL')
    ],
    latin: [
      st('los40_urban', 'LOS40 Urban', 'https://playerservices.streamtheworld.com/api/livestream-redirect/LOS40_URBAN.mp3', 'Reggaeton & urban · ES'),
      st('los40_classic', 'LOS40 Classic', 'https://playerservices.streamtheworld.com/api/livestream-redirect/LOS40_CLASSIC.mp3', 'Latin pop classics · ES'),
      st('flaix', 'Flaix FM', 'https://stream.flaixfm.cat/icecast', 'Dance & urban · ES')
    ],
    reggae: [
      st('soma_reggae', 'SomaFM Heavyweight Reggae', SOMA('reggae'), 'Reggae · US'),
      st('irie_fm', 'IRIE FM Jamaica', 'https://stream.iriefm.net:8008/stream', 'Reggae · JM')
    ],
    gospel: [
      st('klove', 'K-LOVE', 'https://maestro.emfcdn.com/stream_for/k-love/iheart/aac', 'Christian pop · US'),
      st('air1', 'Air1', 'https://maestro.emfcdn.com/stream_for/air1/airable/aac', 'Worship · US'),
      st('afrofusion_gospel', 'Afrofusion Gospel Radio', 'https://a10.asurahosting.com:7120/radio.mp3', 'Gospel · NG')
    ],
    lofi: [
      st('soma_groovesalad', 'SomaFM Groove Salad', SOMA('groovesalad'), 'Ambient & downtempo · US'),
      st('soma_lush', 'SomaFM Lush', SOMA('lush'), 'Chill vocals · US'),
      st('or_lofi', '0R Lo-Fi', 'https://0nlineradio.radioho.st/0r-lo-fi', 'Lo-fi beats · DE'),
      st('rp_mellow', 'Radio Paradise · Mellow Mix', RP('mellow-192', 1), 'Mellow · US')
    ],
    news: [
      st('npr', 'NPR News', 'https://npr-ice.streamguys1.com/live.mp3', 'News · US'),
      st('bbc_ws', 'BBC World Service', 'https://stream.live.vc.bbcmedia.co.uk/bbc_world_service', 'News · UK'),
      st('wnyc', 'WNYC 93.9 FM', 'https://fm939.wnyc.org/wnycfm', 'News & talk · US'),
      st('dlf', 'Deutschlandfunk', 'https://st01.sslstream.dlf.de/dlf/01/128/mp3/stream.mp3', 'News · DE')
    ],
    holiday: [
      st('soma_christmas', 'SomaFM Christmas Lounge', SOMA('christmas'), 'Holiday lounge · US'),
      st('soma_xmasrocks', 'SomaFM Christmas Rocks!', SOMA('xmasrocks'), 'Holiday rock · US'),
      st('soma_jollysoul', 'SomaFM Jolly Ol’ Soul', SOMA('jollysoul'), 'Holiday soul · US'),
      st('christmas_vinyl', 'Christmas Vinyl HD', 'https://walmradio.com:8443/christmas?type=.mp3', 'Holiday classics · US')
    ]
  };

  // Mercedes-style ambient palette (16). First is the default blue.
  var AMBIENT = [
    ['Polar Blue', '#2f6bff'], ['Ice Blue', '#7cc8ff'], ['Sky', '#2fa8ff'], ['Turquoise', '#18d6c8'],
    ['Emerald', '#20d47c'], ['Lime', '#a8e63a'], ['Gold', '#ffc247'], ['Amber', '#ff9024'],
    ['Sunset', '#ff5a26'], ['Ruby', '#ff2246'], ['Rose', '#ff5c93'], ['Magenta', '#ff2fd2'],
    ['Violet', '#9a52ff'], ['Indigo', '#5a4bff'], ['Warm White', '#ffd9aa'], ['Pure White', '#f4f7ff']
  ];

  // YouTube quick picks (checked as embeddable on 2026-12-09).
  var YT_PICKS = [
    { id: 'lTRiuFIWV54', title: '1 A.M Study Session · lofi hip hop', ch: 'Lofi Girl' },
    { id: '4xDzrJKXOOY', title: 'synthwave radio · beats to chill/game to', ch: 'Lofi Girl' },
    { id: '5yx6BWlEVcY', title: 'Chillhop Radio · jazzy & lofi hip hop beats', ch: 'Chillhop Music' },
    { id: 'Dx5qFachd3A', title: 'Relaxing Jazz Piano Radio', ch: 'Cafe Music BGM' },
    { id: 'aAkMkVFwAoo', title: 'All I Want for Christmas Is You', ch: 'Mariah Carey' },
    { id: 'L_LUpnjgPso', title: 'Fireplace Ambience · cozy fire', ch: 'Fireplace Atmosphere' }
  ];

  // Browser. Every site here was checked to allow being shown in a frame (no X-Frame-Options / frame-ancestors block)
  // on 2026-12-09. {lang} is swapped for the screen language.
  var WEB_SEARCH = {
    web: 'https://www.google.com/search?igu=1&hl={lang}&q=',
    maps: 'https://maps.google.com/maps?output=embed&hl={lang}&q=',
    wiki: 'https://{lang}.wikipedia.org/w/index.php?search='
  };
  var WEB_TILES = [
    ['Google', 'https://www.google.com/webhp?igu=1&hl={lang}'],
    ['Bing', 'https://www.bing.com/'],
    ['Google Maps', 'https://maps.google.com/maps?output=embed&hl={lang}&z=3&q=Atlantic%20Ocean'],
    ['Wikipedia', 'https://{lang}.wikipedia.org/'],
    ['Weather radar', 'https://embed.windy.com/embed2.html?lat=38&lon=-40&zoom=3&overlay=rain&product=ecmwf&level=surface&metricWind=default&metricTemp=default'],
    ['Weather', 'https://wttr.in/'],
    ['NPR News', 'https://text.npr.org/'],
    ['Radio Garden', 'https://radio.garden/'],
    ['OpenStreetMap', 'https://www.openstreetmap.org/export/embed.html?bbox=-74.06,40.68,-73.9,40.82&layer=mapnik'],
    ['Internet Archive', 'https://archive.org/']
  ];
  // Sites that refuse to be framed: skip the blank frame and offer to post the link to chat instead.
  var WEB_BLOCKED = ['secondlife.com', 'duckduckgo.com', 'reddit.com', 'facebook.com', 'instagram.com', 'x.com', 'twitter.com',
    'tiktok.com', 'twitch.tv', 'netflix.com', 'amazon.com', 'github.com', 'discord.com', 'linkedin.com', 'ycombinator.com',
    'cnn.com', 'speedtest.net', 'wolframalpha.com', 'mercedes-benz.com', 'lichess.org', 'flightradar24.com', 'timeanddate.com',
    'startpage.com', 'search.brave.com', 'mojeek.com'];

  window.SCLASS_DATA = {
    CATEGORIES: CATEGORIES, CURATED: CURATED, AMBIENT: AMBIENT, YT_PICKS: YT_PICKS,
    WEB_SEARCH: WEB_SEARCH, WEB_TILES: WEB_TILES, WEB_BLOCKED: WEB_BLOCKED,
    THEMES: ['dark', 'light', 'midnight', 'graphite'],
    RB_HOSTS: ['https://de1.api.radio-browser.info', 'https://de2.api.radio-browser.info', 'https://all.api.radio-browser.info'],
    VERSION: '1.0.0'
  };
})();
