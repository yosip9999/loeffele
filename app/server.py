#!/usr/bin/env python3
"""Löffele – Backrezepte im Bekanntenkreis teilen.

Python-Standardbibliothek; nur die KI-Erkennung nutzt zusätzlich das Paket „anthropic“ (optional).
Daten liegen als JSON in DATA_DIR, Fotos daneben in DATA_DIR/photos.
Umgebungsvariablen:
  PORT               (Standard 8000)
  DATA_DIR           (Standard ./data)
  BACKUP_KEEP        Anzahl automatischer Sicherungen (Standard 60)
  ANTHROPIC_API_KEY  Schlüssel für die KI-Rezepterkennung (alternativ in der App unter „Mehr“)
  AI_MODEL           Claude-Modell (Standard claude-opus-5-5)
"""
import base64, datetime, gzip, json, os, re, secrets, shutil, tempfile, threading, time
import urllib.parse
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path

import importer

VERSION = '1.1.0'
BASE = Path(__file__).resolve().parent
STATIC = BASE / 'static'
DATA_DIR = Path(os.environ.get('DATA_DIR', BASE.parent / 'data')).resolve()
DB_FILE = DATA_DIR / 'loeffele.json'
BACKUP_DIR = DATA_DIR / 'backups'
PHOTO_DIR = DATA_DIR / 'photos'
BACKUP_KEEP = int(os.environ.get('BACKUP_KEEP', '60'))
BACKUP_INTERVAL = 600
TRASH_DAYS = 30
ID_RE = re.compile(r'^[0-9a-f]{16}$')
CATEGORIES = ('kuchen', 'brot', 'kleingebaeck', 'herzhaft')
OVEN_MODES = ('ou', 'umluft', 'unterhitze', 'oberhitze')
RACKS = ('unten', 'mitte', 'oben')
PHOTO_TYPES = {'jpg': 'image/jpeg', 'png': 'image/png', 'webp': 'image/webp'}
LOCK = threading.RLock()
DB = None
_last_backup = 0.0


# ---------------------------------------------------------------- Hilfen
def uid():
    return secrets.token_hex(8)


def now():
    return datetime.datetime.now().astimezone().isoformat(timespec='seconds')


def clean(s, n=120):
    return re.sub(r'\s+', ' ', str(s or '')).strip()[:n]


def block(s, n=20000):
    """Mehrzeiliger Text: Zeilen behalten, Leerraum am Rand und Mehrfach-Leerzeilen weg."""
    lines = [re.sub(r'[ \t]+', ' ', l).strip() for l in str(s or '').replace('\r', '').split('\n')]
    return re.sub(r'\n{3,}', '\n\n', '\n'.join(lines)).strip()[:n]


def minutes(v):
    try:
        m = int(float(str(v).replace(',', '.')))
    except (TypeError, ValueError):
        return 0
    return max(0, min(m, 60 * 24 * 14))


def atomic_write(path, obj):
    fd, tmp = tempfile.mkstemp(dir=path.parent, suffix='.tmp')
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as f:
            json.dump(obj, f, ensure_ascii=False, indent=1)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


def backup(force=False):
    global _last_backup
    if not DB_FILE.exists() or (not force and time.time() - _last_backup < BACKUP_INTERVAL):
        return
    stamp = datetime.datetime.now().strftime('%Y%m%d-%H%M%S-%f')
    shutil.copy2(DB_FILE, BACKUP_DIR / f'{stamp}.json')
    _last_backup = time.time()
    for p in sorted(BACKUP_DIR.glob('*.json'))[:-BACKUP_KEEP]:
        p.unlink()


def save(force_backup=False):
    backup(force_backup)
    DB['rev'] = DB.get('rev', 0) + 1
    atomic_write(DB_FILE, DB)


def empty_db():
    return {'version': 1, 'rev': 1, 'people': [], 'recipes': [], 'collections': [],
            'favorites': {}, 'settings': {}, 'trash': []}


