// SClass MOAP Media.lsl - 2027 S-Class media screens (Media on a Prim) and command relay.
// Put it in the car's ROOT prim and compile as Mono.
//
// What it does
//  - Finds the linked screen prims MOAP_Main, MOAP_Passenger, MOAP_Rear_L, MOAP_Rear_R (any that exist) and
//    puts the screen web page on face MEDIA_FACE of each, at its own pixel size.
//  - Gets a secure http-in URL for the car and hands it to the page (?cb=...&k=<token>).
//  - Takes the page's commands two ways and runs each one once (dedup on page instance + sequence number):
//      1. GET <cb>?s=<seq>&i=<instance>&sc=<screen>&k=<token>&c=<cmd>&a=<arg>
//      2. the page's URL hash (#s=..&i=..&c=..&a=..&h=<last 3>), read from PRIM_MEDIA_CURRENT_URL
//  - "set" commands (name, theme, accent) are saved in linkset data and every screen is reloaded with them.
//  - "set" wallpaper:<p:id | g:id | u:https://...> (picked on the main screen) is saved and only the passenger
//    screen, which shows nothing but the wallpaper, is reloaded with it.
//  - "web" open:<url> (from the screen's Browser, for sites that refuse to show inside it) posts the link in
//    local chat to everyone seated on the car (the owner if nobody sits), so they can open it in the viewer.
//  - Everything else goes to the car's other scripts as
//      llMessageLinked(LINK_SET, 7027, "<CMD>|<target>|<value>", NULL_KEY)
//    LIGHT|front_left|1   LIGHT|front_right|0   LIGHT|rear_left|1   LIGHT|rear_right|1   LIGHT|all|0
//    AMBIENT|on|1   AMBIENT|color|0.184,0.420,1.000   AMBIENT|level|0.8
//    DOOR|fl|toggle (fl fr rl rr all)   SUNROOF|open| (open close tilt toggle)   VISOR|left|toggle (left right)
//
// Owner chat on CHAT_CHANNEL:  /7 screens status | screens reload | screens url | screens reset
// Other scripts can ask for a reload with llMessageLinked(LINK_SET, 7028, "MOAP|reload", NULL_KEY).

// ============================== CONFIG ==============================
string  SITE_URL       = "https://zoedollyanna-arch.github.io/sclass-moap/"; // the GitHub Pages site (keep the trailing /)
integer MEDIA_FACE     = 0;                        // face that shows the screen on every MOAP_* prim
integer INTERACT       = PRIM_MEDIA_PERM_ANYONE;   // who can tap the screens: PRIM_MEDIA_PERM_OWNER, _GROUP or _ANYONE
integer NAV_BAR        = FALSE;                    // TRUE shows Second Life's media URL bar to the owner
integer WHITELIST      = TRUE;                     // TRUE: the screens only load pages from the site's host
string  LANG           = "";                       // "" = each viewer's own language, or "en", "es", "fr", "de"
string  DEFAULT_THEME  = "dark";                   // dark | light | midnight | graphite
string  DEFAULT_ACCENT = "#2f6bff";                // #rrggbb
integer LINK_NUM       = 7027;                     // link_message number the car's door/light scripts listen on
integer CHAT_CHANNEL   = 7;                        // owner chat commands (0 turns them off)
float   POLL           = 0.5;                      // seconds between reads of each screen's current URL
float   REBUILD_DELAY  = 2.0;                      // wait after a settings change before reloading the screens
float   URL_REFRESH_DELAY = 8.0;                   // after a region change, wait this long before reloading with the new link
integer DEBUG          = FALSE;                    // TRUE: tells the owner every command it relays
string  IMGBB_KEY      = "";                       // optional free api.imgbb.com key: wallpapers uploaded from a computer
                                                   // are then hosted there and show for everyone, not only the uploader
// Screen prims: name (matched ignoring case, spaces and _), screen id for the page, width px, height px
list SCREENS = [
    "MOAP_Main",      "main",      1920, 1080,
    "MOAP_Passenger", "passenger", 1920, 720,
    "MOAP_Rear_L",    "rear_l",    1280, 720,
    "MOAP_Rear_R",    "rear_r",    1280, 720
];
// ====================================================================

