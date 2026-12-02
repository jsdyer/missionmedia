"""Refresh only the reviewed NASA metadata in collections.json; no media downloads."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import json
from pathlib import Path
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
API = 'https://images-api.nasa.gov/'

def read(url):
    request = Request(url, headers={'User-Agent': 'CoolCode.ca Mission Media archive reader'})
    with urlopen(request, timeout=30) as stream:
        return json.load(stream)

def capture(item_id):
    data = read(API + 'search?' + urlencode({'nasa_id': item_id, 'page_size': 10}))
    matches = [item['data'][0] for item in data['collection']['items'] if item['data'][0]['nasa_id'] == item_id]
    if len(matches) != 1:
        raise ValueError('Expected one exact record for ' + item_id)
    item = matches[0]
    files = read(API + 'asset/' + quote(item_id, safe=''))['collection']['items']
    if not files or not item.get('title') or not item.get('date_created'):
        raise ValueError('Missing source files, title or date for ' + item_id)
    return {'id': item_id, 'title': item['title'], 'type': item['media_type'], 'date': item['date_created'],
            'creator': item.get('photographer') or item.get('secondary_creator') or '', 'center': item.get('center') or '',
            'checkedAt': datetime.now(timezone.utc).isoformat(timespec='seconds')}

def main():
    groups = json.loads((ROOT / 'web/collections.json').read_text())
    ids = dict.fromkeys(row['id'] for group in groups for row in group['records'])
    with ThreadPoolExecutor(max_workers=3) as workers:
        snapshots = list(workers.map(capture, ids))
    dest = ROOT / 'web/collection-records.json'
    pending = dest.with_suffix('.tmp')
    pending.write_text(json.dumps(snapshots, indent=2, ensure_ascii=False) + '\n', encoding='utf8')
    pending.replace(dest)
    print(f'Checked {len(snapshots)} exact NASA records and asset manifests.')

if __name__ == '__main__':
    main()
