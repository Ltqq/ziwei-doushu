"""Exercise the real download path against a local HTTP server."""
import hashlib
from http.server import BaseHTTPRequestHandler,HTTPServer
from pathlib import Path
import tempfile
from threading import Thread
import index_shards

sample=b'12345678'
digest=hashlib.sha256(sample).hexdigest()

class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        offset=int(self.headers.get('Range','bytes=0-')[6:-1])
        if self.path=='/ignore':offset=0
        if offset>=len(sample):
            self.send_error(416)
            return
        self.send_response(206 if offset else 200)
        if offset:
            self.send_header('Content-Range',f'bytes {offset}-7/8')
        self.end_headers()
        self.wfile.write(sample[offset:])

with HTTPServer(('127.0.0.1',0),Handler) as server,tempfile.TemporaryDirectory() as tmp:
    Thread(target=server.serve_forever,daemon=True).start()
    index_shards.BASE=f'http://127.0.0.1:{server.server_port}/'
    root=Path(tmp)
    for name,n in [('partial',4),('ignore',3),('complete',8)]:
        (root/(name+'.download')).write_bytes(sample[:n])
        assert index_shards.asset(root,name,digest).read_bytes()==sample
    try:
        index_shards.asset(root,'invalid','bad')
        raise AssertionError('unverified download')
    except ValueError:
        assert not (root/'invalid.download').exists()
    server.shutdown()