list    gNorm;          // normalised screen prim names
list    gLinks;         // link number per screen, -1 = not in this build
list    gLast;          // last current URL seen per screen
list    gInst;          // dedup, strided: [instance, highest seq, bitmask of the 31 seqs below it]
string  gCb;            // our http-in URL
key     gReq;           // pending URL request
integer gSecure = TRUE; // asking for a secure URL (FALSE = plain fallback)
string  gToken;         // shared secret the page sends back on the http path
string  gOwnerName;     // owner's display name, offered on the page's first-run screen
key     gNameReq;
float   gRebuildAt;     // llGetTime() when the screens should be (re)loaded, 0 = nothing pending
float   gUrlRetryAt;    // llGetTime() when to ask for a URL again, 0 = no retry pending
integer gStarting;      // TRUE until the first load after start or rez
float   gWebAt;         // llGetTime() of the last "web" link post (throttle)
float   gWallAt;        // llGetTime() when to reload the passenger screen with a new wallpaper, 0 = nothing pending

string norm(string s)
{
    s = llToLower(s);
    string out = "";
    integer n = llStringLength(s);
    integer i;
    for (i = 0; i < n; ++i)
    {
        string c = llGetSubString(s, i, i);
        if (llSubStringIndex("abcdefghijklmnopqrstuvwxyz0123456789", c) != -1) out += c;
    }
    return out;
}

integer scan()
{
    list found = [];
    integer s;
    integer ns = llGetListLength(gNorm);
    for (s = 0; s < ns; ++s) found += [-1];
    integer n = llGetNumberOfPrims();
    integer first = 1;
    if (n == 1) first = 0;
    integer i;
    for (i = first; i <= n; ++i)
    {
        integer ix = llListFindList(gNorm, [norm(llGetLinkName(i))]);
        if (ix != -1 && llGetAgentSize(llGetLinkKey(i)) == ZERO_VECTOR)
            found = llListReplaceList(found, [i], ix, ix);
    }
    integer diff = llDumpList2String(found, ",") != llDumpList2String(gLinks, ",");
    gLinks = found;
    return diff;
}

string theme()
{
    string v = llLinksetDataRead("moap_theme");
    if (v == "") v = DEFAULT_THEME;
    return v;
}

string accent()
{
    string v = llLinksetDataRead("moap_accent");
    if (v == "") v = DEFAULT_ACCENT;
    return v;
}

string siteHost()
{
    string h = SITE_URL;
    integer i = llSubStringIndex(h, "://");
    if (i != -1) h = llDeleteSubString(h, 0, i + 2);
    i = llSubStringIndex(h, "/");
    if (i > 0) h = llGetSubString(h, 0, i - 1);
    return h;
}

string pageUrl(integer s)
{
    string name = llLinksetDataRead("moap_name");
    string u = SITE_URL + "?screen=" + llList2String(SCREENS, s * 4 + 1);
    if (gCb != "") u += "&cb=" + llEscapeURL(gCb) + "&k=" + gToken;
    u += "&name=" + llEscapeURL(name) + "&theme=" + theme() + "&accent=" + llEscapeURL(accent());
    if (LANG != "") u += "&lang=" + LANG;
    if (name == "" && gOwnerName != "") u += "&owner=" + llEscapeURL(gOwnerName);
    if (llList2String(SCREENS, s * 4 + 1) == "passenger")
    {
        string wp = llLinksetDataRead("moap_wallpaper");
        if (wp != "") u += "&wp=" + llEscapeURL(wp) + "&wpt=" + llLinksetDataRead("moap_wallpaper_t");
    }
    else if (IMGBB_KEY != "") u += "&ik=" + llEscapeURL(IMGBB_KEY);
    return u;
}