def load_db():
    global DB
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    BACKUP_DIR.mkdir(exist_ok=True)
    PHOTO_DIR.mkdir(exist_ok=True)
    if DB_FILE.exists():
        DB = json.loads(DB_FILE.read_text('utf-8'))
        for k, v in empty_db().items():
            DB.setdefault(k, v)
    else:
        DB = empty_db()
        atomic_write(DB_FILE, DB)


def public_state():
    s = {k: v for k, v in DB.items() if k != 'settings'}
    s['ai'] = ai_status()
    s['version_app'] = VERSION
    return s


# ---------------------------------------------------------------- KI-Schlüssel
def ai_key():
    return os.environ.get('ANTHROPIC_API_KEY') or DB.get('settings', {}).get('ai_key', '')


def ai_status():
    if not importer.ai_available():
        return {'ready': False, 'reason': 'Paket „anthropic“ fehlt auf dem Server'}
    if not ai_key():
        return {'ready': False, 'reason': 'Kein API-Schlüssel hinterlegt'}
    return {'ready': True, 'from_env': bool(os.environ.get('ANTHROPIC_API_KEY'))}


# ---------------------------------------------------------------- Fotos
def photo_file(pid):
    if not ID_RE.match(str(pid or '')):
        return None
    for ext in PHOTO_TYPES:
        f = PHOTO_DIR / f'{pid}.{ext}'
        if f.is_file():
            return f
    return None


def store_photo(raw):
    kind = importer.image_kind(raw)
    if not kind:
        raise ValueError('Das Bild ist kein JPEG, PNG oder WebP')
    if len(raw) > 6_000_000:
        raise ValueError('Bild ist zu groß')
    pid = uid()
    (PHOTO_DIR / f'{pid}.{kind}').write_bytes(raw)
    return pid


def data_url_bytes(s):
    s = str(s or '')
    m = re.match(r'^data:image/(jpeg|png|webp);base64,', s)
    if not m:
        raise ValueError('Bitte ein Bild senden')
    return base64.b64decode(s[m.end():], validate=True)


# ---------------------------------------------------------------- Aktionen
def person(q):
    name = clean(q.get('user'), 40)
    if name not in DB['people']:
        raise ValueError('Bitte zuerst deinen Namen wählen')
    return name


def recipe_of(rid):
    return next((r for r in DB['recipes'] if r['id'] == rid), None)


def collection_of(cid):
    return next((c for c in DB['collections'] if c['id'] == cid), None)


def trash_put(kind, by, label, payload):
    cutoff = (datetime.datetime.now().astimezone() - datetime.timedelta(days=TRASH_DAYS)).isoformat(timespec='seconds')
    DB['trash'] = [t for t in DB['trash'] if t['at'] >= cutoff][-300:]
    t = {'tid': uid(), 'kind': kind, 'at': now(), 'by': by, 'label': clean(label, 160), **payload}
    DB['trash'].append(t)
    return t['tid']


def act_person(q):
    name = clean(q.get('name'), 40)
    if not name:
        raise ValueError('Name fehlt')
    if name not in DB['people']:
        DB['people'].append(name)
    return {'name': name}


def recipe_fields(q):
    title = clean(q.get('title'), 160)
    if not title:
        raise ValueError('Das Rezept braucht einen Namen')
    photos = [p for p in (q.get('photos') or [])[:12] if photo_file(p)]
    tags = []
    for t in (q.get('tags') or [])[:16]:
        t = clean(t, 30)
        if t and t.casefold() not in (x.casefold() for x in tags):
            tags.append(t)
    try:
        servings = max(0, min(int(float(str(q.get('servings') or 0).replace(',', '.'))), 999))
    except ValueError:
        servings = 0
    return {
        'title': title, 'description': block(q.get('description'), 2000),
        'ingredients': block(q.get('ingredients')), 'steps': block(q.get('steps'), 40000),
        'notes': block(q.get('notes'), 6000), 'source': clean(q.get('source'), 500),
        'servings': servings, 'yield': clean(q.get('yield'), 40),
        'prep': minutes(q.get('prep')), 'cook': minutes(q.get('cook')), 'total': minutes(q.get('total')),
        'tags': tags, 'photos': photos,
        'category': q.get('category') if q.get('category') in CATEGORIES else '',
        'oven_temp': max(0, min(minutes(q.get('oven_temp')), 320)),
        'oven_mode': q.get('oven_mode') if q.get('oven_mode') in OVEN_MODES else '',
        'oven_rack': q.get('oven_rack') if q.get('oven_rack') in RACKS else '',
    }


