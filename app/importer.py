"""Rezepte aus Webseiten, Text und Fotos erkennen.

- Webseiten: strukturierte Rezeptdaten (schema.org/Recipe als JSON-LD), wie sie Chefkoch, Lecker,
  Eat Smarter, Kitchen Stories, BBC Good Food und fast alle Food-Blogs (WordPress-Plugins) mitliefern.
  Fehlen sie und ist ein KI-Schlüssel da, liest die KI den Seitentext.
- Text: Regeln für deutsch- und englischsprachige Rezepte (Zutaten-/Zubereitungsblöcke, Mengen, Nummerierung).
- Fotos und Text per KI: Claude über das Paket „anthropic“ (optional).

Ergebnis ist immer ein Entwurf im Format der App; gespeichert wird erst, wenn die Person ihn prüft.
"""
import gzip, html, ipaddress, json, os, re, socket, urllib.error, urllib.parse, urllib.request, zlib

UA = ('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 '
      '(KHTML, like Gecko) Version/18.0 Safari/605.1.15')
AI_MODEL = os.environ.get('AI_MODEL', 'claude-opus-5-5')


class ImportProblem(Exception):
    """Verständliche Fehlermeldung für die Person, die importiert."""


def empty_draft(**kw):
    d = {'title': '', 'description': '', 'ingredients': '', 'steps': '', 'notes': '', 'source': '',
         'servings': 0, 'yield': '', 'prep': 0, 'cook': 0, 'total': 0, 'tags': [], 'photos': [],
         'category': '', 'oven_temp': 0, 'oven_mode': '', 'oven_rack': ''}
    d.update(kw)
    return d


# ---------------------------------------------------------------- Backen: Ofen & Kategorie
OVEN_RE = re.compile(r'(\d{3})\s*(?:-|–|bis)?\s*(?:\d{3})?\s*(?:°|grad)\s*c?\s*(?:\(|,)?\s*'
                     r'(umluft|heißluft|heissluft|ober-?\s*(?:/|und|u\.)\s*unterhitze|o\s*/\s*u(?:-hitze)?|unterhitze|oberhitze|fan|conventional)?', re.I)
RACK_RE = re.compile(r'(unter(?:st)?e[nr]?|mittler(?:e[nrs]?)?|ober(?:st)?e[nr]?)\s+(?:schiene|einschub|ebene|rille)|(?:schiene|einschub)\s*:?\s*(unten|mitte|oben)', re.I)
CAT_WORDS = [
    ('herzhaft', r'quiche|pizza|flammkuchen|zwiebelkuchen|tarte flambée|lauchkuchen|spinatkuchen|börek|empanada|calzone|pide|herzhaft'),
    ('kleingebaeck', r'plätzchen|kekse?\b|cookies?|muffins?|cupcakes?|brezeln?|makronen|vanillekipferl|spritzgebäck|lebkuchen|scones|brownies?|cantuccini|zimtschnecken|franzbrötchen|berliner|krapfen|waffeln|hörnchen|croissants?'),
    ('brot', r'brot\b|brote\b|brötchen|semmeln?|weckle|baguette|ciabatta|focaccia|sauerteig|vollkornbrot|bauernbrot|toastbrot|bagels?|laugen|dinkelbrot|roggen'),
    ('kuchen', r'kuchen|torte|cheesecake|käsekuchen|gugelhupf|biskuit|tarte|strudel|hefezopf|stollen|rolle\b|crumble|schnitte'),
]


def oven_from(text):
    """Temperatur, Heizart und Einschubhöhe aus Rezepttext lesen (erste plausible Angabe)."""
    out = {}
    for m in OVEN_RE.finditer(text or ''):
        t = int(m.group(1))
        if 100 <= t <= 300:
            out['oven_temp'] = t
            mode = (m.group(2) or '').lower()
            if mode:
                out['oven_mode'] = ('umluft' if re.match(r'umluft|hei|fan', mode) else 'unterhitze' if mode.startswith('unter')
                                    else 'oberhitze' if mode.startswith('oberhitze') else 'ou')
            break
    if 'oven_mode' not in out and re.search(r'umluft|heißluft', text or '', re.I) and 'oven_temp' in out:
        out['oven_mode'] = 'umluft'
    elif 'oven_mode' not in out and re.search(r'ober-?\s*(/|und)\s*unterhitze|o/u', text or '', re.I) and 'oven_temp' in out:
        out['oven_mode'] = 'ou'
    r = RACK_RE.search(text or '')
    if r:
        w = (r.group(1) or r.group(2)).lower()
        out['oven_rack'] = 'unten' if w.startswith('unt') else 'oben' if w.startswith('ob') else 'mitte'
    return out


