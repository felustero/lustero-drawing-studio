"""Audit the Work's expansion archive and copy its integration PNGs unchanged."""

import argparse
import csv
import hashlib
import io
import json
import re
from pathlib import Path
from zipfile import ZipFile

from PIL import Image, ImageCms


ROOT = Path(__file__).resolve().parent.parent
REVISION = 'work-2-expansion-51'
FOLDERS = {
    'Classic': '05_PNG_CLASSIC', 'Glass': '06_PNG_GLASS',
    'Dark': '07_PNG_DARK', 'Light': '08_PNG_LIGHT',
}
SOURCES = (
    'Manifesto_Expansao_48_49_50.json', 'Manifesto_Compatibilidade_48_49_50.json',
    'Inventario_Expansao_48_49_50.csv', 'Mapeamento_Funcional_48_49_50.csv',
    'Integridade_Expansao_48_49_50.json', 'Guia_Integracao_48_49_50.md',
)
FUNCTIONS = {
    'layer-group': ('docs/studio.js · cabeçalho do grupo', 'group'),
    'layer-select-multiple': ('docs/index.html · Organizar camadas', 'group'),
    'select-intersect': ('docs/drawing-tools.js · Editar seleção', 'selection'),
    'mask-invert': ('docs/studio.js · Máscara de camada', 'invert-select'),
    'project-from-image': ('docs/studio.js · Galeria', 'image'),
    'image-fit-canvas': ('docs/studio.js · Posicionar imagem', 'center'),
    'image-replace': ('docs/studio.js · Editar camada de imagem', 'image'),
    'select-feather': ('Feathering de seleção com alfa graduado', 'selection'),
    'smart-stroke': ('docs/studio.js · Ajustes de assistência', 'smoothing'),
    'smart-shape': ('docs/studio.js e docs/drawing-tools.js · reconhecimento de formas', 'shape'),
    'smart-curve': ('docs/studio.js e docs/drawing-tools.js · curva orgânica', 'smooth-curve'),
    'dynamic-ink': ('docs/studio.js e docs/brush-panel.js · ajustes e Brush Studio', 'brush-edit'),
}
FUTURE = {'select-feather'}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def serialize(value):
    return (json.dumps(value, indent=2, ensure_ascii=False) + '\n').encode()


def csv_rows(data):
    return list(csv.DictReader(io.StringIO(data.decode('utf-8-sig'))))