def act_recipe(q):
    """Rezept anlegen oder ändern. Ändern darf nur, wer es eingestellt hat."""
    user = person(q)
    fields = recipe_fields(q)
    rid = q.get('id')
    if rid:
        r = recipe_of(rid)
        if not r:
            raise ValueError('Rezept nicht gefunden')
        if r['by'] != user:
            raise ValueError(f'Nur {r["by"]} kann dieses Rezept ändern. Du kannst es kopieren.')
        r.update(fields, updated=now())
    else:
        r = {'id': uid(), 'by': user, 'created': now(), 'updated': now(), **fields}
        if q.get('copy_of') and recipe_of(q['copy_of']):
            r['copy_of'] = q['copy_of']
        DB['recipes'].append(r)
    return {'id': r['id']}


def act_recipe_delete(q):
    user = person(q)
    r = recipe_of(q.get('id'))
    if not r:
        raise ValueError('Rezept nicht gefunden')
    if r['by'] != user:
        raise ValueError(f'Nur {r["by"]} kann dieses Rezept löschen')
    DB['recipes'].remove(r)
    cols = [c['id'] for c in DB['collections'] if r['id'] in c['recipes']]
    favs = [p for p, ids in DB['favorites'].items() if r['id'] in ids]
    for c in DB['collections']:
        c['recipes'] = [x for x in c['recipes'] if x != r['id']]
    for p in favs:
        DB['favorites'][p].remove(r['id'])
    return {'tid': trash_put('recipe', user, r['title'], {'recipe': r, 'collections': cols, 'favs': favs})}


def act_favorite(q):
    user = person(q)
    r = recipe_of(q.get('id'))
    if not r:
        raise ValueError('Rezept nicht gefunden')
    favs = DB['favorites'].setdefault(user, [])
    on = r['id'] not in favs
    if on:
        favs.insert(0, r['id'])
    else:
        favs.remove(r['id'])
    return {'on': on}


def act_collection(q):
    """Sammlung anlegen oder umbenennen. Sammlungen sind für alle sichtbar, verwalten darf sie, wer sie angelegt hat."""
    user = person(q)
    name = clean(q.get('name'), 60)
    if not name:
        raise ValueError('Name fehlt')
    c = collection_of(q.get('id')) if q.get('id') else None
    if c:
        if c['by'] != user:
            raise ValueError(f'Diese Sammlung gehört {c["by"]}')
        c['name'] = name
    else:
        c = {'id': uid(), 'name': name, 'by': user, 'created': now(), 'recipes': []}
        DB['collections'].append(c)
    rid = q.get('recipe')
    if rid and recipe_of(rid) and rid not in c['recipes']:
        c['recipes'].insert(0, rid)
    return {'id': c['id']}


def act_collection_toggle(q):
    user = person(q)
    c = collection_of(q.get('id'))
    r = recipe_of(q.get('recipe'))
    if not c or not r:
        raise ValueError('Nicht gefunden')
    if c['by'] != user:
        raise ValueError(f'Diese Sammlung gehört {c["by"]}')
    on = r['id'] not in c['recipes']
    if on:
        c['recipes'].insert(0, r['id'])
    else:
        c['recipes'].remove(r['id'])
    return {'on': on}


