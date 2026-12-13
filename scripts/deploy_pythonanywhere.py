#!/usr/bin/env python3
"""Deploy the built app to PythonAnywhere. Standard library only.

Needs PA_USERNAME and PA_API_TOKEN, plus SUPERADMIN_DEFAULT_PASSWORD the first
time. Creates the web app if it does not exist. Never touches data.json or
uploads, and never overwrites an existing .env on the server.
"""
import json
import mimetypes
import os
import secrets
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, 'frontend', 'dist')
USER = os.environ.get('PA_USERNAME', '').strip()
TOKEN = os.environ.get('PA_API_TOKEN', '').strip()
API_HOST = os.environ.get('PA_API_HOST', 'www.pythonanywhere.com')  # eu.pythonanywhere.com for EU accounts


def api(method, path, body=None, content_type=None):
    request = urllib.request.Request(f'https://{API_HOST}/api/v0/user/{USER}/{path}', data=body, method=method)
    request.add_header('Authorization', f'Token {TOKEN}')
    if content_type:
        request.add_header('Content-Type', content_type)
    for attempt in range(6):
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                return response.status, response.read()
        except urllib.error.HTTPError as error:
            if error.code == 429 and attempt < 5:  # the API allows 40 requests a minute
                time.sleep(20)
                continue
            return error.code, error.read()


def form(method, path, /, **fields):
    return api(method, path, urllib.parse.urlencode(fields).encode(), 'application/x-www-form-urlencoded')


def require(result, action):
    status, body = result
    if status >= 300:
        sys.exit(f'{action} failed ({status}): {body.decode("utf-8", "replace")[:300]}')
    return body


def upload(remote, content):
    boundary = uuid.uuid4().hex
    name = os.path.basename(remote)
    mime = mimetypes.guess_type(name)[0] or 'application/octet-stream'
    body = (f'--{boundary}\r\nContent-Disposition: form-data; name="content"; filename="{name}"\r\n'
            f'Content-Type: {mime}\r\n\r\n').encode() + content + f'\r\n--{boundary}--\r\n'.encode()
    require(api('POST', 'files/path' + urllib.parse.quote(remote), body, f'multipart/form-data; boundary={boundary}'),
            f'Uploading {remote}')


def read(path):
    with open(path, 'rb') as f:
        return f.read()


def main():
    if not USER or not TOKEN:
        sys.exit('Set PA_USERNAME and PA_API_TOKEN (PythonAnywhere: Account > API token).')
    if not os.path.isfile(os.path.join(DIST, 'index.html')):
        sys.exit('frontend/dist is missing. Run "npm run build" first.')
    home = f'/home/{USER}'

    webapps = json.loads(require(api('GET', 'webapps/'), 'Signing in to PythonAnywhere'))
    if not webapps:
        domain = f'{USER.lower()}.{"eu." if API_HOST.startswith("eu.") else ""}pythonanywhere.com'
        print(f'Creating web app {domain}')
        for version in ('python313', 'python312', 'python311', 'python310'):
            status, body = form('POST', 'webapps/', domain_name=domain, python_version=version)
            if status < 300:
                break
        require((status, body), 'Creating the web app')
    else:
        domain = webapps[0]['domain_name']
    host = domain.lower()  # PythonAnywhere names the site and its WSGI file in lower case
    site = f'https://{host}'
    wsgi_path = f'/var/www/{host.replace(".", "_")}_wsgi.py'

    if webapps:
        status, current = api('GET', f'files/path{wsgi_path}')
        if status < 300 and b'run_startup_migration' not in current:  # not this app's entry file
            if os.environ.get('PA_REPLACE_APP') != 'yes':
                sys.exit(f'{site} already runs another app ({webapps[0].get("source_directory") or "unknown"}). '
                         'Set PA_REPLACE_APP=yes to put this one there instead. Its files are kept.')
            upload(f'{home}/replaced_wsgi_{time.strftime("%Y%m%d%H%M%S")}.py', current)
            require(form('PATCH', f'webapps/{domain}/', source_directory=f'{home}/backend'), 'Updating the source folder')

    status, _ = api('GET', f'files/path{home}/.env')
    if status == 404:
        password = os.environ.get('SUPERADMIN_DEFAULT_PASSWORD', '')
        if len(password) < 8:
            sys.exit('First deploy: set SUPERADMIN_DEFAULT_PASSWORD (8+ characters) for the super-admin account.')
        print('Writing server settings')
        settings = {
            'SESSION_SECRET': secrets.token_hex(32),
            'SUPERADMIN_DEFAULT_PASSWORD': password,
            'ALLOWED_DOMAINS': host,
            'ALLOWED_ORIGINS': site,
            'PASSWORD_RESET_BASE_URL': site,
        }
        if os.environ.get('SUPERADMIN_PRIMARY_EMAIL'):
            settings['SUPERADMIN_PRIMARY_EMAIL'] = os.environ['SUPERADMIN_PRIMARY_EMAIL']
        upload(f'{home}/.env', ''.join(f'{key}={value}\n' for key, value in settings.items()).encode())
    elif status >= 300:
        sys.exit(f'Checking server settings failed ({status}).')

    print('Uploading the backend')
    upload(f'{home}/backend/server.py', read(os.path.join(ROOT, 'backend', 'server.py')))
    upload(wsgi_path, read(os.path.join(ROOT, 'backend', 'wsgi.py')))

    files = sorted(os.path.relpath(os.path.join(folder, name), DIST)
                   for folder, _, names in os.walk(DIST) for name in names)
    files.sort(key=lambda name: name == 'index.html')  # last, so it never points at files not there yet
    print(f'Uploading {len(files)} frontend files')
    for name in files:
        upload(f'{home}/frontend/dist/{name.replace(os.sep, "/")}', read(os.path.join(DIST, name)))

    # Let PythonAnywhere serve the built files itself, which costs no CPU time.
    mappings = json.loads(require(api('GET', f'webapps/{domain}/static_files/'), 'Reading static mappings'))
    if not any(mapping.get('url') == '/assets/' for mapping in mappings):
        require(form('POST', f'webapps/{domain}/static_files/', url='/assets/', path=f'{home}/frontend/dist/assets'),
                'Adding the static mapping')
    require(form('PATCH', f'webapps/{domain}/', force_https='true'), 'Turning on HTTPS')
    reloaded = api('POST', f'webapps/{domain}/reload/', b'')
    expiry = webapps[0].get('expiry') if webapps else None
    if reloaded[0] >= 300 and expiry and expiry < time.strftime('%Y-%m-%d'):
        sys.exit(f'Everything is uploaded, but the web app expired on {expiry}. Renew it on the PythonAnywhere '
                 'Web tab (the yellow "Run until" button), then run this again.')
    require(reloaded, 'Reloading the web app')

    for _ in range(10):
        try:
            with urllib.request.urlopen(f'{site}/api/health', timeout=20) as response:
                if json.load(response).get('ok'):
                    print(f'Live: {site}')
                    return
        except (urllib.error.URLError, ValueError, TimeoutError):
            pass
        time.sleep(3)
    sys.exit(f'Files were uploaded but {site}/api/health is not answering. Check the error log on the PythonAnywhere Web tab.')


if __name__ == '__main__':
    main()