applyScreen(integer s)
{
    integer link = llList2Integer(gLinks, s);
    if (link < 0) return;
    string url = pageUrl(s);
    integer ctrl = PRIM_MEDIA_PERM_NONE;
    if (NAV_BAR) ctrl = PRIM_MEDIA_PERM_OWNER;
    list p = [PRIM_MEDIA_HOME_URL, url, PRIM_MEDIA_CURRENT_URL, url,
        PRIM_MEDIA_AUTO_PLAY, TRUE, PRIM_MEDIA_AUTO_SCALE, TRUE, PRIM_MEDIA_AUTO_ZOOM, FALSE, PRIM_MEDIA_AUTO_LOOP, FALSE,
        PRIM_MEDIA_FIRST_CLICK_INTERACT, TRUE, PRIM_MEDIA_CONTROLS, PRIM_MEDIA_CONTROLS_MINI,
        PRIM_MEDIA_WIDTH_PIXELS, llList2Integer(SCREENS, s * 4 + 2),
        PRIM_MEDIA_HEIGHT_PIXELS, llList2Integer(SCREENS, s * 4 + 3),
        PRIM_MEDIA_PERMS_INTERACT, INTERACT, PRIM_MEDIA_PERMS_CONTROL, ctrl,
        PRIM_MEDIA_WHITELIST_ENABLE, WHITELIST];
    if (WHITELIST) p += [PRIM_MEDIA_WHITELIST, siteHost()];
    integer r = llSetLinkMedia(link, MEDIA_FACE, p);
    if (r != STATUS_OK) llOwnerSay(llList2String(SCREENS, s * 4) + ": media error " + (string)r);
    gLast = llListReplaceList(gLast, [url], s, s);
}

rebuild()
{
    gRebuildAt = 0.0;
    gStarting = FALSE;
    integer s;
    integer n = llGetListLength(gLinks);
    for (s = 0; s < n; ++s) applyScreen(s);
}

requestUrl()
{
    if (gCb != "") llReleaseURL(gCb);
    gCb = "";
    if (gSecure) gReq = llRequestSecureURL();
    else gReq = llRequestURL();
    gUrlRetryAt = llGetTime() + 30.0;   // ask again if no answer comes
}

// ---------------------------------------------------------------- commands
integer fresh(string inst, integer s)
{
    if (s <= 0) return FALSE;
    integer i = llListFindList(gInst, [inst]);
    if (i == -1)
    {
        gInst += [inst, s, 0];
        if (llGetListLength(gInst) > 24) gInst = llDeleteSubList(gInst, 0, 2);
        return TRUE;
    }
    integer top = llList2Integer(gInst, i + 1);
    integer mask = llList2Integer(gInst, i + 2);
    if (s > top)
    {
        integer d = s - top;
        if (d >= 31) mask = 0;
        else mask = ((mask << d) | (1 << (d - 1))) & 0x7FFFFFFF;
        gInst = llListReplaceList(gInst, [s, mask], i + 1, i + 2);
        return TRUE;
    }
    integer back = top - s;
    if (back == 0 || back > 31) return FALSE;
    integer bit = 1 << (back - 1);
    if (mask & bit) return FALSE;
    gInst = llListReplaceList(gInst, [mask | bit], i + 2, i + 2);
    return TRUE;
}

string qv(list pairs, string k)
{
    integer n = llGetListLength(pairs);
    integer i;
    for (i = 0; i < n; ++i)
    {
        string p = llList2String(pairs, i);
        integer eq = llSubStringIndex(p, "=");
        if (eq > 0) if (llGetSubString(p, 0, eq - 1) == k) return llUnescapeURL(llDeleteSubString(p, 0, eq));
    }
    return "";
}

vector hexColor(string v)
{
    v = llToLower(llStringTrim(v, STRING_TRIM));
    if (llGetSubString(v, 0, 0) == "#") v = llDeleteSubString(v, 0, 0);
    if (llStringLength(v) != 6) return <-1.0, -1.0, -1.0>;
    integer i;
    for (i = 0; i < 6; ++i)
        if (llSubStringIndex("0123456789abcdef", llGetSubString(v, i, i)) == -1) return <-1.0, -1.0, -1.0>;
    return <(float)((integer)("0x" + llGetSubString(v, 0, 1))),
            (float)((integer)("0x" + llGetSubString(v, 2, 3))),
            (float)((integer)("0x" + llGetSubString(v, 4, 5)))> / 255.0;
}

string dec(float x, integer places)   // fixed decimals, e.g. dec(0.1843, 3) = "0.184"
{
    integer scale = 1;
    integer i;
    for (i = 0; i < places; ++i) scale *= 10;
    integer m = llRound(x * scale);
    return (string)(m / scale) + "." + llGetSubString((string)(scale + m % scale), 1, places);
}

