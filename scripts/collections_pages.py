"""Build static collection pages from the reviewed records and editor's notes."""
from html import escape
import json
from urllib.parse import quote, urlencode
from xml.etree import ElementTree as ET

def html(title, summary, body, base, prefix):
    canonical = f'<link rel="canonical" href="{base}">' if base else ''
    return f'''<!doctype html><html lang="en-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{escape(title)} · Mission Media · CoolCode</title><meta name="description" content="{escape(summary,quote=True)}">{canonical}<link rel="stylesheet" href="{prefix}style.css"></head>
<body><header class="topbar"><a href="https://coolcode.ca/">CoolCode.ca</a><a href="{prefix}">Mission Media</a></header><main class="archive-guide"><h1>{escape(title)}</h1><p>{escape(summary)}</p>{body}
<p><a href="https://www.nasa.gov/nasa-brand-center/images-and-media/">NASA media usage guidelines</a>. Review each original record for third-party credits, restrictions and permissions.</p></main></body></html>'''

def build_collections(stage, tool, on_coolcode):
    groups = json.loads((stage / 'collections.json').read_text())
    records = {record['id']: record for record in json.loads((stage / 'collection-records.json').read_text())}
    base = 'https://coolcode.ca' + tool['url'] if on_coolcode else ''
    directory = stage / 'collections'
    directory.mkdir()
    routes = ['', 'collections/']
    links = []
    home = []
    for group in groups:
        slug = group['slug']
        dest = directory / slug
        dest.mkdir()
        route = 'collections/' + slug + '/'
        routes.append(route)
        entries = []
        for definition in group['records']:
            record = records[definition['id']]
            nasa_id = record['id']
            source = 'https://images.nasa.gov/details/' + quote(nasa_id,safe='')
            app = '../../?' + urlencode({'item': nasa_id}) + '#detail'
            credit = definition.get('captionCredit') or record['creator']
            credits = f'<dt>Source credit</dt><dd>{escape(credit)}</dd>' if credit else ''
            center = f'<dt>NASA center</dt><dd>{escape(record["center"])}</dd>' if record['center'] else ''
            entries.append(f'''<article><h2>{escape(record["title"])}</h2><p>{escape(definition["note"])}</p>
<dl><dt>Media</dt><dd>{escape(record["type"])}</dd><dt>NASA catalogue date</dt><dd>{escape(record["date"][:10])}</dd>{credits}{center}<dt>NASA ID</dt><dd><code>{escape(nasa_id)}</code></dd></dl>
<p><a href="{escape(app,quote=True)}">Inspect files and save to board</a> · <a href="{escape(source,quote=True)}">Original NASA record</a></p></article>''')
        retrieved = max(records[item['id']]['checkedAt'][:10] for item in group['records'])
        content = f'<p>Metadata and asset manifests checked {escape(retrieved)} UTC. A catalogue date may differ from the date depicted.</p>'
        if group.get('companion'):
            content += f'<p><a href="{escape(group["companion"],quote=True)}">Field note: from the published Pillars image to the telescope observations</a></p>'
        content += ''.join(entries) + '<p><a href="../">All NASA media collections</a></p>'
        (dest/'index.html').write_text(html(group['title'],group['description'],content,base+route if base else '', '../../'),encoding='utf8')
        links.append(f'<article><h2><a href="./{slug}/">{escape(group["title"])}</a></h2><p>{escape(group["description"])}</p><p>{len(entries)} archive records</p></article>')
        home.append(f'<li><a href="./collections/{slug}/">{escape(group["title"])}</a></li>')
    summary = f'Browse {len(records)} selected NASA archive records in {len(groups)} collections. Each entry includes its identifier, catalogue date and a link to inspect the available files.'
    (directory/'index.html').write_text(html('NASA archive media collections',summary,''.join(links),base+routes[1] if base else '', '../'),encoding='utf8')
    if base:
        sitemap = ET.Element('urlset', xmlns='http://www.sitemaps.org/schemas/sitemap/0.9')
        for route in routes:
            ET.SubElement(ET.SubElement(sitemap,'url'),'loc').text = base + route
        ET.ElementTree(sitemap).write(stage/'sitemap.xml',encoding='utf-8',xml_declaration=True)
    return f'<section class="guide-links"><h2>Browse archive collections</h2><ul>{"".join(home)}</ul><a href="./collections/">All collections and source notes</a></section>'