def guess_category(*texts):
    t = ' '.join(texts).lower()
    for cat, rx in CAT_WORDS:
        if re.search(rx, t):
            return cat
    return ''


def baking(d):
    """Entwurf um Ofen-Angaben und Kategorie ergänzen, wo sie noch fehlen."""
    for k, v in oven_from(d.get('steps', '') + '\n' + d.get('notes', '')).items():
        d[k] = d.get(k) or v
    if not d.get('category'):
        d['category'] = guess_category(d.get('title', ''), ' '.join(d.get('tags', [])))
    return d


def image_kind(raw):
    if raw[:3] == b'\xff\xd8\xff':
        return 'jpg'
    if raw[:8] == b'\x89PNG\r\n\x1a\n':
        return 'png'
    if raw[:4] == b'RIFF' and raw[8:12] == b'WEBP':
        return 'webp'
    return ''


# ---------------------------------------------------------------- Netz (nur öffentliche Adressen)
def _public_host(host):
    try:
        infos = socket.getaddrinfo(host, None)
    except socket.gaierror:
        raise ImportProblem('Diese Adresse ist nicht erreichbar. Stimmt der Link?')
    for info in infos:
        ip = ipaddress.ip_address(info[4][0].split('%')[0])
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast or ip.is_unspecified:
            raise ImportProblem('Links ins eigene Netz werden aus Sicherheitsgründen nicht abgerufen')


def _check_url(url):
    p = urllib.parse.urlsplit(url)
    if p.scheme not in ('http', 'https') or not p.hostname:
        raise ImportProblem('Bitte einen Link einfügen, der mit http:// oder https:// beginnt')
    _public_host(p.hostname)


class _SafeRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        _check_url(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


_opener = urllib.request.build_opener(_SafeRedirect)


def fetch(url, limit=6_000_000, accept='text/html,application/xhtml+xml,*/*;q=0.8'):
    _check_url(url)
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': accept,
                                               'Accept-Language': 'de-DE,de;q=0.9,en;q=0.7',
                                               'Accept-Encoding': 'gzip, deflate'})
    try:
        with _opener.open(req, timeout=15) as r:
            raw = r.read(limit + 1)
            enc = r.headers.get('Content-Encoding', '')
            ctype = r.headers.get('Content-Type', '')
            final = r.geturl()
    except urllib.error.HTTPError as e:
        if e.code in (401, 403, 429):
            raise ImportProblem('Die Seite lässt keine automatischen Abrufe zu. Kopier den Rezepttext und füg ihn ein.')
        raise ImportProblem(f'Die Seite antwortet mit Fehler {e.code}')
    except (urllib.error.URLError, TimeoutError, OSError):
        raise ImportProblem('Die Seite ist gerade nicht erreichbar')
    if len(raw) > limit:
        raise ImportProblem('Die Seite ist zu groß')
    if enc == 'gzip':
        raw = gzip.decompress(raw)
    elif enc == 'deflate':
        raw = zlib.decompress(raw)
    return raw, ctype, final


def _decode(raw, ctype):
    m = re.search(r'charset=([\w-]+)', ctype or '') or re.search(rb'<meta[^>]+charset=["\']?([\w-]+)', raw[:4000], re.I)
    cs = m.group(1) if m else 'utf-8'
    cs = cs.decode() if isinstance(cs, bytes) else cs
    try:
        return raw.decode(cs, errors='replace')
    except LookupError:
        return raw.decode('utf-8', errors='replace')


