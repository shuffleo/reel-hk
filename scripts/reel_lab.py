"""Analyze a local folder with a running Réel Dataset Lab server."""
import argparse
import csv
import json
import os
import sys
import time
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

EXTENSIONS = {'.jpg', '.jpeg', '.png', '.webp', '.mov', '.mp4', '.m4v', '.webm', '.mkv'}


class LabError(Exception):
    pass


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class Lab:
    def __init__(self, server, token):
        url = urlsplit(server)
        local = url.hostname in {'localhost', '127.0.0.1', '::1'}
        if (url.scheme not in {'http', 'https'} or not url.hostname or
                url.username is not None or url.password is not None or url.query or url.fragment):
            raise LabError('Use an HTTP(S) server URL without credentials, query or fragment.')
        if token and url.scheme != 'https' and not local:
            raise LabError('Use HTTPS when sending an owner token to a remote server.')
        self.base = server.rstrip('/') + '/api/lab'
        self.token = token
        self.opener = build_opener(NoRedirect())

    def request(self, path='', *, method='GET', payload=None, file=None):
        headers = {'Accept': 'application/json'}
        if self.token:
            headers['Authorization'] = 'Bearer ' + self.token
        if payload is not None:
            headers['Content-Type'] = 'application/json'
        data = json.dumps(payload).encode('utf-8') if payload is not None else None
        if file:
            headers.update({'Content-Type': 'application/octet-stream',
                            'Content-Length': str(file.stat().st_size)})
        stream = file.open('rb') if file else None
        try:
            req = Request(self.base + path, data=stream if file else data, headers=headers, method=method)
            with self.opener.open(req, timeout=120) as result:
                return json.load(result) if result.status != 204 else None
        except HTTPError as error:
            try:
                detail = json.load(error).get('detail', '')
            except (ValueError, AttributeError):
                detail = ''
            if isinstance(detail, list):
                detail = '; '.join(str(issue.get('msg', 'Invalid request')) for issue in detail)
            raise LabError(f'{method} {path or "/"} returned {error.code}. {detail}'.rstrip()) from None
        except (URLError, TimeoutError) as error:
            raise LabError(f'Could not reach Dataset Lab at {self.base}: {error}') from None
        finally:
            if stream:
                stream.close()


def discover(folder, recursive, limits):
    if not folder.is_dir():
        raise LabError('Supply a folder containing media.')
    paths = folder.rglob('*') if recursive else folder.iterdir()
    files = sorted((file for file in paths
                    if file.is_file() and not file.is_symlink() and file.suffix.lower() in EXTENSIONS),
                   key=lambda path: path.relative_to(folder).as_posix())
    if not files:
        raise LabError('No supported media found.')
    if len(files) > limits['files']:
        raise LabError(f'Choose at most {limits["files"]} files per run.')
    manifest = []
    for file in files:
        size = file.stat().st_size
        if not 0 < size <= limits['fileBytes']:
            raise LabError(f'File is empty or exceeds the server limit: {file.name}')
        manifest.append({'name': file.name, 'size': size})
    if sum(item['size'] for item in manifest) > limits['datasetBytes']:
        raise LabError('This folder exceeds the total upload limit. Split it into smaller runs.')
    return files, manifest


def csv_cell(value):
    text = '' if value is None else str(value)
    if text.lstrip().startswith(('=', '+', '-', '@')) or text.startswith(('\t', '\r', '\n')):
        return "'" + text
    return text


def write_exports(out, report, inputs, dataset_id):
    out.mkdir(parents=True, exist_ok=True)
    def write_atomic(name, write):
        with NamedTemporaryFile('w', dir=out, encoding='utf-8-sig' if name.endswith('.csv') else 'utf-8',
                                newline='', delete=False) as handle:
            temp = Path(handle.name)
            try:
                write(handle)
            except BaseException:
                temp.unlink(missing_ok=True)
                raise
        temp.replace(out / name)

    def write_csv(handle):
        writer = csv.writer(handle)
        writer.writerow(['File', 'Frames', 'RAM++ tags', 'Detected objects', 'Top Places365 scene', 'Error'])
        for item in report['files']:
            row = [
                item['name'], len(item['frames']) if 'frames' in item else '',
                ' | '.join(tag['text'] for tag in item.get('tags', [])),
                ' | '.join(item.get('detectedObjects', [])),
                next(iter(item.get('scenes', [])), {}).get('text', ''), item.get('error', ''),
            ]
            writer.writerow(map(csv_cell, row))

    write_atomic('report.json', lambda handle: json.dump(report, handle, ensure_ascii=False, indent=2))
    write_atomic('report.csv', write_csv)
    write_atomic('inputs.json', lambda handle: json.dump(
        {'datasetId': dataset_id, 'files': inputs}, handle, ensure_ascii=False, indent=2))