relay(string cmd, string target, string value)
{
    llMessageLinked(LINK_SET, LINK_NUM, cmd + "|" + target + "|" + value, NULL_KEY);
    if (DEBUG) llOwnerSay("screen -> " + cmd + "|" + target + "|" + value);
}

doCommand(string c, string a)
{
    string k = a;
    string v = "";
    integer colon = llSubStringIndex(a, ":");
    if (colon != -1)
    {
        k = llGetSubString(a, 0, colon - 1);
        v = llDeleteSubString(a, 0, colon);
    }
    if (c == "light")
    {
        if (llListFindList(["front_left", "front_right", "rear_left", "rear_right", "all"], [k]) != -1 && (v == "0" || v == "1"))
            relay("LIGHT", k, v);
    }
    else if (c == "ambient")
    {
        if (k == "on" && (v == "0" || v == "1")) relay("AMBIENT", "on", v);
        else if (k == "color")
        {
            vector col = hexColor(v);
            if (col.x >= 0.0) relay("AMBIENT", "color", dec(col.x, 3) + "," + dec(col.y, 3) + "," + dec(col.z, 3));
        }
        else if (k == "level")
        {
            float l = (float)v;
            if (l < 0.0) l = 0.0;
            if (l > 1.0) l = 1.0;
            string s = dec(l, 2);   // "0.80" -> "0.8"
            if (llGetSubString(s, -1, -1) == "0") s = llDeleteSubString(s, -1, -1);
            relay("AMBIENT", "level", s);
        }
    }
    else if (c == "door")
    {
        if (llListFindList(["fl", "fr", "rl", "rr", "all"], [k]) != -1)
        {
            if (v != "open" && v != "close") v = "toggle";
            relay("DOOR", k, v);
        }
    }
    else if (c == "sunroof")
    {
        if (llListFindList(["open", "close", "tilt", "toggle"], [k]) != -1) relay("SUNROOF", k, "");
    }
    else if (c == "visor")
    {
        if (k == "left" || k == "right")
        {
            if (v != "open" && v != "close") v = "toggle";
            relay("VISOR", k, v);
        }
    }
    else if (c == "set")
    {
        if (k == "name")
        {
            string nm = llStringTrim(llUnescapeURL(v), STRING_TRIM);
            if (llStringLength(nm) > 32) nm = llStringTrim(llGetSubString(nm, 0, 31), STRING_TRIM);
            llLinksetDataWrite("moap_name", nm);
        }
        else if (k == "theme")
        {
            if (llListFindList(["dark", "light", "midnight", "graphite"], [v]) == -1) return;
            llLinksetDataWrite("moap_theme", v);
        }
        else if (k == "accent")
        {
            vector col = hexColor(v);
            if (col.x < 0.0) return;
            v = llToLower(v);
            if (llGetSubString(v, 0, 0) != "#") v = "#" + v;
            llLinksetDataWrite("moap_accent", v);
        }
        else if (k == "wallpaper")
        {
            string w = llStringTrim(llUnescapeURL(v), STRING_TRIM);
            string kind = llGetSubString(w, 0, 1);
            if (llStringLength(w) > 300 || llStringLength(w) < 3) return;
            if (kind != "p:" && kind != "g:" && llSubStringIndex(w, "u:https://") != 0) return;
            llLinksetDataWrite("moap_wallpaper", w);
            llLinksetDataWrite("moap_wallpaper_t", (string)llGetUnixTime());
            if (DEBUG) llOwnerSay("passenger wallpaper = " + w);
            gWallAt = llGetTime() + 1.0;   // reload only the passenger screen
            return;
        }
        else return;
        if (DEBUG) llOwnerSay("screen setting " + k + " = " + llLinksetDataRead("moap_" + k));
        gRebuildAt = llGetTime() + REBUILD_DELAY;   // one reload for a burst of changes
    }
    else if (c == "web")
    {
        // The Browser page asks for a link to be handed to the riders (sites that refuse to show in an iframe).
        if (k != "open" || llGetTime() - gWebAt < 2.0) return;
        string u = llStringTrim(llUnescapeURL(v), STRING_TRIM);
        if (llSubStringIndex(u, "https://") != 0 && llSubStringIndex(u, "http://") != 0) return;
        if (llStringLength(u) > 900) return;
        gWebAt = llGetTime();
        integer first = llGetObjectPrimCount(llGetKey()) + 1;   // seated avatars come after the prims
        integer last = llGetNumberOfPrims();
        if (first > last) llRegionSayTo(llGetOwner(), 0, "Screen link: " + u);
        integer i;
        for (i = first; i <= last; ++i) llRegionSayTo(llGetLinkKey(i), 0, "Screen link: " + u);
    }
}

