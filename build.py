"""Generate the ready-to-host, single-request game. Only the Python standard library is needed."""
import gzip
import hashlib
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent
SCRIPT = re.compile(r'<script src="([^"]+)"></script>')


def read(path):
    return (ROOT / path).read_text(encoding='utf-8-sig')


def build():
    page = read('source.html')
    styles = read('style.css')
    assert '</style' not in styles.lower()
    page = page.replace('<link rel="stylesheet" href="style.css">', '<style>\n' + styles + '\n</style>')

    def inline(match):
        name = match[1]
        contents = read(name)
        assert not re.search(r'</script\b', contents, re.I), name
        return '<script>\n/* ' + name + ' */\n' + contents + '\n</script>'

    page = SCRIPT.sub(inline, page)
    assert 'src="assets/' not in page and '<script src=' not in page
    # Include all optional artwork in the revision. Normalize JS line endings across platforms.
    digest = hashlib.sha256(page.encode('utf-8'))
    for file in sorted((ROOT / 'assets').iterdir()):
        if file.name.startswith('hd-') or file.suffix in {'.webp', '.woff2'}:
            digest.update(file.name.encode('utf-8'))
            digest.update(read(file).encode('utf-8') if file.suffix == '.js' else file.read_bytes())
    version = digest.hexdigest()[:16]
    page = page.replace('<script>', '<script>\nwindow.HOLIDAY_BUILD="' + version + '";', 1)
    body = page.encode('utf-8')
    (ROOT / 'index.html').write_bytes(body)
    print('index.html', version, len(body), 'bytes, gzip', len(gzip.compress(body, compresslevel=6)))


if __name__ == '__main__':
    build()
