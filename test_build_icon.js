const http = require('http');

const data = new URLSearchParams({
  url: 'https://rankora.arventaventures.online/',
  appName: 'Rankaro Test',
  packageName: 'com.rankora.testapp',
  iconRemoteUrl: 'https://rankora.arventaventures.online/icon-512.png'
}).toString();

const req = http.request('http://localhost:3050/api/build', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/x-www-form-urlencoded',
    'Content-Length': Buffer.byteLength(data)
  }
}, (res) => {
  let body = '';
  res.on('data', c => body += c);
  res.on('end', () => {
    console.log('Build API response:', body);
  });
});

req.write(data);
req.end();