def analyze(args):
    if any((args.out / name).exists() for name in ('report.json', 'report.csv', 'inputs.json')):
        raise LabError('Output already exists. Choose another --out directory.')
    lab = Lab(args.server, os.environ.get('REEL_OWNER_TOKEN'))
    caps = lab.request()
    models = list(dict.fromkeys(args.models.split(',')))
    missing = set(models) - set(caps['available'])
    if missing:
        raise LabError('Unavailable models: ' + ', '.join(sorted(missing)) + '. Prepare the model files first.')
    terms = [term.strip() for term in args.terms.split(',') if term.strip()]
    if 'dino' in models and 'ram' not in models and not terms:
        raise LabError('Supply --terms or include ram when using dino.')
    files, manifest = discover(args.folder, args.recursive, caps['limits'])
    settings = {'files': manifest, 'models': models, 'frames': args.frames, 'terms': terms}
    dataset_id = None
    if args.save_as:
        if not caps.get('library'):
            raise LabError('The server does not have a persistent dataset library.')
        dataset_id = lab.request('/datasets', method='POST', payload={'title': args.save_as, 'files': manifest})['id']
        dataset = '/datasets/' + dataset_id
        try:
            for i, file in enumerate(files):
                lab.request(f'{dataset}/files/{i}', method='PUT', file=file)
                print(f'Saved {i + 1}/{len(files)}', file=sys.stderr)
            lab.request(dataset + '/commit', method='POST')
        except (LabError, OSError, KeyboardInterrupt):
            try:
                lab.request(dataset, method='DELETE')
            except LabError:
                pass
            raise
        settings.update(files=[], dataset_id=dataset_id)
        print('Saved dataset ' + dataset_id, file=sys.stderr)

    job = lab.request('/jobs', method='POST', payload=settings)['id']
    path = '/jobs/' + job
    try:
        if not dataset_id:
            for i, file in enumerate(files):
                lab.request(f'{path}/files/{i}', method='PUT', file=file)
                print(f'Uploaded {i + 1}/{len(files)}', file=sys.stderr)
        lab.request(path + '/run', method='POST')
        deadline = time.monotonic() + args.timeout
        previous = None
        while time.monotonic() < deadline:
            status = lab.request(path)
            progress = (status['state'], status['completed'], status['total'])
            if progress != previous:
                print(f'{progress[0]} {progress[1]}/{progress[2]}', file=sys.stderr)
                previous = progress
            if status['state'] == 'failed':
                raise LabError('Analysis failed. Check the server log.')
            if status['state'] == 'complete':
                report = lab.request(path + '/report')
                break
            time.sleep(.85)
        else:
            raise LabError(f'Timed out. The server may still be processing job {job}.')
        inputs = [str(file.relative_to(args.folder)) for file in files]
        write_exports(args.out, report, inputs, dataset_id)
        print(f'Report saved in {args.out}')
        return 1 if all(item.get('error') for item in report['files']) else 0
    finally:
        try:
            lab.request(path, method='DELETE')
        except LabError:
            pass


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='command', required=True)
    command = commands.add_parser('analyze')
    command.add_argument('folder', type=Path)
    command.add_argument('--server', default='http://127.0.0.1:8000')
    command.add_argument('--models', default='ram,dino,places')
    command.add_argument('--terms', default='')
    command.add_argument('--frames', type=int, choices=range(1, 13), default=4)
    command.add_argument('--timeout', type=int, default=3600, help='Maximum wait in seconds')
    command.add_argument('--out', type=Path, required=True)
    command.add_argument('--recursive', action='store_true')
    command.add_argument('--save-as', help='Save the files and report in the server library')
    args = parser.parse_args(argv)
    if args.timeout <= 0:
        parser.error('--timeout must be positive')
    try:
        return analyze(args)
    except (LabError, OSError, ValueError) as error:
        print(f'Reel Lab: {error}', file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print('Stopped waiting for Dataset Lab.', file=sys.stderr)
        return 130


if __name__ == '__main__':
    sys.exit(main())