def act_collection_delete(q):
    user = person(q)
    c = collection_of(q.get('id'))
    if not c:
        raise ValueError('Sammlung nicht gefunden')
    if c['by'] != user:
        raise ValueError(f'Diese Sammlung gehört {c["by"]}')
    DB['collections'].remove(c)
    return {'tid': trash_put('collection', user, c['name'], {'collection': c})}


def act_trash_restore(q):
    person(q)
    t = next((t for t in DB['trash'] if t['tid'] == q.get('tid')), None)
    if not t:
        raise ValueError('Nicht mehr im Papierkorb')
    if t['kind'] == 'recipe':
        r = t['recipe']
        if not recipe_of(r['id']):
            DB['recipes'].append(r)
        for c in DB['collections']:
            if c['id'] in t.get('collections', []) and r['id'] not in c['recipes']:
                c['recipes'].append(r['id'])
        for p in t.get('favs', []):
            DB['favorites'].setdefault(p, [])
            if r['id'] not in DB['favorites'][p]:
                DB['favorites'][p].append(r['id'])
    elif t['kind'] == 'collection':
        c = t['collection']
        c['recipes'] = [x for x in c['recipes'] if recipe_of(x)]
        if not collection_of(c['id']):
            DB['collections'].append(c)
    DB['trash'].remove(t)
    return {}


def act_rename(q):
    """Eigenen Namen ändern: alles, was diese Person eingestellt hat, wandert mit."""
    old = person(q)
    new = clean(q.get('name'), 40)
    if not new:
        raise ValueError('Name fehlt')
    if new == old:
        return {'name': new}
    if new in DB['people']:
        raise ValueError(f'„{new}“ gibt es schon')
    DB['people'][DB['people'].index(old)] = new
    for x in DB['recipes'] + DB['collections']:
        if x['by'] == old:
            x['by'] = new
    if old in DB['favorites']:
        DB['favorites'][new] = DB['favorites'].pop(old)
    return {'name': new}


def act_settings(q):
    person(q)
    s = DB.setdefault('settings', {})
    if 'ai_key' in q:
        key = clean(q.get('ai_key'), 300)
        if key and not key.startswith('sk-ant-'):
            raise ValueError('Das sieht nicht nach einem Anthropic-Schlüssel aus (beginnt mit „sk-ant-“)')
        if key:
            s['ai_key'] = key
        else:
            s.pop('ai_key', None)
    return {'ai': ai_status()}


def act_backup_restore(q):
    person(q)
    name = str(q.get('name') or '')
    f = BACKUP_DIR / name
    if not re.match(r'^\d{8}-\d{6}-\d{6}\.json$', name) or not f.is_file():
        raise ValueError('Sicherung nicht gefunden')
    data = json.loads(f.read_text('utf-8'))
    backup(force=True)
    keep, rev = DB.get('settings', {}), DB.get('rev', 0)
    DB.clear()
    DB.update({**empty_db(), **data, 'settings': keep, 'rev': rev})
    return {}


ACTIONS = {
    'person': act_person, 'rename': act_rename, 'recipe': act_recipe, 'recipe/delete': act_recipe_delete,
    'favorite': act_favorite, 'collection': act_collection, 'collection/toggle': act_collection_toggle,
    'collection/delete': act_collection_delete, 'trash/restore': act_trash_restore,
    'settings': act_settings, 'backup/restore': act_backup_restore,
}


# ---------------------------------------------------------------- Import (ändert die Daten nicht)
def imp_photo(q):
    with LOCK:
        person(q)
    return {'id': store_photo(data_url_bytes(q.get('data')))}


def imp_url(q):
    with LOCK:
        person(q)
        key = ai_key()
    url = str(q.get('url') or '').strip()
    draft, image = importer.from_url(url, key)
    if image:
        try:
            draft['photos'] = [store_photo(image)]
        except ValueError:
            pass
    return {'draft': draft}