# ---------------------------------------------------------------- Text-Helfer
def strip_html(s):
    s = re.sub(r'(?i)<br\s*/?>|</p>|</li>|</h\d>', '\n', str(s or ''))
    s = re.sub(r'<[^>]+>', '', s)
    s = html.unescape(html.unescape(s)).replace('\xa0', ' ')
    return '\n'.join(re.sub(r'[ \t]+', ' ', l).strip() for l in s.split('\n')).strip()


def iso_minutes(v):
    """ISO-8601-Dauer (PT1H30M, P0DT0H20M) oder „30 Min.“ in Minuten."""
    if isinstance(v, list):
        v = v[0] if v else ''
    s = str(v or '')
    m = re.match(r'^P(?:(\d+)D)?T?(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?', s, re.I)
    if m and any(m.groups()):
        d, h, mi = (float(x) if x else 0 for x in m.groups())
        return int(round(d * 1440 + h * 60 + mi))
    return text_minutes(s)


def text_minutes(s):
    s = str(s or '').lower()
    total = 0
    for num, unit in re.findall(r'(\d+(?:[.,]\d+)?)\s*(std|stunden?|h\b|hours?|hrs?|min)', s):
        n = float(num.replace(',', '.'))
        total += n * 60 if unit.startswith(('st', 'h')) else n
    return int(round(total))


def first_int(v):
    if isinstance(v, list):
        v = ' '.join(map(str, v))
    m = re.search(r'\d+', str(v or ''))
    return int(m.group()) if m else 0


def as_list(v):
    if v is None:
        return []
    return v if isinstance(v, list) else [v]


# ---------------------------------------------------------------- Webseiten
def _types(o):
    return [str(t).split('/')[-1].lower() for t in as_list(o.get('@type'))]


def _find_recipe(o):
    if isinstance(o, list):
        for x in o:
            r = _find_recipe(x)
            if r:
                return r
    elif isinstance(o, dict):
        if 'recipe' in _types(o):
            return o
        for k in ('@graph', 'mainEntity', 'mainEntityOfPage', 'itemListElement'):
            if k in o:
                r = _find_recipe(o[k])
                if r:
                    return r
    return None


def _image_url(v, base):
    for x in as_list(v):
        if isinstance(x, dict):
            x = x.get('url') or x.get('contentUrl') or ''
        if isinstance(x, str) and x.strip():
            return urllib.parse.urljoin(base, x.strip())
    return ''


def _instructions(v):
    """recipeInstructions kann Text, Liste von Texten, HowToStep oder HowToSection sein."""
    out = []

    def walk(x):
        if isinstance(x, str):
            for line in strip_html(x).split('\n'):
                line = clean_step(line)
                if line:
                    out.append(line)
        elif isinstance(x, list):
            for y in x:
                walk(y)
        elif isinstance(x, dict):
            t = _types(x)
            if 'howtosection' in t:
                if x.get('name') and not H_STEP.match(strip_html(x['name']).lower()):
                    out.append('# ' + strip_html(x['name']))
                walk(x.get('itemListElement') or [])
            else:
                walk(x.get('text') or x.get('name') or x.get('itemListElement') or '')
    walk(v)
    return '\n'.join(out)


TAG_SKIP = {'rezept', 'rezepte', 'recipe', 'recipes', 'gekocht', 'gebacken', 'europa', 'europe', 'kochen', 'backen',
            'einfach', 'easy', 'dinner', 'lunch', 'hauptgericht', 'main course', 'deutschland', 'germany'}