take(string inst, integer s, string c, string a)
{
    if (c != "" && fresh(inst, s)) doCommand(c, a);
}

parseHash(string url)
{
    integer p = llSubStringIndex(url, "#");
    if (p == -1) return;
    list pairs = llParseString2List(llDeleteSubString(url, 0, p), ["&"], []);
    string inst = qv(pairs, "i");
    if (inst == "") inst = "hash";
    list hs = llParseString2List(qv(pairs, "h"), [";"], []);   // older commands first
    integer n = llGetListLength(hs);
    integer j;
    for (j = 0; j < n; ++j)
    {
        list f = llParseStringKeepNulls(llList2String(hs, j), [","], []);
        if (llGetListLength(f) == 3)
            take(inst, (integer)llList2String(f, 0), llUnescapeURL(llList2String(f, 1)), llUnescapeURL(llList2String(f, 2)));
    }
    take(inst, (integer)qv(pairs, "s"), qv(pairs, "c"), qv(pairs, "a"));
}

poll()
{
    integer s;
    integer n = llGetListLength(gLinks);
    for (s = 0; s < n; ++s)
    {
        integer link = llList2Integer(gLinks, s);
        if (link >= 0)
        {
            string cur = llList2String(llGetLinkMedia(link, MEDIA_FACE, [PRIM_MEDIA_CURRENT_URL]), 0);
            if (cur != llList2String(gLast, s))
            {
                gLast = llListReplaceList(gLast, [cur], s, s);
                parseHash(cur);
            }
        }
    }
}

status()
{
    string out = "S-Class screens";
    integer s;
    integer n = llGetListLength(gLinks);
    for (s = 0; s < n; ++s)
    {
        integer link = llList2Integer(gLinks, s);
        string where = "missing";
        if (link >= 0) where = "link " + (string)link;
        out += "\n  " + llList2String(SCREENS, s * 4) + ": " + where;
    }
    string linkTxt = "waiting for the region";
    if (gCb != "") linkTxt = "ready";
    string name = llLinksetDataRead("moap_name");
    if (name == "") name = "(not set)";
    out += "\nCar link: " + linkTxt +"\nName: " + name + "   Theme: " + theme() + "   Accent: " + accent()
        + "\nFree memory: " + (string)llGetFreeMemory() + " bytes";
    llOwnerSay(out);
}

start()
{
    gNorm = [];
    gLast = [];
    integer s;
    integer ns = llGetListLength(SCREENS) / 4;
    for (s = 0; s < ns; ++s)
    {
        gNorm += [norm(llList2String(SCREENS, s * 4))];
        gLast += [""];
    }
    gLinks = [];
    scan();
    for (s = 0; s < ns; ++s)   // remember what is showing now, so an old hash is never replayed
    {
        integer link = llList2Integer(gLinks, s);
        if (link >= 0) gLast = llListReplaceList(gLast, [llList2String(llGetLinkMedia(link, MEDIA_FACE, [PRIM_MEDIA_CURRENT_URL]), 0)], s, s);
    }
    gToken = llLinksetDataRead("moap_token");
    if (llStringLength(gToken) != 16 || llLinksetDataRead("moap_token_owner") != (string)llGetOwner())
    {
        gToken = llGetSubString(llSHA1String((string)llGenerateKey()), 0, 15);
        llLinksetDataWrite("moap_token", gToken);
        llLinksetDataWrite("moap_token_owner", (string)llGetOwner());
    }
    gNameReq = llRequestDisplayName(llGetOwner());
    gStarting = TRUE;
    gSecure = TRUE;
    gRebuildAt = llGetTime() + 6.0;   // load the screens now-ish even if the region is slow with a URL
    requestUrl();
    llSetTimerEvent(POLL);
}

