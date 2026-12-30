// CloudFront viewer request for both /tuner and /tuner/*.
// Keep this list in sync with Stringline's guide and support directories.
function handler(event) {
  var request = event.request;
  var uri = request.uri;
  var guides = [
    'standard', 'half-step-down', 'drop-d', 'drop-c', 'open-d', 'open-c',
    'cgcegc', 'dadgad', 'bass', 'ukulele', 'mandolin', 'chromatic', 'support'
  ];
  var path = uri.replace(/[/]index[.]html$/, '/');
  if (path.slice(-1) !== '/') path += '/';
  if (path !== '/tuner/' && guides.indexOf(path.slice(7, -1)) === -1) {
    if (/^[/]tuner[/](assets[/][a-zA-Z0-9._-]+|sw[.]js|manifest[.]webmanifest|stringline-(180|192|512)[.]png|favicon[.]svg|social-card[.]png|privacy[.]html|sitemap[.]xml)$/.test(uri)) {
      return request;
    }
    return {
      statusCode: 404,
      statusDescription: 'Not Found',
      headers: { 'content-type': { value: 'text/html; charset=utf-8' } },
      body: '<!doctype html><html lang="en"><title>Tuning not found</title><meta name="viewport" content="width=device-width"><h1>Tuning not found</h1><a href="/tuner/">Explore Stringline tunings</a></html>'
    };
  }

  if (uri !== path || request.headers.host.value === 'www.ravello.rocks') {
    var query = [];
    Object.keys(request.querystring).forEach(function (key) {
      var item = request.querystring[key];
      (item.multiValue || [item]).forEach(function (pair) {
        query.push(key + '=' + pair.value);
      });
    });
    var url = 'https://ravello.rocks' + path + (query.length ? '?' + query.join('&') : '');
    return {
      statusCode: 301,
      statusDescription: 'Moved Permanently',
      headers: { location: { value: url } }
    };
  }

  request.uri = path + 'index.html';
  return request;
}