def from_jsonld(page, base):
    for m in re.finditer(r'<script[^>]+application/ld\+json[^>]*>(.*?)</script>', page, re.S | re.I):
        body = m.group(1).strip().removeprefix('<!--').removesuffix('-->').strip()
        try:
            data = json.loads(body)
        except json.JSONDecodeError:
            try:
                data = json.loads(re.sub(r'[\x00-\x1f]', ' ', body))
            except json.JSONDecodeError:
                continue
        r = _find_recipe(data)
        if not r:
            continue
        ingredients = [norm_ingredient(strip_html(i)) for i in as_list(r.get('recipeIngredient') or r.get('ingredients'))]
        tags = []
        for k in ('recipeCategory', 'recipeCuisine', 'keywords'):
            for t in as_list(r.get(k)):
                for part in str(t).split(','):
                    part = strip_html(part).strip()
                    if 1 < len(part) <= 30 and part.casefold() not in TAG_SKIP and part.casefold() not in (x.casefold() for x in tags):
                        tags.append(part)
        y = r.get('recipeYield')
        yt = strip_html(as_list(y)[-1] if isinstance(y, list) and y else y or '')
        d = empty_draft(
            title=strip_html(r.get('name'))[:160],
            description=strip_html(r.get('description'))[:2000],
            ingredients='\n'.join(i for i in ingredients if i),
            steps=_instructions(r.get('recipeInstructions')),
            servings=first_int(y), yield_=None,
            prep=iso_minutes(r.get('prepTime')), cook=iso_minutes(r.get('cookTime')),
            total=iso_minutes(r.get('totalTime')), tags=tags[:5], source=base)
        d.pop('yield_', None)
        if re.search(r'[►▶]|\d+\s+Bewertungen|Rezept mit \d|jetzt (entdecken|ausprobieren)', d['description'], re.I):
            d['description'] = ''  # Werbetext der Seite statt echter Beschreibung
        if 'chefkoch.' in base:
            d['title'] = re.sub(r'\s+von\s+\S+$', '', d['title'])
        unit = re.sub(r'^[\d\s.,-]+', '', yt).strip()
        d['yield'] = unit if unit and unit.lower() not in ('portionen', 'portion', 'servings', 'serving', 'personen') else ''
        return d, _image_url(r.get('image'), base)
    return None, ''


def page_text(page):
    page = re.sub(r'(?is)<(script|style|noscript|svg|header|footer|nav|form)\b.*?</\1>', ' ', page)
    return re.sub(r'\n{3,}', '\n\n', strip_html(page))