default
{
    state_entry()
    {
        start();
        if (CHAT_CHANNEL) llListen(CHAT_CHANNEL, "", llGetOwner(), "");
        integer found = 0;
        integer s;
        for (s = 0; s < llGetListLength(gLinks); ++s) if (llList2Integer(gLinks, s) >= 0) ++found;
        llOwnerSay("S-Class screens: " + (string)found + " screen(s) found. Say /" + (string)CHAT_CHANNEL + " screens status for details.");
    }

    on_rez(integer p)
    {
        gStarting = TRUE;
        gSecure = TRUE;
        gRebuildAt = llGetTime() + 6.0;
        requestUrl();
    }

    changed(integer c)
    {
        if (c & CHANGED_OWNER)
        {
            llLinksetDataDelete("moap_name");
            llLinksetDataDelete("moap_token");
            llResetScript();
        }
        if (c & (CHANGED_REGION | CHANGED_REGION_START))
        {
            gSecure = TRUE;
            requestUrl();
        }
        if (c & CHANGED_LINK)
        {
            if (scan()) rebuild();   // sitting avatars don't change the screen links, so no reload for them
        }
        if (c & CHANGED_MEDIA) poll();
    }

    http_request(key id, string method, string body)
    {
        if (id == gReq)
        {
            gReq = NULL_KEY;
            if (method == URL_REQUEST_GRANTED)
            {
                gCb = body;
                gUrlRetryAt = 0.0;
                if (gStarting) rebuild();
                else gRebuildAt = llGetTime() + URL_REFRESH_DELAY;
            }
            else if (method == URL_REQUEST_DENIED)
            {
                // No URL here (parcel out of URLs, or no scripts). The screens still work through the hash path.
                if (gSecure) { gSecure = FALSE; requestUrl(); }
                else { gSecure = TRUE; gUrlRetryAt = llGetTime() + 60.0; }
            }
            return;
        }
        if (method == URL_REQUEST_GRANTED) { llReleaseURL(body); return; }   // answer to an older request
        if (method == URL_REQUEST_DENIED) return;
        if (method != "GET" && method != "POST")
        {
            llHTTPResponse(id, 405, "Method Not Allowed");
            return;
        }
        list pairs = llParseString2List(llGetHTTPHeader(id, "x-query-string"), ["&"], []);
        if (qv(pairs, "k") != gToken)
        {
            llHTTPResponse(id, 403, "Forbidden");
            return;
        }
        llHTTPResponse(id, 200, "OK");
        string inst = qv(pairs, "i");
        if (inst == "") inst = "http";
        take(inst, (integer)qv(pairs, "s"), qv(pairs, "c"), qv(pairs, "a"));
    }

    timer()
    {
        poll();
        float now = llGetTime();
        if (gRebuildAt > 0.0 && now >= gRebuildAt) rebuild();
        else if (gWallAt > 0.0 && now >= gWallAt)
        {
            gWallAt = 0.0;
            integer i = llListFindList(SCREENS, ["passenger"]);
            if (i != -1) applyScreen(i / 4);
        }
        if (gUrlRetryAt > 0.0 && now >= gUrlRetryAt && gCb == "") requestUrl();
    }

    dataserver(key q, string data)
    {
        if (q == gNameReq) gOwnerName = data;
    }

    link_message(integer sender, integer num, string msg, key id)
    {
        if (num == LINK_NUM + 1 && msg == "MOAP|reload") rebuild();
    }

    listen(integer ch, string name, key id, string msg)
    {
        list w = llParseString2List(llToLower(llStringTrim(msg, STRING_TRIM)), [" "], []);
        if (llList2String(w, 0) != "screens") return;
        string cmd = llList2String(w, 1);
        if (cmd == "status") status();
        else if (cmd == "reload") { rebuild(); llOwnerSay("Screens reloaded."); }
        else if (cmd == "url") { gSecure = TRUE; requestUrl(); llOwnerSay("Asking the region for a new car link..."); }
        else if (cmd == "reset")
        {
            llLinksetDataDelete("moap_name");
            llLinksetDataDelete("moap_theme");
            llLinksetDataDelete("moap_accent");
            llLinksetDataDelete("moap_wallpaper");
            llLinksetDataDelete("moap_wallpaper_t");
            rebuild();
            llOwnerSay("Screen name, theme, accent and passenger wallpaper reset.");
        }
        else llOwnerSay("Screens: status | reload | url | reset");
    }
}