def imp_text(q):
    with LOCK:
        person(q)
        key = ai_key()
    text = str(q.get('text') or '')[:60000]
    if not text.strip():
        raise ValueError('Bitte Text einfügen')
    if q.get('ai') and key:
        return {'draft': importer.from_ai(key, text=text), 'via': 'ai'}
    return {'draft': importer.from_text(text), 'via': 'text'}


def imp_ai(q):
    with LOCK:
        person(q)
        key = ai_key()
    if not key:
        raise ValueError('Für die KI-Erkennung fehlt noch der API-Schlüssel (Mehr → KI-Erkennung)')
    images = [data_url_bytes(x) for x in (q.get('images') or [])[:4]]
    if not images and not str(q.get('text') or '').strip():
        raise ValueError('Bitte ein Foto oder Text mitschicken')
    draft = importer.from_ai(key, images=images, text=str(q.get('text') or '')[:60000])
    if q.get('keep_photo') and images:
        draft['photos'] = [store_photo(images[0])]
    return {'draft': draft}


IMPORTS = {'photo': imp_photo, 'import/url': imp_url, 'import/text': imp_text, 'import/ai': imp_ai}


# ---------------------------------------------------------------- HTTP
MIME = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
        '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json',
        '.ico': 'image/x-icon', '.woff2': 'font/woff2'}
GZIP_TYPES = {'.html', '.js', '.css', '.svg', '.json', '.webmanifest'}
_gz_cache = {}


def gzipped(f, body):
    key = (str(f), f.stat().st_mtime_ns)
    if key not in _gz_cache:
        if len(_gz_cache) > 64:
            _gz_cache.clear()
        _gz_cache[key] = gzip.compress(body, 6)
    return _gz_cache[key]


def list_backups():
    return [{'name': p.name, 'size': p.stat().st_size} for p in sorted(BACKUP_DIR.glob('*.json'), reverse=True)]