def write(name, data):
    path = ROOT / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def main(source, independent_qa):
    with source.open('rb') as stream:
        archive_hash = hashlib.file_digest(stream, 'sha256').hexdigest()
    base = json.loads((ROOT / 'design-system/icon-system-2/Manifesto.json').read_bytes())
    release = {
        'revision': REVISION, 'root': f'assets/design-system/{REVISION}/', 'integrity': {},
        'sourceSha256': archive_hash, 'icons': {},
    }
    files = {}
    with ZipFile(source) as archive:
        assert archive.testzip() is None, 'CRC inválido'
        assert len(set(archive.namelist())) == len(archive.namelist()), 'Entradas repetidas no ZIP'
        sources = {name: archive.read(name) for name in SOURCES}
        assert sources[SOURCES[4]] == independent_qa.read_bytes(), 'Divergência com a auditoria avulsa do Work'
        manifest, compatibility = (json.loads(sources[name]) for name in SOURCES[:2])
        inventory = csv_rows(sources[SOURCES[2]])
        mapping = csv_rows(sources[SOURCES[3]])
        qa = json.loads(sources[SOURCES[4]])
        assert len(base) == len(compatibility['base']) == 4
        for theme in FOLDERS:
            assert len(base[theme]) == 201
            assert base[theme] == compatibility['base'][theme], f'Manifesto-base divergente no tema {theme}'
            assert not (set(base[theme]) & set(FUNCTIONS)), 'Há IDs conflitantes'
        assert compatibility['expansao'] == manifest
        assert len(manifest) == len(FUNCTIONS) == qa['ids'] == 12
        assert {item['id'] for item in manifest} == set(FUNCTIONS)
        rows = {(item['id'], item['tema']): item for item in inventory}
        checks = {(item['id'], item['theme']): item for item in qa['checks']}
        source_keys = {(identifier, theme) for identifier in FUNCTIONS for theme in FOLDERS}
        assert len(inventory) == len(rows) == len(checks) == qa['pngs'] == 48
        assert set(rows) == set(checks) == source_keys
        assert {row['id'] for row in mapping if row['status'].startswith('exportado')} == set(FUNCTIONS)
        assert {row['id'] for row in mapping if row['status'] == 'reaproveitamento'} <= set(base['Classic'])
        for sheet in qa['source_sheets']:
            data = archive.read('pranchas/' + sheet['file'])
            assert digest(data) == sheet['sha256']
            with Image.open(io.BytesIO(data)) as image:
                assert list(image.size) == sheet['size']
        hashes = {theme: {} for theme in FOLDERS}
        seen, masters = set(), set()
        for item in manifest:
            identifier = item['id']
            assert re.fullmatch('[a-z0-9-]+', identifier) and item['kind'] == 'novo' and item['previous_id'] is None
            assert set(item['variants']) == set(FOLDERS)
            reference, fallback = FUNCTIONS[identifier]
            release['icons'][identifier] = {
                'name': item['pt'], 'approved': [], 'reference': reference,
                'status': 'catalogued' if identifier in FUTURE else 'integrated', 'fallback': fallback,
                'category': item['category'], 'description': item['description'],
            }
            for theme, variant in item['variants'].items():
                row, check = rows[identifier, theme], checks[identifier, theme]
                filename = identifier + '.png'
                assert variant['path'] == row['arquivo'] == f'{theme}/png/256/{filename}'
                assert variant['master'] == row['master'] == f'{theme}/masters/{filename}'
                assert check['filename'] == filename
                picture, master = archive.read(variant['path']), archive.read(variant['master'])
                picture_hash, master_hash = digest(picture), digest(master)
                assert picture_hash == variant['sha256'] == row['sha256'] == check['sha256'] and picture_hash not in seen
                assert master_hash == variant['master_sha256'] == row['master_sha256'] == check['master_sha256'] and master_hash not in masters
                with Image.open(io.BytesIO(picture)) as image:
                    assert image.format == 'PNG' and image.mode == 'RGBA' and image.size == (256, 256)
                    alpha = image.getchannel('A')
                    border = max(alpha.crop(rect).getextrema()[1] for rect in (
                        (0, 0, 256, 1), (0, 255, 256, 256), (0, 0, 1, 256), (255, 0, 256, 256)
                    ))
                    assert alpha.getextrema() == tuple(check['alpha_extrema']) and border == check['border_alpha_max']
                    assert check['transparent_border'] and border <= 12
                    profile = ImageCms.ImageCmsProfile(io.BytesIO(image.info['icc_profile']))
                    assert 'srgb' in ImageCms.getProfileDescription(profile).lower() and check['srgb']
                with Image.open(io.BytesIO(master)) as image:
                    assert image.mode == 'RGBA' and list(image.size) == variant['master_size'] == check['master_dimensions']
                seen.add(picture_hash)
                masters.add(master_hash)
                hashes[theme][identifier] = picture_hash
                files['docs/' + release['root'] + f'{FOLDERS[theme]}/{filename}'] = picture
        assert len(files) == len(seen) == len(masters) == 48
        integration_paths = {entry for entry in archive.namelist() if re.fullmatch('[^/]+/png/256/[^/]+\\.png', entry)}
        assert integration_paths == {row['arquivo'] for row in inventory}
        for theme, identifiers in hashes.items():
            data = serialize(identifiers)
            path = release['root'] + FOLDERS[theme] + '/integrity.json'
            release['integrity'][theme] = {'path': path, 'sha256': digest(data)}
            files['docs/' + path] = data
    for name, data in files.items():
        write(name, data)
    for name, data in sources.items():
        write('design-system/expansion-51/' + name, data)
    base_catalog_source = (ROOT / 'docs/design-catalog.js').read_text().split('export const catalog = ', 1)[1]
    base_catalog = json.loads(base_catalog_source.strip().removesuffix(';'))
    base_root = 'assets/design-system/' + base_catalog['revision'] + '/'
    base_hashes = {theme: json.loads((ROOT / ('docs/' + base_root) / folder / 'integrity.json').read_bytes())
                   for theme, folder in FOLDERS.items()}
    combined = {'sourceSha256': archive_hash, 'baseRevision': base_catalog['revision'], 'expansionRevision': REVISION,
                'identifierCount': 213, 'pngCount': 852, 'canonicalSize': 256, 'icons': {}}
    for identifier, original in base_catalog['icons'].items():
        combined['icons'][identifier] = {**original, 'revision': base_catalog['revision'], 'themes': {
            theme: {'path': base_root + folder + '/' + identifier + '.png', 'sha256': base_hashes[theme][identifier]}
            for theme, folder in FOLDERS.items()
        }}
    for identifier, item in release['icons'].items():
        combined['icons'][identifier] = {**item, 'revision': REVISION, 'themes': {
            theme: {'path': release['root'] + folder + '/' + identifier + '.png', 'sha256': hashes[theme][identifier]}
            for theme, folder in FOLDERS.items()
        }}
    assert len(combined['icons']) == combined['identifierCount']
    assert sum(len(item['themes']) for item in combined['icons'].values()) == combined['pngCount']
    write('design-system/expansion-51/manifesto-consolidado.json', serialize(combined))
    write('docs/art-expansion-51.js', b'// Generated by scripts/import-icon-expansion-51.py.\nglobalThis.lusteroArtExpansion = ' + serialize(release).rstrip() + b';\n')
    print(f'{len(seen)} PNGs, {len(masters)} masters, {len(FUNCTIONS)} IDs. SHA-256 do ZIP: {archive_hash}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    parser.add_argument('independent_qa', type=Path)
    args = parser.parse_args()
    main(args.archive, args.independent_qa)