def og_image(page, base):
    m = re.search(r'<meta[^>]+property=["\']og:image["\'][^>]+content=["\']([^"\']+)', page, re.I) or \
        re.search(r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:image', page, re.I)
    return urllib.parse.urljoin(base, html.unescape(m.group(1))) if m else ''


def download_image(url):
    if not url:
        return None
    try:
        raw, _, _ = fetch(url, accept='image/avif,image/webp,image/jpeg,image/png,*/*;q=0.5')
    except ImportProblem:
        return None
    return raw if image_kind(raw) else None


def from_url(url, ai_key=''):
    url = url.strip()
    m = re.search(r'https?://\S+', url)
    if m:
        url = m.group().rstrip('.,;)»"\'')
    elif re.match(r'^[\w-]+(\.[\w-]+)+(/|$)', url):
        url = 'https://' + url
    raw, ctype, final = fetch(url)
    if 'html' not in ctype and not raw.lstrip()[:200].lower().startswith((b'<!doctype', b'<html')):
        raise ImportProblem('Unter diesem Link liegt keine Webseite')
    page = _decode(raw, ctype)
    draft, img = from_jsonld(page, final)
    if draft and (draft['ingredients'] or draft['steps']):
        draft['source'] = url
        return baking(draft), download_image(img or og_image(page, final))
    text = page_text(page)
    if ai_key:
        d = from_ai(ai_key, text=text[:80000], hint=f'Der Text stammt von der Webseite {final}.')
        d['source'] = url
        return baking(d), download_image(og_image(page, final))
    d = from_text(text)
    if not d['ingredients']:
        raise ImportProblem('Auf dieser Seite habe ich kein Rezept gefunden. Kopier den Rezepttext und füg ihn ein, '
                            'oder hinterleg einen KI-Schlüssel, dann klappt es auch mit solchen Seiten.')
    d['source'] = url
    t = re.search(r'<title[^>]*>(.*?)</title>', page, re.S | re.I)
    if t:
        d['title'] = strip_html(t.group(1)).split(' | ')[0].split(' - ')[0][:160]
    return d, download_image(og_image(page, final))


# ---------------------------------------------------------------- Text mit Regeln
H_ING = re.compile(r'^(zutaten|ingredients|du brauchst|ihr braucht|man braucht|einkaufsliste|für den|für die|für das)\b', re.I)
H_STEP = re.compile(r'^(zubereitung|anleitung|so geht\'?s|so wird\'?s gemacht|schritte|arbeitsschritte|instructions|method|directions|preparation)\b', re.I)
H_NOTE = re.compile(r'^(tipps?|notiz(en)?|hinweis(e)?|anmerkung(en)?|notes?|tips?)\b', re.I)
FRAC = {'½': '1/2', '¼': '1/4', '¾': '3/4', '⅓': '1/3', '⅔': '2/3', '⅛': '1/8'}
QTY = re.compile(r'^(\d|[½¼¾⅓⅔⅛]|ca\.?\s|etwas\b|eine?n?\b|einige\b|wenige?\b|prise\b|1 prise|n\.\s?b\.|nach belieben|a pinch|some\b|handvoll|bund\b|dose\b|pck\.?|päckchen)', re.I)
UNIT = re.compile(r'\b(g|kg|ml|l|cl|dl|el|tl|esslöffel|teelöffel|msp|prise|prisen|tasse|tassen|becher|dose|dosen|bund|pck|päckchen|stück|stk|zehe|zehen|scheibe|scheiben|cup|cups|tbsp|tsp|oz|lb)\b', re.I)
BULLET = re.compile(r'^\s*(?:[-–—•*·▢□☐◦●]|\[\s?\])\s*')
NUMBERING = re.compile(r'^\s*(?:schritt\s*)?\d{1,2}\s*[.):]\s+|^\s*step\s*\d+\s*[.:]?\s*', re.I)
META = re.compile(r'^(arbeitszeit|vorbereitung|zubereitungszeit|kochzeit|backzeit|ruhezeit|gesamtzeit|koch-/backzeit|prep time|cook time|total time|portionen|servings|schwierigkeit|kalorien|kcal)\b', re.I)


def norm_ingredient(s):
    s = BULLET.sub('', str(s or '')).strip()
    for k, v in FRAC.items():
        s = s.replace(k, ' ' + v + ' ')
    s = re.sub(r'\s+', ' ', s).strip()
    # Chefkoch-Schreibweise „1 Zwiebel(n)“, „2 Zehe/n“ glätten
    m = re.match(r'^([\d.,/ ]+)', s)
    plural = bool(m) and m.group(1).strip() not in ('1', '1/2', '1/4', '3/4', '0,5', '0.5')
    s = re.sub(r'(\w)(?:\((n|e|en|s)\)|/(n|e|en|s)\b)', lambda x: x.group(1) + ((x.group(2) or x.group(3)) if plural else ''), s)
    return s


def clean_step(s):
    s = BULLET.sub('', str(s or ''))
    s = NUMBERING.sub('', s)
    return re.sub(r'\s+', ' ', s).strip()


def looks_like_ingredient(line):
    l = BULLET.sub('', line).strip()
    if len(l) > 80 or l.endswith(('.', '!')) and len(l) > 40:
        return False
    return bool(QTY.match(l) or (UNIT.search(l) and re.search(r'\d', l)))


def from_text(text):
    """Eingefügten Text in Titel, Zutaten, Schritte und Notizen aufteilen – ganz ohne KI."""
    lines = [l.rstrip() for l in str(text).replace('\r', '').split('\n')]
    d = empty_draft()
    ing, steps, notes, desc = [], [], [], []
    mode = None
    blank = False
    for raw in lines:
        line = raw.strip()
        if not line:
            blank = True
            if mode == 'steps' and steps and steps[-1] != '':
                steps.append('')
            continue
        after_blank, blank = blank, False
        low = line.lower().rstrip(':')
        ym = re.match(r'^(?:zutaten\s+)?(?:für|ergibt|reicht für|menge:?)\s+(?:ca\.\s*)?(\d+)\s*([a-zäöüß]+)?\.?$', low)
        if ym:
            d['servings'] = d['servings'] or int(ym.group(1))
            unit = (ym.group(2) or '').capitalize()
            if unit and unit.lower() not in ('personen', 'portionen', 'person', 'portion'):
                d['yield'] = unit
            if ym.group(0).startswith('zutaten'):
                mode = 'ing'
            continue
        if META.match(low):
            if re.match(r'^(portionen|servings)', low) or re.search(r'für\s+\d+', low):
                d['servings'] = d['servings'] or first_int(line)
            elif re.match(r'^(arbeitszeit|vorbereitung|prep)', low):
                d['prep'] = d['prep'] or text_minutes(line)
            elif re.match(r'^(kochzeit|backzeit|koch-/backzeit|cook)', low):
                d['cook'] = d['cook'] or text_minutes(line)
            elif re.match(r'^(gesamtzeit|total)', low):
                d['total'] = d['total'] or text_minutes(line)
            continue
        if H_ING.match(low) and len(line) < 60:
            mode = 'ing'
            m = re.search(r'für\s+(\d+)\s*(personen|portionen|stück|stk)?', low)
            if m:
                d['servings'] = d['servings'] or int(m.group(1))
            if re.match(r'^(für|zutaten für)\s', low) and not re.search(r'\d+\s*(personen|portionen)', low):
                ing.append('# ' + line.rstrip(':'))
            continue
        if H_STEP.match(low) and len(line) < 60:
            mode = 'steps'
            continue
        if H_NOTE.match(low) and len(line) < 40:
            mode = 'notes'
            rest = re.sub(H_NOTE, '', line, count=1).lstrip(' :')
            if rest:
                notes.append(rest)
            continue
        if not d['title'] and not looks_like_ingredient(line) and len(line) <= 100:
            d['title'] = line.strip('*#_ ').rstrip(':')
            continue
        if mode is None:
            mode = 'ing' if looks_like_ingredient(line) else 'desc'
        if mode == 'desc' and looks_like_ingredient(line):
            mode = 'ing'
        if mode == 'ing':
            if line.endswith(':') and len(line) < 50:
                ing.append('# ' + line.rstrip(':'))
            elif looks_like_ingredient(line) or (len(line) < 45 and not line.endswith(('.', '!')) and not (after_blank and ing)):
                ing.append(norm_ingredient(line))
            else:
                mode = 'steps'
                steps.append(clean_step(line))
        elif mode == 'steps':
            if line.endswith(':') and len(line) < 50:
                steps.append('# ' + line.rstrip(':'))
            elif NUMBERING.match(line) or BULLET.match(line) or not steps or steps[-1] == '' or steps[-1].endswith(('.', '!', ':', ')')):
                steps.append(clean_step(line))
            else:
                steps[-1] = (steps[-1] + ' ' + clean_step(line)).strip()
        elif mode == 'notes':
            notes.append(line)
        else:
            desc.append(line)
    m = re.search(r'(?:für|ergibt|reicht für)\s+(\d+)\s*(personen|portionen|stück|stk)', str(text), re.I)
    if m and not d['servings']:
        d['servings'] = int(m.group(1))
    d['ingredients'] = '\n'.join(ing)
    d['steps'] = '\n'.join(s for s in steps if s)
    d['notes'] = '\n'.join(notes)
    d['description'] = ' '.join(desc)[:2000]
    return baking(d)


# ---------------------------------------------------------------- KI (Claude)
def ai_available():
    try:
        import anthropic  # noqa: F401
        return True
    except ImportError:
        return False


SECTION = {
    'type': 'object',
    'properties': {
        'heading': {'type': 'string', 'description': 'Zwischenüberschrift wie „Für den Teig“, sonst leer'},
        'lines': {'type': 'array', 'items': {'type': 'string'}},
    },
    'required': ['heading', 'lines'], 'additionalProperties': False,
}
SCHEMA = {
    'type': 'object',
    'properties': {
        'found': {'type': 'boolean', 'description': 'false, wenn im Material kein Rezept steht'},
        'title': {'type': 'string'},
        'description': {'type': 'string', 'description': 'Ein, zwei Sätze Einleitung, falls vorhanden, sonst leer'},
        'servings': {'type': 'integer', 'description': 'Anzahl Portionen/Personen, 0 wenn unbekannt'},
        'yield_unit': {'type': 'string', 'description': 'Nur wenn es keine Portionen sind, z. B. „Stück“ oder „Kuchen“; sonst leer'},
        'prep_minutes': {'type': 'integer'}, 'cook_minutes': {'type': 'integer'}, 'total_minutes': {'type': 'integer'},
        'ingredients': {'type': 'array', 'items': SECTION},
        'steps': {'type': 'array', 'items': SECTION},
        'notes': {'type': 'string', 'description': 'Tipps, Varianten, Hinweise aus der Vorlage, sonst leer'},
        'tags': {'type': 'array', 'items': {'type': 'string'}, 'description': 'Bis zu 4 kurze Schlagwörter, z. B. „Hefeteig“, „Sauerteig“, „Weihnachten“, „Vegan“'},
        'category': {'type': 'string', 'enum': ['kuchen', 'brot', 'kleingebaeck', 'herzhaft', ''],
                     'description': 'kuchen = Kuchen & Torten, brot = Brot & Brötchen, kleingebaeck = Plätzchen, Muffins, Brezeln & Co., herzhaft = Quiche, Pizza, Flammkuchen & Co., leer = sonstiges'},
        'oven_temp': {'type': 'integer', 'description': 'Backtemperatur in °C, 0 wenn nicht angegeben'},
        'oven_mode': {'type': 'string', 'enum': ['ou', 'umluft', 'unterhitze', 'oberhitze', ''], 'description': 'ou = Ober-/Unterhitze'},
        'oven_rack': {'type': 'string', 'enum': ['unten', 'mitte', 'oben', ''], 'description': 'Einschubhöhe, leer wenn nicht angegeben'},
    },
    'required': ['found', 'title', 'description', 'servings', 'yield_unit', 'prep_minutes', 'cook_minutes',
                 'total_minutes', 'ingredients', 'steps', 'notes', 'tags', 'category', 'oven_temp', 'oven_mode', 'oven_rack'],
    'additionalProperties': False,
}
SYSTEM = """Du überträgst Rezepte aus Fotos (Backbuchseiten, handgeschriebene Karten, Screenshots) oder Text in eine Back-App für Kuchen, Brot, Plätzchen und Herzhaftes.

- Übernimm das Rezept vollständig und getreu. Erfinde nichts dazu: keine Zutaten, Mengen, Zeiten oder Schritte, die nicht in der Vorlage stehen. Unbekannte Zahlen sind 0.
- Schreib auf Deutsch. Ist die Vorlage in einer anderen Sprache, übersetze sie und rechne amerikanische Maße (cups, oz, °F) in g, ml und °C um.
- Eine Zutat pro Zeile, Menge zuerst: „200 g Mehl“, „1 EL Olivenöl“, „1 Prise Salz“. Brüche als 1/2, 1/4. Übliche Abkürzungen: g, kg, ml, l, EL, TL, Msp., Pck.
- Ein Arbeitsschritt pro Eintrag, ohne Nummerierung, in ganzen Sätzen. Zusammengehörende Sätze bleiben in einem Schritt.
- Hat die Vorlage Abschnitte (z. B. „Für den Teig“, „Für die Füllung“), nutz sie als heading; sonst eine einzige Gruppe mit leerem heading.
- Bei Handschrift: Lies sorgfältig; nur wenn ein Wort wirklich nicht lesbar ist, schreib [?].
- Ofen: Backtemperatur, Heizart und Einschubhöhe in die eigenen Felder übernehmen, aber auch im jeweiligen Schritt stehen lassen. Gibt es mehrere Temperaturen, nimm die Hauptbacktemperatur.
- Geh-, Ruhe- und Backzeiten im Schritt als Zahl mit Einheit schreiben, z. B. „60 Minuten gehen lassen“, damit die App daraus Timer macht.
- Steht kein Rezept im Material, setz found auf false."""


def _sections(groups):
    out = []
    for g in groups or []:
        if g.get('heading', '').strip():
            out.append('# ' + g['heading'].strip())
        out += [l.strip() for l in g.get('lines', []) if l.strip()]
    return '\n'.join(out)


def from_ai(key, images=(), text='', hint=''):
    try:
        import anthropic
    except ImportError:
        raise ImportProblem('Die KI-Erkennung ist auf diesem Server nicht installiert (Paket „anthropic“ fehlt)')
    content = []
    for raw in images:
        kind = image_kind(raw)
        if not kind:
            raise ImportProblem('Ein Bild ist kein JPEG, PNG oder WebP')
        import base64
        content.append({'type': 'image', 'source': {'type': 'base64', 'media_type': {'jpg': 'image/jpeg'}.get(kind, f'image/{kind}'),
                                                     'data': base64.standard_b64encode(raw).decode()}})
    ask = 'Übertrag das Rezept in die App.'
    if images and len(images) > 1:
        ask += f' Die {len(images)} Bilder sind aufeinanderfolgende Seiten desselben Rezepts.'
    if hint:
        ask += ' ' + hint
    if text.strip():
        ask += '\n\n<vorlage>\n' + text.strip() + '\n</vorlage>'
    content.append({'type': 'text', 'text': ask})
    client = anthropic.Anthropic(api_key=key, timeout=120, max_retries=2)
    try:
        resp = client.beta.messages.create(
            model=AI_MODEL, max_tokens=16000, system=SYSTEM,
            messages=[{'role': 'user', 'content': content}],
            output_config={'format': {'type': 'json_schema', 'schema': SCHEMA}},
            betas=['server-side-fallback-2026-07-01'], fallbacks='default',
        )
    except anthropic.AuthenticationError:
        raise ImportProblem('Der KI-Schlüssel ist ungültig. Bitte unter Mehr → KI-Erkennung prüfen.')
    except anthropic.PermissionDeniedError:
        raise ImportProblem('Der KI-Schlüssel hat keine Berechtigung für dieses Modell')
    except anthropic.RateLimitError:
        raise ImportProblem('Die KI ist gerade ausgelastet oder das Guthaben ist aufgebraucht. Versuch es gleich noch einmal.')
    except anthropic.BadRequestError as e:
        msg = str(getattr(e, 'message', e))
        if 'credit' in msg.lower():
            raise ImportProblem('Das KI-Guthaben ist aufgebraucht (console.anthropic.com → Billing)')
        raise ImportProblem('Die KI konnte die Anfrage nicht verarbeiten: ' + msg[:200])
    except anthropic.APIConnectionError:
        raise ImportProblem('Die KI ist nicht erreichbar. Hat der Server Internet?')
    except anthropic.APIStatusError as e:
        raise ImportProblem(f'Die KI meldet einen Fehler ({e.status_code}). Versuch es gleich noch einmal.')
    if resp.stop_reason == 'refusal':
        raise ImportProblem('Die KI hat dieses Material abgelehnt')
    if resp.stop_reason == 'max_tokens':
        raise ImportProblem('Das Rezept ist zu lang für die KI-Erkennung')
    txt = next((b.text for b in resp.content if b.type == 'text'), '')
    try:
        r = json.loads(txt)
    except json.JSONDecodeError:
        raise ImportProblem('Die KI-Antwort war unvollständig. Versuch es noch einmal.')
    if not r.get('found') or not (r.get('ingredients') or r.get('steps')):
        raise ImportProblem('Darin habe ich kein Rezept gefunden')
    return empty_draft(
        title=r['title'][:160], description=r['description'][:2000],
        ingredients=_sections(r['ingredients']), steps=_sections(r['steps']), notes=r['notes'],
        servings=max(0, r['servings']), prep=max(0, r['prep_minutes']), cook=max(0, r['cook_minutes']),
        total=max(0, r['total_minutes']), tags=[t for t in r['tags'] if t][:6],
        category=r['category'], oven_temp=max(0, min(r['oven_temp'], 320)), oven_mode=r['oven_mode'], oven_rack=r['oven_rack'],
        **{'yield': r['yield_unit'][:40]})