class Handler(BaseHTTPRequestHandler):
    server_version = 'Loeffele/' + VERSION
    sys_version = ''

    def log_message(self, fmt, *args):
        if os.environ.get('LOG_REQUESTS'):
            super().log_message(fmt, *args)

    def send(self, status, body, ctype='application/json', headers=None):
        if ctype == 'application/json' and not isinstance(body, (bytes, str)):
            body = json.dumps(body, ensure_ascii=False, separators=(',', ':'))
        b = body.encode('utf-8') if isinstance(body, str) else body
        self.send_response(status)
        self.send_header('Content-Type', ctype + ('; charset=utf-8' if ctype.startswith(('text', 'application/json')) else ''))
        self.send_header('Content-Length', str(len(b)))
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Referrer-Policy', 'same-origin')
        for k, v in {'Cache-Control': 'no-store', **(headers or {})}.items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(b)

    def query(self):
        return {k: v[0] for k, v in urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query).items()}

    def static(self, path):
        if path in ('/', '/index.html') or not Path(path).suffix:
            path = '/index.html'
        f = (STATIC / path.lstrip('/')).resolve()
        if STATIC not in f.parents or not f.is_file():
            return self.send(404, {'error': 'Nicht gefunden'})
        extra = {'Cache-Control': 'no-cache'}
        if path == '/index.html':
            extra['Content-Security-Policy'] = ("default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; "
                                                "script-src 'self'; connect-src 'self'; media-src 'self' blob: data:")
        body = f.read_bytes()
        if f.suffix in GZIP_TYPES and len(body) > 1024 and 'gzip' in self.headers.get('Accept-Encoding', ''):
            body = gzipped(f, body)
            extra.update({'Content-Encoding': 'gzip', 'Vary': 'Accept-Encoding'})
        self.send(200, body, MIME.get(f.suffix, 'application/octet-stream'), extra)

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        path = urllib.parse.urlsplit(self.path).path
        q = self.query()
        try:
            if path == '/healthz':
                return self.send(200, {'ok': True, 'version': VERSION})
            if not path.startswith('/api/'):
                return self.static(path)
            if path.startswith('/api/photo/'):
                f = photo_file(path.rsplit('/', 1)[-1])
                if not f:
                    return self.send(404, {'error': 'Kein Foto'})
                return self.send(200, f.read_bytes(), PHOTO_TYPES[f.suffix[1:]],
                                 {'Cache-Control': 'public, max-age=31536000, immutable'})
            with LOCK:
                if path == '/api/state':
                    if q.get('since') == str(DB['rev']):
                        return self.send(200, {'rev': DB['rev'], 'unchanged': True})
                    return self.send(200, public_state())
                if path == '/api/backups':
                    return self.send(200, {'backups': list_backups()})
                if path == '/api/export':
                    name = 'loeffele-' + datetime.date.today().isoformat() + '.json'
                    data = {k: v for k, v in DB.items() if k != 'settings'}
                    return self.send(200, json.dumps(data, ensure_ascii=False, indent=1), 'application/json',
                                     {'Content-Disposition': f'attachment; filename="{name}"'})
            self.send(404, {'error': 'Nicht gefunden'})
        except ValueError as e:
            self.send(400, {'error': str(e)})
        except Exception as e:
            self.send(500, {'error': 'Serverfehler: ' + str(e)})

    def do_POST(self):
        try:
            origin = self.headers.get('Origin')
            if origin and urllib.parse.urlsplit(origin).netloc != self.headers.get('Host'):
                return self.send(403, {'error': 'Fremde Herkunft nicht erlaubt'})
            n = int(self.headers.get('Content-Length') or 0)
            if n > 30_000_000:
                return self.send(413, {'error': 'Zu groß'})
            q = json.loads(self.rfile.read(n) or b'{}')
            name = urllib.parse.urlsplit(self.path).path.removeprefix('/api/')
            if not isinstance(q, dict):
                raise ValueError('Ungültige Anfrage')
            if name in IMPORTS:  # dauert evtl. länger, läuft ohne Sperre
                return self.send(200, {'ok': True, **IMPORTS[name](q)})
            action = ACTIONS.get(name)
            if not action:
                return self.send(404, {'error': 'Unbekannte Aktion'})
            with LOCK:
                snapshot = json.dumps(DB)
                try:
                    result = action(q)
                    save()
                except Exception:
                    globals()['DB'] = json.loads(snapshot)
                    raise
                self.send(200, {'ok': True, 'rev': DB['rev'], **result})
        except importer.ImportProblem as e:
            self.send(422, {'error': str(e)})
        except (ValueError, KeyError, TypeError) as e:
            self.send(400, {'error': str(e) or 'Ungültige Anfrage'})
        except Exception as e:
            self.send(500, {'error': 'Fehler: ' + str(e)})


def drop_privileges():
    """Startet der Container als root und sind PUID/PGID gesetzt: Datenordner übernehmen, dann Rechte abgeben."""
    uid_ = os.environ.get('PUID')
    if not uid_ or os.name != 'posix' or os.geteuid() != 0:
        return
    uid_, gid = int(uid_), int(os.environ.get('PGID') or uid_)
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    for root, dirs, files in os.walk(DATA_DIR):
        for p in [root] + [os.path.join(root, x) for x in dirs + files]:
            try:
                os.lchown(p, uid_, gid)
            except OSError:
                pass
    os.setgroups([])
    os.setgid(gid)
    os.setuid(uid_)
    print(f'Läuft als Benutzer {uid_}:{gid}', flush=True)


def main():
    drop_privileges()
    load_db()
    port = int(os.environ.get('PORT', '8000'))
    srv = ThreadingHTTPServer(('0.0.0.0', port), Handler)
    srv.daemon_threads = True
    print(f'Löffele {VERSION} läuft auf Port {port} · Daten: {DB_FILE}', flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
